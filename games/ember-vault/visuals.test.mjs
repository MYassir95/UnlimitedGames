import test from "node:test";
import assert from "node:assert/strict";
import { MeshBasicMaterial, PerspectiveCamera, Vector3 } from "./vendor/three/three.module.js";
import { ENEMY_WINDUP, PLAYER_IMPACT_DELAY } from "./combat.mjs";
import { animationState, createProceduralActor, enemyKind } from "./render/actors.mjs";
import { createSoftBatch } from "./render/batch.mjs";
import { createOverlays } from "./render/overlays.mjs";
import { FLAT_DEBRIS_HEIGHT, layoutScenery, planAlcoves } from "./render/scenery.mjs";
import { buildTerrain } from "./render/terrain.mjs";
import { generateFloor } from "./rules.mjs";
import { BLADE, heroWeapon, windupState } from "./visuals.mjs";
import { floorField } from "./zone.mjs";

const HEROES = ["warden", "arcanist", "ranger"];
const ENEMIES = ["husk", "cultist", "elite", "gatekeeper", "hollow-king", "vault-heart"];
const YAWS = [0, Math.PI / 2, Math.PI, -Math.PI / 3];
const still = { x: 10, z: 12, yaw: 0, speed: 0, forward: 0, strafe: 0, stride: 0, attack: 0, hit: 0, death: 0 };
const actors = new Map();

/** Poses an actor and reads points in its own space: negative x is its right, positive z its front. */
function pose(kind, changes = {}, state) {
  if (!actors.has(kind)) actors.set(kind, createProceduralActor({ kind, hostile: !HEROES.includes(kind), material: new MeshBasicMaterial() }));
  const actor = actors.get(kind), at = { ...still, ...changes };
  actor.update(at, state);
  actor.object.updateMatrixWorld(true);
  const world = (name, y = 0) => actor.anchors[name].localToWorld(new Vector3(0, y, 0));
  const local = (name, y) => {
    const p = world(name, y), dx = p.x - at.x, dz = p.z - at.z, c = Math.cos(at.yaw), s = Math.sin(at.yaw);
    return { x: dx * c - dz * s, y: p.y, z: dx * s + dz * c };
  };
  return { world, local, visible: actor.object.visible, at };
}

test("weapons and striking arms stay on the right at every facing", () => {
  for (const yaw of YAWS) for (const attack of [0, 0.5]) {
    for (const kind of [...HEROES, ...ENEMIES]) {
      const { local } = pose(kind, { yaw, attack, speed: 3, forward: 1, stride: Math.PI / 2 });
      const label = `${kind} at yaw ${yaw}, attack ${attack}`;
      assert.ok(local("handR").x < -0.05, `${label}: striking hand`);
      assert.ok(local("weapon").x < -0.05, `${label}: weapon`);
      if (kind === "ranger") assert.ok(local("handL").x > 0.05, `${label}: bow hand`);
    }
  }
});

test("attacks carry the hand and weapon tip forward", () => {
  for (const yaw of YAWS) for (const kind of [...HEROES, ...ENEMIES]) {
    const rest = pose(kind, { yaw }).local("handR").z, strike = pose(kind, { yaw, attack: 0.5 }).local;
    assert.ok(strike("handR").z > rest + 0.1, `${kind} hand at yaw ${yaw}`);
    assert.ok(strike("tip").z > strike("handR").z, `${kind} tip at yaw ${yaw}`);
  }
});

test("walking arms swing opposite the leg on their side", () => {
  for (const stride of [Math.PI / 2, -Math.PI / 2]) {
    const ahead = (name) => pose("warden", { yaw: 1, speed: 3, forward: 1, stride }).local(name).z;
    // The shield-side hand swings freely; the other holds the weapon.
    assert.equal(Math.sign(ahead("handL") - pose("warden", { yaw: 1 }).local("handL").z), -Math.sign(ahead("footL")));
    assert.equal(Math.sign(ahead("footR")), -Math.sign(ahead("footL")));
  }
});

test("the drawn weapon matches the pose that aims trails and spells", () => {
  for (const yaw of YAWS) for (const attack of [0, 0.75, 0.5]) for (const [kind, reach] of [["warden", BLADE.tip], ["arcanist", 0.52]]) {
    const { world, at } = pose(kind, { yaw, attack }), expected = heroWeapon(at, kind).at(reach);
    assert.ok(world("weapon", reach).distanceTo(new Vector3(expected.x, expected.y, expected.z)) < 1e-6, `${kind} at yaw ${yaw}`);
  }
});

test("death falls before the body disappears", () => {
  for (const kind of ENEMIES) {
    const head = (death) => pose(kind, { death }).local("head");
    assert.ok(head(0.5).y < head(0).y && head(0.5).z > head(0).z, kind);
    assert.ok(head(0.9).y < head(0.5).y, kind);
    assert.equal(pose(kind, { death: 1 }).visible, false);
  }
});

test("wind-ups raise the weapon and draw their warning over combat effects", () => {
  for (const kind of ENEMIES) {
    assert.ok(pose(kind, {}, { windup: 1 }).local("handR").y > pose(kind).local("handR").y + 0.3, kind);
  }
  assert.equal(windupState({ windup: 0 }).active, false);
  assert.equal(windupState({ windup: ENEMY_WINDUP }).progress, 0);
  assert.equal(windupState({ windup: PLAYER_IMPACT_DELAY }).progress, 1);
  const overlays = createOverlays(), enemy = { id: "enemy", hp: 100, maxHp: 100 };
  const shown = (attack) => {
    overlays.update([{ enemy, pose: still, attack }], new PerspectiveCamera());
    const meshes = [];
    overlays.object.traverseVisible((node) => { if (node.isMesh) meshes.push(node); });
    return meshes;
  };
  assert.equal(shown(undefined).length, 0);
  const warnings = shown({ windup: 0.3 });
  assert.equal(warnings.length, 5);
  assert.ok(Math.min(...warnings.map((mesh) => mesh.renderOrder)) > createSoftBatch().object.renderOrder);
});

test("animation states give death and attacks priority over movement", () => {
  const moving = { ...still, speed: 4, forward: 1 };
  assert.equal(animationState(still), "idle");
  assert.equal(animationState({ ...still, speed: 1 }), "walk");
  assert.equal(animationState(moving), "run");
  assert.equal(animationState({ ...moving, hit: 1 }), "hit");
  assert.equal(animationState({ ...moving, hit: 1 }, { windup: 0.1 }), "attack");
  assert.equal(animationState({ ...moving, attack: 0.5, death: 0.1 }), "death");
  assert.equal(enemyKind({ id: "hollow-king", boss: true }), "hollow-king");
});

test("scenery is fixed by the seed, solid pieces stay off walkable ground and loose stone stays flat", () => {
  for (const [seed, floor] of [["scenery-a", 1], ["scenery-b", 2], ["scenery-c", 3]]) {
    const lay = () => {
      const zone = generateFloor({ seed, floor }), niches = planAlcoves(zone, seed);
      return { zone, items: layoutScenery(zone, buildTerrain(zone, { seed, niches }), niches, seed) };
    };
    const { zone, items } = lay();
    assert.deepEqual(lay().items, items);
    assert.ok(items.filter(({ kind }) => kind === "brazier").length > 10);
    for (const item of items) {
      if (item.kind === "pebble" || item.kind === "slab") assert.ok(item.height <= FLAT_DEBRIS_HEIGHT);
      else for (let i = 0; i < 8; i++) {
        const angle = i * Math.PI / 4, radius = item.kind === "rock" ? item.scale * 0.8 : item.radius ?? 0.38;
        assert.ok(floorField(zone, item.x + Math.cos(angle) * radius, item.z + Math.sin(angle) * radius) < 0.5,
          `${item.kind} at ${item.x},${item.z}`);
      }
    }
  }
});

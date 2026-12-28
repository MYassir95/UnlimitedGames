import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PerspectiveCamera, Vector3 } from "./vendor/three/three.module.js";
import { ENEMY_ATTACKS, enemyKind, insideArea } from "./attacks.mjs";
import { createEnemyAttack, DODGE_CUE, PLAYER_IMPACT_DELAY, updateEnemyAttack } from "./combat.mjs";
import { createSoftBatch } from "./render/batch.mjs";
import { createFigureActor } from "./render/figure-actor.mjs";
import { FIGURES, ROLL, SWINGS } from "./render/figures.mjs";
import { parseMotion } from "./render/motion.mjs";
import { SHIELD_FACE } from "./effects.mjs";
import { createOverlays, warningGeometry } from "./render/overlays.mjs";
import { openEnemy, takeCounter } from "./guard.mjs";
import { FLAT_DEBRIS_HEIGHT, layoutScenery, planAlcoves } from "./render/scenery.mjs";
import { buildTerrain } from "./render/terrain.mjs";
import { generateFloor } from "./rules.mjs";
import { HIT_FLASH, hitFlash, projectileHeight, windupState } from "./visuals.mjs";
import { floorField } from "./zone.mjs";

const HEROES = ["warden", "arcanist", "ranger"];
const ENEMIES = ["husk", "cultist", "elite", "gatekeeper", "hollow-king", "vault-heart"];
const YAWS = [0, Math.PI / 2, Math.PI, -Math.PI / 3];
const still = { x: 10, z: 12, yaw: 0, speed: 0, forward: 0, strafe: 0, stride: 0, attack: 0, hit: 0, death: 0 };
const file = readFileSync(new URL("./assets/models/motion.glb", import.meta.url));
const motion = parseMotion(file.buffer.slice(file.byteOffset, file.byteOffset + file.length));
const figure = (kind) => createFigureActor({ kind, hostile: !HEROES.includes(kind), motion });

/** Poses a fresh actor and reads points in its own space: negative x is its right, positive z its front. */
function pose(kind, changes = {}, state) {
  const actor = figure(kind), at = { ...still, ...changes };
  actor.update(at, state);
  actor.object.updateMatrixWorld(true);
  const local = (name) => {
    const p = actor.anchors[name].getWorldPosition(new Vector3()), dx = p.x - at.x, dz = p.z - at.z, c = Math.cos(at.yaw), s = Math.sin(at.yaw);
    return { x: dx * c - dz * s, y: p.y, z: dx * s + dz * c };
  };
  return { local, visible: actor.object.visible };
}

test("the weapon hand is the right hand at every facing, standing and moving", () => {
  for (const yaw of YAWS) for (const speed of [0, 3]) for (const kind of [...HEROES, ...ENEMIES]) {
    const { local } = pose(kind, { yaw, speed, forward: Math.sign(speed) }), label = `${kind} at yaw ${yaw}, speed ${speed}`;
    assert.ok(local("handR").x < -0.05 && local("handR").x < local("handL").x - 0.2, `${label}: right hand`);
    const grip = local("weapon"), hand = local("handR");
    assert.ok(Math.hypot(grip.x - hand.x, grip.y - hand.y, grip.z - hand.z) < 0.2, `${label}: weapon in hand`);
  }
});

test("melee weapons are drawn back in the wind-up and reach forward when damage lands", () => {
  for (const kind of ["warden", ...ENEMIES]) {
    const ready = kind === "warden" ? { attack: 0.7 } : { attack: 0.99 };
    const back = pose(kind, ready).local("tip"), strike = pose(kind, { attack: 0.5 }).local;
    assert.ok(strike("tip").z > back.z + 0.4, `${kind} swings forward`);
    assert.ok(strike("tip").z > strike("head").z + 0.15, `${kind} reaches past its body`);
  }
});

test("each counted step is a foot reaching the ground, in either direction", () => {
  for (const [kind, speed, forward] of [["warden", 1.5, 1], ["warden", 4, 1], ["ranger", 4, -1]]) {
    const actor = figure(kind), lowest = { footL: Infinity, footR: Infinity }, landings = [];
    let count = null;
    for (let i = 0; i <= 240; i += 1) {
      actor.update({ ...still, speed, forward, stride: i / 60 * speed * 2.8 }, { time: i / 60 });
      actor.object.updateMatrixWorld(true);
      const height = (name) => actor.anchors[name].getWorldPosition(new Vector3()).y;
      for (const name of Object.keys(lowest)) lowest[name] = Math.min(lowest[name], height(name));
      if (count !== null && actor.steps !== count) landings.push([height("footL"), height("footR")]);
      count = actor.steps;
    }
    assert.ok(landings.length >= 4, `${kind} takes ${landings.length} steps`);
    for (const [l, r] of landings) assert.ok(Math.min(l - lowest.footL, r - lowest.footR) < 0.08, `${kind} at ${speed}: ${l}, ${r}`);
    actor.update({ ...still, stride: 4 * speed * 2.8 }, { time: 4.02 });
    assert.equal(actor.steps, count);
  }
});

test("a shot starts at the weapon and settles to chest height", () => {
  for (const [kind, start] of [["ranger", 1.41], ["arcanist", 1.67]]) {
    const at = (remaining) => projectileHeight({ kind, range: 8, remaining });
    assert.ok(Math.abs(at(8) - start) < 1e-9 && at(7) < start && at(7) > at(6));
    assert.equal(at(0), 1.05);
  }
});

test("death falls before the body disappears", () => {
  for (const kind of ENEMIES) {
    const head = (death) => pose(kind, { death }).local("head").y;
    assert.ok(head(0.3) < head(0) && head(0.55) < 0.45, kind);
    assert.ok(head(0.9) < 0.45, kind);
    assert.equal(pose(kind, { death: 1 }).visible, false);
  }
});

test("wind-ups raise the weapon and draw their warning over combat effects", () => {
  for (const kind of ENEMIES) {
    assert.ok(pose(kind, {}, { windup: 1 }).local("handR").y > pose(kind).local("handR").y + 0.3, kind);
  }
  assert.equal(windupState({ windup: 0 }).active, false);
  const [attack] = ENEMY_ATTACKS.husk.attacks, area = { x: 10, z: 12, dx: 0, dz: 1, shape: attack.shape };
  assert.equal(windupState({ attack, windup: attack.windup }).progress, 0);
  assert.equal(windupState({ attack, windup: PLAYER_IMPACT_DELAY }).progress, 1);
  const overlays = createOverlays(), enemy = { id: "enemy", hp: 100, maxHp: 100 };
  const shown = (state) => {
    overlays.update([{ enemy, pose: still, attack: state }], new PerspectiveCamera(), state ? [state] : []);
    const meshes = [];
    overlays.object.traverseVisible((node) => { if (node.isMesh) meshes.push(node); });
    return meshes;
  };
  assert.equal(shown(undefined).length, 0);
  const warnings = shown({ attack, area, windup: 0.3 });
  assert.ok(warnings.length > 2);
  assert.ok(Math.min(...warnings.map((mesh) => mesh.renderOrder)) > createSoftBatch().object.renderOrder);
});

test("an opened enemy reels and carries a mark until it has been countered", () => {
  const overlays = createOverlays(), enemy = { id: "enemy", hp: 100, maxHp: 100 }, state = createEnemyAttack();
  const marks = () => {
    overlays.update([{ enemy, pose: still, attack: state }], new PerspectiveCamera(), []);
    let count = 0;
    overlays.object.traverseVisible((node) => { count += Number(Boolean(node.isMesh)); });
    return count;
  };
  assert.equal(marks(), 0);
  openEnemy(state, 1);
  assert.ok(marks() > 0);
  takeCounter(state);
  assert.equal(marks(), 0);
  for (const kind of ENEMIES) {
    const actor = figure(kind), head = () => { actor.object.updateMatrixWorld(true); return actor.anchors.head.getWorldPosition(new Vector3()).z; }, seen = [];
    actor.update(still, { time: 10 });
    const before = head();
    for (let i = 1; i <= 10; i += 1) { actor.update(still, { time: 10 + i / 60, opened: true }); seen.push(head()); }
    assert.ok(Math.min(...seen) < before - 0.06, `${kind} is thrown back`);
  }
});

test("the mark over an open enemy runs down with the opening, however long it is", () => {
  for (const [kind, seconds] of [["husk", 1.5], ["elite", 1.5], ["boss", 4]]) {
    const overlays = createOverlays(), state = createEnemyAttack(), enemy = { id: kind, hp: 100, maxHp: 100, boss: kind === "boss", elite: kind === "elite" };
    const left = () => {
      overlays.update([{ enemy, pose: still, attack: state }], new PerspectiveCamera(), []);
      let value = null;
      overlays.object.traverseVisible((node) => { value = node.material?.uniforms?.uLeft?.value ?? value; });
      return value;
    };
    openEnemy(state, seconds);
    assert.equal(left(), 1, kind);
    state.opened = seconds / 4;
    assert.ok(Math.abs(left() - 0.25) < 1e-9, kind);
    openEnemy(state, seconds);
    assert.equal(left(), 1, `${kind} opened again`);
  }
});

const LOWERED = { up: false, parried: false, points: 50, broken: 0 }, RAISED = { ...LOWERED, up: true };

/** Plays one Warden through [guard, seconds, attack] steps, and reads points in its own space after each. */
function shieldPlay(steps) {
  const actor = figure("warden"), seen = [];
  let time = 10;
  for (const [guard, seconds, attack = 0] of steps) {
    for (let left = Math.round(seconds * 60); left > 0; left--) actor.update({ ...still, attack }, { time: time += 1 / 60, guard });
    actor.object.updateMatrixWorld(true);
    seen.push(Object.fromEntries(["handL", "tip", "head"].map((name) => [name, actor.anchors[name].getWorldPosition(new Vector3()).sub(new Vector3(still.x, 0, still.z))])));
  }
  return seen;
}

test("raising the shield cuts a swing off for good, until the next one starts", () => {
  const [idle, , , cut, , next] = shieldPlay([[LOWERED, 0.2], [LOWERED, 0.1, 0.6], [RAISED, 0.2, 0.55], [LOWERED, 0.4, 0.5], [LOWERED, 0.2], [LOWERED, 0.1, 0.5]]);
  assert.ok(Math.abs(cut.tip.z - idle.tip.z) < 0.15);
  assert.ok(next.tip.z - idle.tip.z > 0.3);
});

test("the shield comes up in front of the chest, flies aside when it breaks, and rests at the side again", () => {
  const broken = { ...LOWERED, points: 0 };
  const [idle, up, hit, , broke, , after] = shieldPlay([[LOWERED, 0.2], [RAISED, 0.2], [{ ...RAISED, points: 30 }, 0.1],
    [{ ...broken, broken: 1.55 }, 1 / 60], [{ ...broken, broken: 1.45 }, 0.1], [{ ...broken, broken: 0.6 }, 0.5], [broken, 0.4]]);
  assert.ok(up.handL.z > idle.handL.z + 0.25 && Math.abs(up.handL.x) < 0.2, "raised");
  assert.ok(hit.handL.z < up.handL.z - 0.05, "a blow drives it back");
  assert.ok(broke.handL.x > 0.45, "a break throws it wide");
  assert.ok(after.handL.distanceTo(idle.handL) < 0.05, "carried again");
});

test("block effects start on the face of the raised shield", () => {
  const actor = figure("warden");
  for (let i = 0; i < 12; i += 1) actor.update(still, { time: 10 + i / 60, guard: RAISED });
  actor.object.updateMatrixWorld(true);
  // The middle of the drawn shield's front, in the space of the hand that carries it.
  const face = actor.anchors.handL.localToWorld(new Vector3(-0.135, -0.081, 0.07));
  assert.ok(face.distanceTo(new Vector3(still.x + SHIELD_FACE.side, SHIELD_FACE.up, still.z + SHIELD_FACE.ahead)) < 0.12, face.toArray().join());
});

test("a timed block sweeps the shield aside even on a tap, and only the next attack is the counter thrust", () => {
  const parried = { ...RAISED, parried: true };
  const [up, swept, , thrust, , slash] = shieldPlay([[RAISED, 0.2], [parried, 1 / 60], [LOWERED, 0.12], [LOWERED, 0.1, 0.5], [LOWERED, 0.5], [LOWERED, 0.1, 0.5]]);
  const [, , tapped] = shieldPlay([[RAISED, 0.2], [parried, 1 / 60], [LOWERED, 0.12]]);
  assert.ok(tapped.handL.x > up.handL.x + 0.2 && swept.handL.distanceTo(up.handL) < 0.3);
  const [, plain] = shieldPlay([[LOWERED, 0.3], [LOWERED, 0.1, 0.5]]);
  assert.ok(thrust.tip.z > 1.2 && Math.abs(thrust.tip.x) < 0.35, `the point is at ${thrust.tip.x}, ${thrust.tip.z}`);
  assert.ok(thrust.tip.distanceTo(plain.tip) > 0.2 && slash.tip.distanceTo(plain.tip) < 0.1);
});

test("every attack shows the same cue the same time before its blow, after a countdown", () => {
  const enemy = { id: "enemy", hp: 100, maxHp: 100 }, camera = new PerspectiveCamera(), gaps = new Map();
  for (const [kind, { attacks, rest }] of Object.entries(ENEMY_ATTACKS)) for (const attack of attacks) {
    const overlays = createOverlays(), state = createEnemyAttack(), at = { x: 0, z: 0 }, player = { x: 0, z: 3 };
    const name = `${kind} ${attack.id}`;
    let counted = 0, cues = 0, settled = null, before = Infinity;
    for (let time = 0; state.windup > 0 || time === 0; time += 1 / 60) {
      // Circling the enemy, so an area that still follows turns or moves on every step.
      Object.assign(player, { x: Math.sin(time * 3) * 3, z: Math.cos(time * 3) * 3 });
      updateEnemyAttack(state, 1 / 60, { attacks: [{ ...attack, from: 0, reach: 9 }], rest, enemy: at, target: player, canStart: true });
      if (state.windup <= 0) break;
      const now = state.windup <= DODGE_CUE, { cued, cueIn, flash, locked } = windupState(state), { x, z, dx, dz } = state.area;
      overlays.update([{ enemy, pose: still, attack: state }], camera, [state]);
      const marks = [], borders = [];
      overlays.object.traverseVisible((node) => {
        if (node.geometry?.type === "ShapeGeometry") marks.push(node);
        if (node.material?.uniforms?.uGap) borders.push(node.material.uniforms);
      });
      assert.equal(cued, now, name);
      assert.equal(marks.length > 0, now, `${name}: the mark appears with the cue`);
      assert.deepEqual(borders.map(({ uCued }) => uCued.value), [Number(now)], `${name}: the border turns solid with the cue`);
      if (now) {
        if (!cues++) assert.ok(flash > 0.85, `${name} flashes at the cue`);
        if (!locked) assert.equal(flash, 1, `${name} stays lit during its last turn`);
        else assert.deepEqual([x, z, dx, dz], settled ??= [x, z, dx, dz], `${name} moves after it settled`);
      } else {
        const gap = borders[0].uGap.value, key = cueIn.toFixed(2);
        assert.ok(flash === 0 && cueIn > 0 && cueIn < before && gap >= 1 / 3 && gap < 1, `${name} counts down to the cue`);
        if (gaps.has(key)) assert.ok(Math.abs(gaps.get(key) - gap) < 0.02, `${name}: the same gap means the same time left`);
        gaps.set(key, gap);
        before = cueIn;
        counted++;
      }
    }
    assert.ok(counted > 3 && cues && settled, `${name} counts down, cues and settles`);
    overlays.dispose();
  }
});

test("the wind-up mark stays clear above the health bar from every camera angle", () => {
  const { attacks: [attack] } = ENEMY_ATTACKS.gatekeeper, area = { x: 10, z: 12, dx: 0, dz: 1, shape: attack.shape };
  const camera = new PerspectiveCamera(50, 16 / 9, 0.1, 100);
  for (const pitch of [0.45, 0.9, 1.35]) {
    camera.position.set(10, Math.sin(pitch) * 18, 12 + Math.cos(pitch) * 18);
    camera.lookAt(10, 0, 12);
    camera.updateMatrixWorld(true);
    for (const boss of [true, false]) for (const windup of [DODGE_CUE, 0.2]) {
      const overlays = createOverlays();
      overlays.update([{ enemy: { id: "gatekeeper", boss, hp: 50, maxHp: 100 }, pose: still, attack: { attack, area, windup } }], camera);
      overlays.object.updateMatrixWorld(true);
      const bar = [], mark = [];
      overlays.object.traverseVisible((node) => {
        if (!node.isMesh) return;
        const { position } = node.geometry.attributes;
        for (let i = 0; i < position.count; i++) {
          (node.geometry.type === "PlaneGeometry" ? bar : mark).push(new Vector3().fromBufferAttribute(position, i).applyMatrix4(node.matrixWorld).project(camera).y);
        }
      });
      const height = Math.max(...mark) - Math.min(...mark);
      assert.equal(bar.length > 0, !boss, "only a boss has no bar overhead");
      assert.ok(Math.min(...mark) > Math.max(...bar), `boss ${boss} at ${pitch}`);
      assert.ok(height < (windup === 0.2 ? 0.08 : 0.14), `it takes ${height / 2} of the screen's height`);
    }
  }
});

test("the wind-up mark never covers the hero, and stays beside its attacker's head", () => {
  const { attacks: [attack] } = ENEMY_ATTACKS.gatekeeper, camera = new PerspectiveCamera(60, 16 / 9, 1, 120);
  const outline = (points) => {
    const flat = points.map((point) => point.project(camera)), xs = flat.map(({ x }) => x), ys = flat.map(({ y }) => y);
    return { left: Math.min(...xs), right: Math.max(...xs), low: Math.min(...ys), high: Math.max(...ys) };
  };
  let moved = 0;
  for (const pitch of [0.45, 0.9, 1.35]) for (const yaw of YAWS) for (const boss of [true, false]) {
    const overlays = createOverlays();
    for (let step = 0; step < 600; step++) {
      // Past the attacker on every side, close and far, with the camera on the hero as in the game.
      const angle = step * 0.31, away = 0.8 + (step % 97) / 16, hero = { x: 10 + Math.sin(angle) * away, z: 12 + Math.cos(angle) * away };
      camera.position.set(hero.x - Math.sin(yaw) * Math.cos(pitch) * 18, Math.sin(pitch) * 18, hero.z - Math.cos(yaw) * Math.cos(pitch) * 18);
      camera.lookAt(hero.x, 0, hero.z);
      camera.updateMatrixWorld(true);
      const state = { attack, area: { x: 10, z: 12, dx: 0, dz: 1, shape: attack.shape }, windup: DODGE_CUE * (1 - step % 7 / 8) };
      const draw = (at) => {
        overlays.update([{ enemy: { id: "attacker", boss, hp: 100, maxHp: 100 }, pose: still, attack: state }], camera, [], 0, at);
        overlays.object.updateMatrixWorld(true);
        const points = [];
        overlays.object.traverseVisible((node) => {
          if (node.geometry?.type !== "ShapeGeometry") return;
          const { position } = node.geometry.attributes;
          for (let i = 0; i < position.count; i++) points.push(new Vector3().fromBufferAttribute(position, i).applyMatrix4(node.matrixWorld));
        });
        return outline(points);
      };
      const usual = draw(null), mark = draw(hero);
      const body = outline([0, 2].flatMap((y) => [0, 1, 2, 3, 4, 5, 6, 7].map((i) => new Vector3(hero.x + Math.sin(i * Math.PI / 4) * 0.4, y, hero.z + Math.cos(i * Math.PI / 4) * 0.4))));
      const covers = ({ left, right, low, high }) => left < body.right && right > body.left && low < body.high && high > body.low;
      assert.ok(!covers(mark), `boss ${boss}, pitch ${pitch}, yaw ${yaw}, step ${step}`);
      if (covers(usual)) moved++;
      assert.ok(Math.abs(mark.low - usual.low) < 1e-6, "it only moves sideways");
      assert.ok(Math.abs(mark.left - usual.left) < 0.13, `it moves ${mark.left - usual.left}`);
    }
    overlays.dispose();
  }
  assert.ok(moved > 100);
});

test("every enemy id keeps one figure, and bosses and elites have their own", () => {
  for (const id of ["gatekeeper", "hollow-king", "vault-heart"]) assert.equal(enemyKind({ id, boss: true }), id);
  assert.equal(enemyKind({ id: "pack-0-0", elite: true }), "elite");
  const pack = Array.from({ length: 24 }, (_, i) => enemyKind({ id: `pack-${i >> 2}-${i & 3}` }));
  assert.deepEqual([...new Set(pack)].sort(), ["cultist", "husk"]);
  for (const kind of [...HEROES, ...ENEMIES]) assert.ok(motion.clips[FIGURES[kind].idle], kind);
  for (const { clip } of [ROLL, ...Object.values(SWINGS), ...HEROES.map((kind) => FIGURES[kind].attack)]) assert.ok(motion.clips[clip], clip);
  for (const { attacks } of Object.values(ENEMY_ATTACKS)) for (const { id, swing } of attacks) assert.ok(SWINGS[swing], id);
});

test("ground warnings cover exactly the area that is hit", () => {
  const inTriangles = (positions, x, z) => {
    for (let i = 0; i < positions.count; i += 3) {
      const side = [0, 1, 2].map((k) => {
        const a = i + k, b = i + (k + 1) % 3;
        return (positions.getX(b) - positions.getX(a)) * (z - positions.getZ(a)) - (positions.getZ(b) - positions.getZ(a)) * (x - positions.getX(a));
      });
      if (side.every((value) => value >= 0) || side.every((value) => value <= 0)) return true;
    }
    return false;
  };
  for (const [kind, { attacks }] of Object.entries(ENEMY_ATTACKS)) for (const { id, shape } of attacks) {
    const { area, edge } = warningGeometry(shape), facing = 0.7, dx = Math.sin(facing), dz = Math.cos(facing);
    let inside = 0;
    for (let i = 0; i < 1500; i++) {
      const x = ((i * 0.618034) % 1 - 0.5) * 24, z = ((i * 0.754878) % 1 - 0.5) * 24;
      // The warning is a many-sided polygon, so allow for the sliver between it and the true curve.
      const hit = (scale) => insideArea({ x: 5, z: -3, dx, dz, shape }, { x: 5 + (x * dz + z * dx) * scale, z: -3 + (z * dz - x * dx) * scale });
      if (hit(0.995) !== hit(1.005)) continue;
      assert.equal(inTriangles(area.attributes.position, x, z), hit(1), `${kind} ${id} at ${x}, ${z}`);
      inside += hit(1);
    }
    assert.ok(inside > 3, `${kind} ${id}`);
    for (let i = 0; i < edge.attributes.position.count; i++) {
      const x = edge.attributes.position.getX(i) * 0.999, z = edge.attributes.position.getZ(i) * 0.999;
      if (shape.type === "cone" || shape.type === "ring" || shape.points) continue;
      assert.ok(insideArea({ x: 0, z: 0, dx: 0, dz: 1, shape }, { x, z: z + 1e-6 }), `${kind} ${id} border`);
    }
  }
});

test("a dodge rolls the body low, head over heels, facing the way it travels", () => {
  for (const kind of HEROES) {
    const rolling = pose(kind, {}, { dodge: { progress: 0.5, yaw: 0 } });
    assert.ok(rolling.local("head").y < pose(kind).local("head").y - 0.6, kind);
  }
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

test("a struck figure is brightest at the blow and fades out instead of switching off", () => {
  const until = 5 + HIT_FLASH, at = (share) => hitFlash(until, 5 + HIT_FLASH * share);
  assert.ok(Math.abs(at(0) - 1) < 1e-9);
  assert.ok(at(0.25) > at(0.5) && at(0.5) > at(0.9) && at(0.9) > 0);
  assert.equal(at(1.5), 0);
  // Drawing runs slightly behind the game step, so the blow can still lie ahead of the drawn moment.
  assert.equal(at(-0.1), 1);
  assert.equal(hitFlash(undefined, 5), 0);
});

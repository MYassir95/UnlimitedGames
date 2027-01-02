import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PerspectiveCamera, Vector3 } from "./vendor/three/three.module.js";
import { AFTERBURN, ENEMY_ATTACKS, SECOND_PHASE, enemyKind, insideArea } from "./attacks.mjs";
import { createEnemyAttack, DODGE_CUE, PLAYER_IMPACT_DELAY, updateEnemyAttack } from "./combat.mjs";
import { createSoftBatch } from "./render/batch.mjs";
import { createFigureActor } from "./render/figure-actor.mjs";
import { FIGURES, ROLL, SWINGS } from "./render/figures.mjs";
import { createGreeting, createMerchant } from "./render/merchant.mjs";
import { createPuppet, parseMotion } from "./render/motion.mjs";
import { createOverlays, warningGeometry } from "./render/overlays.mjs";
import { FLAT_DEBRIS_HEIGHT, layoutScenery, planAlcoves } from "./render/scenery.mjs";
import { buildTerrain } from "./render/terrain.mjs";
import { generateFloor } from "./rules.mjs";
import { HIT_FLASH, crowdLight, hitFlash, projectileHeight, windupState } from "./visuals.mjs";
import { floorField } from "./zone.mjs";

const HEROES = ["warden", "arcanist", "ranger"];
const WARNINGS = [...Object.entries(ENEMY_ATTACKS), ...Object.entries(SECOND_PHASE), ["burning", { attacks: [AFTERBURN] }]];
const ENEMIES = ["husk", "cultist", "elite", "archer", "acolyte", "bulwark", "stalker", "bearer", "gatekeeper", "hollow-king", "vault-heart"];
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

test("the archer holds the string to the drawing hand until the arrow leaves the bow", () => {
  const actor = figure("archer"), point = (name) => actor.bones[name].getWorldPosition(new Vector3());
  actor.update({ ...still, attack: 0.5 }, { swing: "shoot" });
  assert.ok(point("nock").distanceTo(point("weapon")) < 0.02);
  assert.ok(point("bow").z - point("nock").z > 0.6);
  assert.ok(point("bow").distanceTo(point("hand_l")) < 0.13);
  actor.update({ ...still, attack: 0.42 }, { time: 0.05 });
  assert.ok(point("bow").distanceTo(point("nock")) < 0.2);
});

test("the acolyte raises the censer overhead and points it at the mark", () => {
  const high = pose("acolyte", {}, { swing: "ritual", windup: 1 }).local;
  const seal = pose("acolyte", { attack: 0.5 }, { swing: "ritual" }).local;
  assert.ok(high("tip").y > high("head").y + 0.35);
  assert.ok(seal("tip").z > 0.9 && seal("tip").y < high("tip").y - 0.5);
});

test("the bulwark shoves with the left shield while keeping the sword back", () => {
  const brace = pose("bulwark", {}, { swing: "shove", windup: 1 }).local;
  const impact = pose("bulwark", { attack: 0.5 }, { swing: "shove" }).local;
  assert.ok(brace("head").y < pose("bulwark").local("head").y - 0.12);
  assert.ok(impact("handL").z > brace("handL").z + 0.35);
  assert.ok(impact("handL").z > impact("tip").z);
});

test("the stalker coils, clears the ground and lands with both knives forward", () => {
  const coil = pose("stalker", {}, { swing: "leap", windup: 1 }).local;
  const apex = pose("stalker", { attack: 0.76 }, { swing: "leap" }).local;
  const land = pose("stalker", { attack: 0.5 }, { swing: "leap" }).local;
  assert.ok(coil("head").y < pose("stalker").local("head").y - 0.15);
  assert.ok(Math.min(apex("footL").y, apex("footR").y) > 0.23);
  for (const hand of ["handL", "handR"]) assert.ok(land(hand).z > land("head").z + 0.2);
});

test("the bearer folds low and throws both arms out at the burst", () => {
  const braced = pose("bearer", {}, { swing: "burst", windup: 1 }).local;
  const burst = pose("bearer", { attack: 0.5 }, { swing: "burst" }).local;
  assert.ok(braced("head").y < pose("bearer").local("head").y - 0.2);
  assert.ok(burst("handL").x - burst("handR").x > 1.1);
  assert.ok(burst("head").y > braced("head").y + 0.5);
});

function clipPose(clip, frame) {
  const puppet = createPuppet(motion);
  puppet.lay(clip, frame, [1, 1, 1], false);
  return (name) => puppet.place(puppet.named[name], new Vector3());
}

test("stagger reels back, buckles at the knees and recovers on planted feet", () => {
  const ready = clipPose("stagger", 0), reel = clipPose("stagger", 5), open = clipPose("stagger", 16);
  assert.ok(reel("Head").z < ready("Head").z - 0.25);
  assert.ok(open("Head").y < ready("Head").y - 0.15);
  for (const foot of ["foot_l", "foot_r"]) {
    assert.ok(ready(foot).distanceTo(open(foot)) < 0.015);
    assert.ok(ready(foot).distanceTo(reel(foot)) < 0.015);
  }
  assert.ok(ready("Head").distanceTo(clipPose("stagger", 30)("Head")) < 0.01);
});

test("the Warden keeps the shield socket on the left forearm through attack, roll and fall", () => {
  const actor = figure("warden"), at = name => actor.bones[name].getWorldPosition(new Vector3());
  for (let i = 0; i < 120; i++) {
    const t = (i % 30) / 30;
    actor.update({ ...still, speed: i < 30 ? 4 : 0, forward: 1, stride: i * 0.4,
      attack: i >= 30 && i < 60 ? 1 - t : 0, death: i >= 90 ? t : 0 },
    { time: i / 30, dodge: i >= 60 && i < 90 ? { progress: 1.5 * t, yaw: 0 } : null });
    const mount = at("bow"), wrist = at("hand_l"), elbow = at("lowerarm_l");
    assert.ok(mount.distanceTo(elbow.lerp(wrist, 0.5)) < 0.19, `shield detached at ${i}`);
  }
});

test("the Warden charges behind the left arm and strikes the ground with both hands on the hilt", () => {
  const guard = clipPose("bastion", 12), charge = clipPose("bash", 11);
  assert.ok(charge("hand_l").z > guard("hand_l").z + 0.25);
  const puppet = createPuppet(motion);
  puppet.lay("earthsplitter", 16, [1, 1, 1], false);
  const tip = puppet.named.weapon.localToWorld(new Vector3(0, FIGURES.warden.reach, 0));
  assert.ok(Math.abs(tip.y) < 0.08 && tip.z > 1.1);
  assert.ok(puppet.named.weapon.getWorldPosition(new Vector3()).distanceTo(puppet.named.bow.getWorldPosition(new Vector3())) < 0.15);
});

test("blink catches low, channel raises both arms, and the Ranger has three distinct releases", () => {
  assert.ok(clipPose("blink", 4)("Head").y < clipPose("blink", 15)("Head").y - 0.18);
  const raised = clipPose("channel", 12);
  for (const hand of ["hand_l", "hand_r"]) assert.ok(raised(hand).y > raised("Head").y);
  const fan = clipPose("fan", 10), rain = clipPose("rain", 10);
  assert.ok(fan("bow").z > fan("nock").z + 0.55);
  assert.ok(rain("bow").y > rain("nock").y + 0.3);
  assert.ok(clipPose("snare", 11)("hand_r").y < 1.05);
});

test("the cart skips the preview, survives a missing trader and ignores a late delivery", async (t) => {
  const warn = t.mock.method(console, "warn", () => {});
  const floor = { offers: [] }, preview = { enemies: [], boss: {}, shop: {} };
  let requests = 0;
  const assets = { motion, loadMerchant: async () => { requests++; throw new Error("offline"); } };
  const merchant = createMerchant({}, assets);
  merchant.update(0, still, preview);
  assert.equal(requests, 0);
  merchant.update(1, still, floor);
  await new Promise(resolve => setImmediate(resolve));
  merchant.update(2, still, floor);
  assert.equal(requests, 1);
  assert.equal(warn.mock.callCount(), 1);
  merchant.dispose();

  const late = createMerchant({}, { motion, loadMerchant: async () => null });
  late.update(3, still, floor);
  late.dispose();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(warn.mock.callCount(), 1);
});

test("the trader offers the bottle once per approach, even if the hero hovers at the boundary", () => {
  const greet = createGreeting();
  assert.ok(greet(0, 7) > motion.clips.greet.frames);
  assert.equal(greet(1, 4), 0);
  assert.equal(greet(1.5, 4.1), 12);
  assert.equal(greet(1.75, 3.9), 18);
  assert.ok(greet(3, 2) > motion.clips.greet.frames);
  greet(4, 6);
  assert.equal(greet(5, 3), 0);
  const rest = clipPose("appraise", 0)("weapon"), offered = clipPose("greet", 18)("weapon");
  assert.ok(offered.z > rest.z + 0.21 && offered.y > rest.y + 0.12);
  assert.ok(clipPose("appraise", 110)("weapon").distanceTo(rest) < 0.01);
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

test("every attack shows the same cue the same time before its blow, after a countdown", () => {
  const enemy = { id: "enemy", hp: 100, maxHp: 100 }, camera = new PerspectiveCamera(), gaps = new Map();
  for (const [kind, { attacks, rest }] of WARNINGS) for (const attack of attacks) {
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

test("of several warnings the next to land is on top and only later ones are held back", () => {
  const { attacks: [attack] } = ENEMY_ATTACKS.gatekeeper, camera = new PerspectiveCamera(), overlays = createOverlays();
  const at = (x, windup) => ({ attack, windup, area: { x, z: 0, dx: 0, dz: 1, shape: attack.shape } });
  const drawn = (attacks) => {
    overlays.update([], camera, attacks);
    return overlays.object.children.filter(({ visible, children }) => visible && children[0].material?.uniforms?.uFill)
      .map(({ position, children: [area, edge] }) => ({ x: position.x, area, edge, wait: area.material.uniforms.uWait.value })).sort((a, b) => a.x - b.x);
  };
  const [soon, late] = drawn([at(0, DODGE_CUE + 0.1), at(1, DODGE_CUE + 0.4)]);
  assert.equal(soon.wait, 0);
  assert.ok(late.wait > 0.5);
  assert.ok(soon.area.renderOrder > late.area.renderOrder && soon.edge.renderOrder > late.edge.renderOrder);
  assert.ok(late.edge.renderOrder > soon.area.renderOrder, "no area covers a border");
  assert.deepEqual(drawn([at(0, 0.1), at(1, DODGE_CUE)]).map(({ wait }) => wait), [0, 0], "the cue is never held back");
  overlays.dispose();
});

test("a warning gives off no more light in all than a normal one, however large", () => {
  const camera = new PerspectiveCamera(), overlays = createOverlays(), heat = (shape) => {
    overlays.update([], camera, [{ attack: { id: "staged", windup: 1, shape }, windup: 0.8, area: { x: 0, z: 0, dx: 0, dz: 1, shape } }]);
    const [area] = overlays.object.children.find(({ visible, children }) => visible && children[0].material?.uniforms?.uFill).children;
    return { quiet: area.material.uniforms.uQuiet.value, light: area.material.uniforms.uQuiet.value * area.geometry.userData.size };
  };
  assert.equal(heat({ type: "circle", radius: 3 }).quiet, 1, "a small one is left alone");
  const whole = heat({ type: "ring", inner: 3.2, outer: 13 }), normal = heat({ type: "circle", radius: 4.4 });
  assert.ok(whole.light <= normal.light * 1.05, `${whole.light} against ${normal.light}`);
  overlays.dispose();
});

test("crossing lines share one outline, and fill the crossing once", () => {
  const shape = { type: "line", width: 2, length: 8, turns: [0, Math.PI / 2] }, { area, edge } = warningGeometry(shape);
  const ground = area.getAttribute("position");
  let covered = 0;
  for (let i = 0; i < ground.count; i += 3) {
    const [x, z, bx, bz, cx, cz] = [0, 1, 2].flatMap((k) => [ground.getX(i + k), ground.getZ(i + k)]);
    covered += Math.abs((bx - x) * (cz - z) - (cx - x) * (bz - z)) / 2;
  }
  assert.ok(Math.abs(covered - 31) < 0.01, `two lines of 16 m² that share 1 m² cover ${covered}`);
  const points = edge.getAttribute("position"), outer = edge.getAttribute("strip");
  let far = 0;
  for (let i = 0; i < points.count; i += 6) {
    const x = (points.getX(i) + points.getX(i + 1)) / 2, z = (points.getZ(i) + points.getZ(i + 1)) / 2;
    assert.equal(outer.getY(i), 0);
    assert.ok(!(Math.abs(x) < 0.99 && z > 0.01 && z < 7.99) && !(Math.abs(z) < 0.99 && x > 0.01 && x < 7.99), `a border at ${x}, ${z}`);
    if (Math.abs(x) > 7.9 || z > 7.9) far++;
  }
  assert.ok(far > 20, "the ends keep their borders");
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
      assert.equal(bar.length > 0, !boss, "a guardian's health is the bar at the top of the screen");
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
  for (const [kind, { attacks }] of WARNINGS) for (const { id, shape } of attacks) {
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

test("enemies pressing in on the hero are dimmer, and those further off keep their light", () => {
  assert.ok(crowdLight(1.5) < 0.6);
  assert.ok(crowdLight(2.5) > crowdLight(1.7));
  assert.equal(crowdLight(3.5), 1);
  assert.equal(crowdLight(1, 0.5), 1, "one about to strike is lit");
});

test("the leg that lunged in a swing steps back instead of snapping home when the rules are done", () => {
  const actor = figure("warden"), foot = new Vector3(), last = new Vector3(), frame = 1 / 60;
  for (let i = -20; i < 50; i++) {
    actor.update({ ...still, attack: i < 0 ? 0 : Math.max(0, 1 - i * frame * 3) }, { time: (i + 20) * frame });
    actor.object.updateMatrixWorld(true);
    actor.bones.foot_l.getWorldPosition(foot);
    if (i > 12) assert.ok(foot.distanceTo(last) < 0.25, `frame ${i}: the foot jumped`);
    last.copy(foot);
  }
});

test("a blow throws the body away from whoever struck it, over planted feet", () => {
  const thrown = (blow) => {
    const actor = figure("elite"), at = (name) => actor.bones[name].getWorldPosition(new Vector3());
    for (let i = 0; i < 20; i++) actor.update(still, { time: i / 60 });
    const head = at("Head"), foot = at("foot_l");
    let far = 0;
    for (let i = 0; i < 12; i++) {
      actor.update({ ...still, hit: 1 - i / 15 }, { time: (20 + i) / 60, blow });
      actor.object.updateMatrixWorld(true);
      far = Math.max(far, (at("Head").x - head.x) * blow.x);
      assert.ok(at("foot_l").distanceTo(foot) < 0.05, "the feet stay planted");
    }
    return far;
  };
  assert.ok(thrown({ x: 1, z: 0 }) > 0.05);
  assert.ok(thrown({ x: -1, z: 0 }) > 0.05);
});

test("offscreen warning warm-up reuses the real meshes and never leaves a visible cue", () => {
  const overlays = createOverlays(), camera = new PerspectiveCamera();
  const visible = () => {
    const meshes = [];
    overlays.object.traverseVisible(node => { if (node.isMesh) meshes.push(node); });
    return meshes;
  };
  let warmed;
  overlays.warm(() => {
    warmed = visible();
    assert.equal(warmed.length, 10);
    assert.ok(warmed.every(mesh => !mesh.frustumCulled));
  });
  assert.equal(visible().length, 0);
  assert.ok(warmed.every(mesh => mesh.frustumCulled));
  const geometry = new Set(warmed.map(mesh => mesh.geometry));
  for (const attack of [...ENEMY_ATTACKS.elite.attacks, AFTERBURN]) {
    const state = { attack, windup: 0.1, area: { x: 1, z: 1, dx: 0, dz: 1, shape: attack.shape } };
    overlays.update([], camera, [state]);
    assert.equal(visible().length, 2);
    assert.ok(visible().every(mesh => warmed.includes(mesh) && geometry.has(mesh.geometry)));
  }
  assert.throws(() => overlays.warm(() => { throw Error("failed draw"); }), /failed draw/);
  assert.equal(visible().length, 0);
  assert.ok(warmed.every(mesh => mesh.frustumCulled));
  overlays.dispose();
});

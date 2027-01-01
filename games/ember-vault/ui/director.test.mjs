import test from "node:test";
import assert from "node:assert/strict";
import { createArpgCamera } from "../../../template/src/genres/arpg/index.js";
import { ENEMY_ATTACKS, insideArea, SECOND_PHASE } from "../attacks.mjs";
import { createDirector, frameFight, inTheFight, PLAY_VIEW, SCENES, underThreat } from "./director.mjs";

const STEP = 1 / 60, hero = { x: 0, z: 0 }, rest = { hero, aim: { x: 0, z: 1 }, moved: { x: 0, z: 0 }, foes: [] };

function setUp({ still = false } = {}) {
  const heard = [], camera = createArpgCamera({ ...PLAY_VIEW });
  const director = createDirector({ camera, bus: { emit: (event, detail) => heard.push([event, detail]) }, still: () => still });
  const run = (seconds, view = rest) => {
    let cuts = 0;
    for (let i = 0; i < Math.round(seconds / STEP); i++) if (director.update(STEP, view)) cuts++;
    return cuts;
  };
  return { camera, director, heard, run };
}

test("the camera steps back for a fight and comes in again after it", () => {
  assert.equal(frameFight(hero, []).back, 0);
  assert.equal(frameFight(hero, [{ x: 2, z: 0 }]).back, 0, "a duel at arm's length needs no more room");
  assert.ok(frameFight(hero, [{ x: 9, z: 0 }]).back > 3);
  assert.equal(frameFight(hero, [{ x: 40, z: 0 }]).back, frameFight(hero, [{ x: 90, z: 0 }]).back, "it goes only so far");
  const guardian = frameFight(hero, [{ x: 0, z: 6, boss: true }, { x: 5, z: 0 }]);
  assert.ok(guardian.back > 3 && guardian.z > 0.5 && guardian.x === 0, "a guardian matters more than those around it");
  const near = { x: 0, z: 2, boss: true };
  assert.ok(frameFight(hero, [{ ...near, phase: 2 }]).back > frameFight(hero, [near]).back + 3, "its second half marks more ground");
  const { camera, run } = setUp();
  run(3, { ...rest, foes: [{ x: 9, z: 0 }] });
  assert.ok(camera.distance > PLAY_VIEW.distance + 3);
  run(6);
  assert.ok(Math.abs(camera.distance - PLAY_VIEW.distance) < 0.1);
});

test("a guardian's marks are in view all round the hero, and its shorter lines to their far end", () => {
  // Shares of the window's height: the guardian's health bar ends at the first, the health and skills begin at the second.
  const BAR = 0.1, SKILLS = 0.88, AROUND = 6, WHOLE = 9.5, FAR = 16;
  const attacksIn = (table) => ["gatekeeper", "hollow-king", "vault-heart"].flatMap((id) => table[id].attacks.map((attack) => ({ name: `${id}, ${attack.id}`, ...attack })));
  // Each half has its own framing, so its attacks are judged by that one.
  for (const [phase, attacks] of [[1, attacksIn(ENEMY_ATTACKS)], [2, attacksIn(SECOND_PHASE)]]) for (const far of [1.4, 2.5, 5, 9]) for (let degrees = 0; degrees < 360; degrees += 30) {
    const dx = Math.sin(degrees * Math.PI / 180), dz = Math.cos(degrees * Math.PI / 180), stands = { x: dx * far, z: dz * far };
    const { camera, run } = setUp();
    camera.followImmediately({ ...stands, y: 0 });
    run(5, { ...rest, hero: stands, aim: { x: -dx, z: -dz }, foes: [{ x: 0, z: 0, boss: true, phase }] });
    for (const aspect of [16 / 9, 16 / 10]) {
      const m = camera.getViewProjection(aspect);
      for (const { name, shape, at, from = 0, reach } of attacks) {
        if (far < from || (reach && far > reach + 1)) continue;
        const area = { ...(at === "target" ? stands : { x: 0, z: 0 }), dx, dz, shape };
        const within = shape.type === "line" && shape.length <= WHOLE ? FAR : AROUND;
        let marked = 0, hidden = 0;
        for (let x = -within; x <= within; x += 0.5) for (let z = -within; z <= within; z += 0.5) {
          const point = { x: stands.x + x, z: stands.z + z };
          if (Math.hypot(x, z) > within || !insideArea(area, point)) continue;
          const w = m[3] * point.x + m[11] * point.z + m[15];
          const right = (1 + (m[0] * point.x + m[8] * point.z + m[12]) / w) / 2, down = (1 - (m[1] * point.x + m[9] * point.z + m[13]) / w) / 2;
          marked++;
          if (right < 0.01 || right > 0.99 || down < BAR || down > SKILLS) hidden++;
        }
        assert.ok(hidden <= marked * 0.06, `${name} from ${far} m at ${degrees} degrees, ${aspect.toFixed(2)}: ${hidden} of ${marked} hidden`);
      }
    }
  }
});

test("a new place is seen from further off first, unless motion is unwelcome", () => {
  const { camera, director, run } = setUp();
  director.arrive();
  run(STEP);
  assert.ok(camera.distance > PLAY_VIEW.distance + 5);
  run(5);
  assert.ok(Math.abs(camera.distance - PLAY_VIEW.distance) < 0.1);
  const calm = setUp({ still: true });
  calm.director.arrive();
  calm.run(STEP);
  assert.equal(calm.camera.distance, PLAY_VIEW.distance);
});

test("whoever is near or shares a sealed arena is part of the fight", () => {
  const world = (arenaLocked) => ({ hero, zone: { arenaLocked }, enemies: [{ x: 3, z: 0, hp: 5 }, { x: 2, z: 0, hp: 0 }, { x: 30, z: 0, hp: 5 }, { x: 12, z: 0, hp: 9, boss: true }] });
  assert.equal(inTheFight(world(false)).length, 1);
  assert.equal(inTheFight(world(true)).length, 2);
});

test("a fight waits for whoever comes back while anything may strike, also without an enemy near", () => {
  const calm = { hero, zone: {}, enemies: [], fuses: [], enemyAttacks: new Map(), projectiles: [], areas: [], hazards: { glowing: () => null } };
  assert.equal(underThreat(calm), false);
  assert.equal(underThreat({ ...calm, projectiles: [{ team: "hero" }], enemyAttacks: new Map([["one", { windup: 0 }]]) }), false);
  for (const threat of [{ enemies: [{ x: 3, z: 0, hp: 5 }] }, { fuses: [{}] }, { enemyAttacks: new Map([["loose:one", { windup: 0.02 }]]) },
    { projectiles: [{ team: "enemy" }] }, { areas: [{ team: "enemy" }] }, { hazards: { glowing: () => "vent" } }]) assert.equal(underThreat({ ...calm, ...threat }), true, Object.keys(threat)[0]);
});

test("a guardian is met in a held scene behind a veil, and play comes back where it was", () => {
  const { camera, director, heard, run } = setUp(), { arrive, stay, leave } = SCENES.guardian;
  run(1);
  const before = { yaw: camera.yaw, pitch: camera.pitch, z: camera.target.z };
  director.stage("guardian", { x: 6, z: 0 }, { from: hero, guardian: "gatekeeper", floor: 1 });
  assert.deepEqual(heard.at(-1), ["vault:scene", { name: "guardian", guardian: "gatekeeper", floor: 1 }]);
  assert.equal(director.pace, 0);
  assert.equal(run(arrive - 0.05), 0);
  assert.equal(camera.pitch, before.pitch, "nothing moves until the veil is shut");
  assert.deepEqual(heard.at(-1), ["vault:veil", { shut: true }]);
  assert.equal(run(0.1), 1, "the picture cuts once");
  assert.deepEqual({ x: camera.target.x, z: camera.target.z }, { x: 6, z: 0 });
  assert.deepEqual(heard.at(-1), ["vault:veil", { shut: false }]);
  assert.equal(run(stay + leave - 0.1), 0);
  assert.equal(director.pace, 0, "the guardian cannot strike before the player sees it");
  assert.equal(run(0.2), 1);
  assert.equal(director.scene, null);
  assert.equal(director.pace, 1);
  assert.ok(Math.abs(camera.target.z - before.z) < 0.01);
  assert.deepEqual({ yaw: camera.yaw, pitch: camera.pitch }, { yaw: before.yaw, pitch: before.pitch });
  assert.deepEqual(heard.slice(-2).map(([event, { shut, name }]) => [event, shut ?? name]), [["vault:veil", false], ["vault:scene", null]]);
});

test("coming back to a fight holds it for a moment, also for players who want less motion", () => {
  for (const still of [false, true]) {
    const { camera, director, run } = setUp({ still });
    run(1);
    const { distance } = camera;
    director.hold(0.8);
    run(0.5);
    director.skip();
    assert.equal(director.pace, 0);
    assert.equal(director.scene, null);
    run(0.35);
    assert.equal(director.pace, 1);
    assert.ok(Math.abs(camera.distance - distance) < 0.01, "and the camera stays where it is");
    director.hold(0.8);
    director.end();
    assert.equal(director.pace, 1, "a new zone waits for nobody");
  }
});

test("a scene can be cut short, but not by the blow that was already on its way", () => {
  const { director, run } = setUp();
  director.stage("guardian", { x: 6, z: 0 }, { from: hero });
  run(0.3);
  director.skip();
  run(0.4);
  assert.equal(director.scene, "guardian");
  run(0.3);
  director.skip();
  run(SCENES.guardian.leave + 0.05);
  assert.equal(director.scene, null);
});

test("the phase close-up holds both fighters, can be skipped and is absent with reduced motion", () => {
  for (const still of [false, true]) {
    const { director, run } = setUp({ still });
    director.stage("phase", { x: 6, z: 0 }, { guardian: "gatekeeper", floor: 1 });
    run(0.3);
    assert.equal(director.pace, still ? 1 : 0);
    director.skip();
    run(0.35);
    assert.equal(director.scene, null);
    assert.equal(director.pace, 1);
  }
});

test("a victory is slow for a moment and the camera glides, never cuts", () => {
  const { camera, director, run } = setUp(), { arrive, stay, leave } = SCENES.triumph;
  director.stage("triumph", { x: 2, z: 0 });
  assert.ok(director.pace > 0 && director.pace < 1);
  let last = camera.distance, cuts = 0;
  for (let i = 0; i < (arrive + stay + leave) / STEP + 2; i++) {
    cuts += run(STEP);
    assert.ok(Math.abs(camera.distance - last) < 0.4);
    last = camera.distance;
  }
  assert.equal(cuts, 0);
  assert.equal(director.scene, null);
  assert.equal(camera.pitch, PLAY_VIEW.pitch);
});

test("a fall is seen from the side, by the shorter way round", () => {
  const { camera, director, run } = setUp();
  director.stage("defeat", hero, { from: { x: 0.5, z: -3 } });
  run(SCENES.defeat.arrive + 0.1);
  const seen = { x: Math.sin(camera.yaw), z: Math.cos(camera.yaw) };
  assert.ok(Math.abs(seen.x * 0.5 - seen.z * 3) / Math.hypot(0.5, 3) < 0.02, "neither stands in front of the other");
  assert.ok(Math.abs(camera.yaw) < Math.PI / 2 + 0.01);
  director.end();
  assert.equal(camera.yaw, PLAY_VIEW.yaw);
});

test("a new zone ends any scene and lifts the veil", () => {
  const { camera, director, heard, run } = setUp();
  director.stage("guardian", { x: 6, z: 0 }, { from: hero });
  run(0.1);
  director.end();
  assert.equal(director.scene, null);
  assert.equal(camera.pitch, PLAY_VIEW.pitch);
  assert.ok(heard.some(([event, { shut }]) => event === "vault:veil" && shut === false));
});

test("players who ask for less motion get neither scenes nor kicks", () => {
  const { director, heard, run } = setUp({ still: true });
  director.stage("guardian", { x: 6, z: 0 }, { from: hero });
  director.push({ x: 1, z: 0 }, 5);
  run(0.1);
  assert.equal(director.scene, null);
  assert.equal(director.pace, 1);
  assert.equal(director.offset.x, 0);
  assert.equal(heard.length, 0);
});

test("a blow pushes the picture its own way and it settles again", () => {
  const { director, run } = setUp();
  director.push({ x: 1, z: 0 }, 3);
  run(0.05);
  assert.ok(director.offset.x > 0.03 && director.offset.x < 0.5);
  run(1);
  assert.ok(Math.abs(director.offset.x) < 0.001);
});

test("zoom has limits and goes back to the game's own framing", () => {
  const { camera, director, run } = setUp();
  for (let i = 0; i < 40; i++) director.zoom(1.1);
  run(0.1);
  assert.ok(camera.distance > PLAY_VIEW.distance && camera.distance < PLAY_VIEW.distance * 1.6);
  director.reset();
  run(0.1);
  assert.equal(camera.distance, PLAY_VIEW.distance);
});

test("threat and camera agree at the engagement boundary and ignore sleeping enemies", () => {
  const world = { hero, zone: {}, enemies: [{ x: 6, z: 8, hp: 1 }, { x: 0, z: 1, hp: 1, asleep: true }],
    fuses: [], enemyAttacks: new Map(), projectiles: [], areas: [], hazards: { glowing: () => null } };
  assert.deepEqual(inTheFight(world), []);
  assert.equal(underThreat(world), false);
  world.enemies[0].x -= 0.001;
  assert.deepEqual(inTheFight(world), [world.enemies[0]]);
  assert.equal(underThreat(world), true);
});

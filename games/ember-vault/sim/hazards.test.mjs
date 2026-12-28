import assert from "node:assert/strict";
import test from "node:test";
import { DODGE } from "../combat.mjs";
import { hazardPhase } from "../zone.mjs";
import { play, record, room } from "./fixtures.mjs";
import { HAZARDS } from "./hazards.mjs";
import { STEP } from "./world.mjs";

/** Plates on the cells (4, 4) and (5, 4), so from 7 to 11 along x and 7 to 9 along z. Idle 1 s, warn 1 s, up 1 s. */
function trapped(kind = "blades", { hero = { x: 20, z: 20 }, enemy = { x: 8, z: 14 } } = {}) {
  const world = room({ behaviours: { chase() {} }, kinds: { husk: { behaviour: "chase", rest: 1, attacks: [] }, gatekeeper: { behaviour: "chase", rest: 1, attacks: [] } },
    floorExtras: { hazards: [{ id: "trap", kind, cells: [{ x: 4, y: 4 }, { x: 5, y: 4 }], period: 3, warn: 1, active: 1, offset: 0 }] } });
  Object.assign(world.hero, hero);
  Object.assign(world.enemies[0], enemy);
  return world;
}
const until = (world, seconds) => play(world, Math.round((seconds - world.time) / STEP));

test("plates announce themselves, then strike once on every beat", () => {
  const world = trapped("blades", { hero: { x: 8, z: 8 } }), log = record(world, "hazard:warn", "hazard:strike", "impact"), { hero } = world;
  until(world, 1.9);
  assert.equal(hero.hp, 80);
  assert.deepEqual(log.map(({ event }) => event), ["hazard:warn"]);
  assert.deepEqual([log[0].kind, log[0].x, log[0].z], ["blades", 9, 8]);
  play(world, 90);
  assert.equal(hero.hp, 80 - HAZARDS.blades.damage);
  assert.deepEqual(log.map(({ event }) => event), ["hazard:warn", "hazard:strike", "impact"]);
  play(world, 200);
  assert.equal(hero.hp, 80 - HAZARDS.blades.damage * 2);
});

test("the damage comes on the beat that is drawn, and only on the plates", () => {
  const world = trapped("blades", { hero: { x: 8, z: 8 } }), [hazard] = world.floor.hazards;
  while (world.hero.hp === 80) world.update(STEP);
  const { phase, progress } = hazardPhase(hazard, world.time);
  assert.equal(phase, "active");
  assert.ok(progress < 0.05);
  const beside = trapped("blades", { hero: { x: 8, z: 9.2 } });
  play(beside, 400);
  assert.equal(beside.hero.hp, 80);
});

test("whoever steps onto raised blades late is struck as well", () => {
  const world = trapped("blades", { hero: { x: 20, z: 20 } });
  until(world, 2.6);
  Object.assign(world.hero, { x: 8, z: 8 });
  play(world, 2);
  assert.equal(world.hero.hp, 80 - HAZARDS.blades.damage);
});

test("a dodge passes through unhurt and earns nothing", () => {
  const world = trapped("blades", { hero: { x: 8, z: 6.6 } }), log = record(world, "evaded", "dodge:evade");
  until(world, 2.2);
  world.update(STEP, { move: { x: 0, z: 1 }, dodge: true });
  play(world, Math.ceil(DODGE.duration / STEP), { move: { x: 0, z: 1 } });
  assert.ok(world.hero.z > 9);
  assert.equal(world.hero.hp, 80);
  assert.equal(world.hero.focus, 0);
  assert.equal(log.length, 0);
});

test("an enemy on the plates takes twice as much, without stopping the action", () => {
  const world = trapped("blades", { hero: { x: 14, z: 8 }, enemy: { x: 10, z: 8 } });
  until(world, 1.99);
  play(world, 5);
  assert.equal(world.enemies[0].hp, 100 - HAZARDS.blades.damage * 2);
  assert.equal(world.hitStop.active, false);
  assert.equal(world.hero.focus, 0);
});

test("nothing happens to enemies too far away to be awake", () => {
  const world = trapped("blades", { hero: { x: 28, z: 8 }, enemy: { x: 8, z: 8 } });
  play(world, 400);
  assert.equal(world.enemies[0].hp, 100);
});

test("a vent leaves its victim burning and a ledge slows", () => {
  const vent = trapped("vent", { hero: { x: 8, z: 8 } });
  until(vent, 2.1);
  assert.ok(vent.statuses.get("hero", "burn"));
  const after = vent.hero.hp;
  Object.assign(vent.hero, { x: 20, z: 20 });
  play(vent, 70);
  assert.ok(vent.hero.hp < after);
  const ledge = trapped("ledge", { hero: { x: 8, z: 8 } });
  until(ledge, 2.1);
  assert.ok(ledge.statuses.speed("hero") < 1);
});

test("enemies wait beside glowing plates and leave them, but do not step onto them", () => {
  const world = trapped("blades");
  const off = { x: 8, z: 9.05 }, on = { x: 8, z: 8 };
  until(world, 0.5);
  assert.equal(world.hazards.deters(off, 8, 8.9), false);
  until(world, 1.5);
  assert.equal(world.hazards.deters(off, 8, 8.9), true);
  assert.equal(world.hazards.deters(on, 8, 8.1), false);
  assert.equal(world.hazards.deters(on, 8, 9.1), false);
  assert.equal(world.hazards.under(on).phase, "warn");
  assert.equal(world.hazards.under(off), undefined);
  assert.deepEqual([world.hazards.glowing(off, 2), world.hazards.glowing({ x: 20, z: 20 }, 2)], ["blades", null]);
});

test("a chasing enemy crosses when the plates rest", () => {
  const world = room({ floorExtras: { hazards: [{ id: "trap", kind: "blades", cells: [{ x: 4, y: 5 }], period: 4, warn: 1, active: 0.75, offset: 1 }] } });
  const [enemy] = world.enemies;
  Object.assign(world.hero, { x: 8, z: 4 });
  Object.assign(enemy, { x: 8, z: 14 });
  play(world, 600);
  assert.equal(enemy.hp, 100);
  assert.ok(enemy.z < 9, `still at ${enemy.z}`);
});

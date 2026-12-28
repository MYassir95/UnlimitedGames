import test from "node:test";
import assert from "node:assert/strict";
import { STEP } from "./world.mjs";
import { play, record, room } from "./fixtures.mjs";

const circle = { kind: "pulse", x: 8, z: 10, shape: { type: "circle", radius: 5 }, damage: 5 };

test("either team can burst once or tick up to and including expiry without hitting allies", () => {
  for (const team of ["hero", "enemy"]) for (const periodic of [false, true]) {
    const world = room();
    const events = record(world, "area:created", "area:burst", "area:tick", "area:ended");
    world.area({ ...circle, team, attackerId: team === "hero" ? "hero" : "one",
      duration: 0.3, ...(periodic ? { interval: 0.1 } : {}) });
    play(world, 5);
    assert.deepEqual(events.map((e) => e.event), ["area:created"]);
    play(world, 30);
    assert.deepEqual(events.map((e) => e.event),
      ["area:created", ...(periodic ? ["area:tick", "area:tick", "area:tick"] : ["area:burst"]), "area:ended"]);
    const damage = periodic ? 15 : 5;
    assert.equal(world.hero.hp, team === "hero" ? 80 : 80 - damage);
    assert.equal(world.enemies[0].hp, team === "hero" ? 100 - damage : 100);
    assert.equal(world.areas.length, 0);
  }
});

test("walls, the locked guardian and invulnerability protect against area damage and attached statuses", () => {
  const world = room();
  world.floor.layers[0].data[5 * world.floor.width + 4] = 2;
  world.area({ ...circle, team: "hero", attackerId: "hero", z: 8, duration: STEP });
  world.area({ ...circle, team: "hero", attackerId: "hero", x: 26, z: 26, duration: STEP });
  world.update(STEP);
  assert.deepEqual(world.enemies.map((e) => e.hp), [100, 100]);
  const events = record(world, "dodge:evade");
  world.area({ ...circle, team: "enemy", attackerId: "one", z: 8, duration: STEP,
    statuses: [{ kind: "root", duration: 1 }] });
  world.update(STEP, { dodge: true });
  assert.equal(world.statuses.get("hero", "root"), undefined);
  assert.equal(world.hero.hp, 80);
  assert.equal(events[0].attack, "pulse");
});

test("a warned enemy shot launches along its committed direction and has to travel before hitting", () => {
  const attack = { id: "shot", windup: 0.6, track: 0.1, recovery: 1, reach: 6, damage: 2,
    shape: { type: "line", width: 1.4, length: 6 }, projectile: { kind: "arrow", range: 6, speed: 12 } };
  const world = room({ kinds: { husk: { behaviour: "chase", rest: 1, attacks: [attack] } } });
  const events = record(world, "attack:start", "attack:swing", "attack:strike", "projectile:hostile", "impact");
  play(world, 38);
  assert.deepEqual(events.map((e) => e.event), ["attack:start", "attack:swing", "attack:strike", "projectile:hostile"]);
  assert.equal(world.hero.hp, 80);
  play(world, 20);
  assert.equal(events.at(-1).attackerId, "one");
  assert.equal(world.hero.hp, 70);
});

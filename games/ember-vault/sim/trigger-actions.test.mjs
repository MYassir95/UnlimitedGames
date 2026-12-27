import test from "node:test";
import assert from "node:assert/strict";
import { CHAIN_LIMIT } from "./triggers.mjs";
import { play, record, room } from "./fixtures.mjs";
import { STEP } from "./world.mjs";

/** A room with more husks at the given points, all of them holding still. */
function crowd(points, entries, options) {
  const world = room({ behaviours: { chase() {} }, ...options });
  world.build.entries.push(...entries.map((entry, i) => ({ id: `own-${i}`, ...entry })));
  points.forEach(([x, z, hp = 100], i) => {
    const enemy = { ...world.enemies[0], id: `extra-${i}`, x, z, hp, maxHp: 100, timer: 99 };
    world.enemies.push(enemy);
    world.actors.set(enemy.id, enemy);
    world.runtime.health.register({ id: enemy.id, maxHealth: 100, health: hp });
  });
  world.enemies[0].timer = 99;
  return world;
}
const kill = (world, targetId = "one") => world.hit({ attackerId: "hero", targetId, amount: 500 });
const damageTo = (world, id) => 100 - world.actors.get(id).hp;

test("a kill throws shards only at enemies in reach, and not back into the fallen one", () => {
  const world = crowd([[11, 12], [8, 15], [8, 24]], [{ triggers: [{ on: "kill", do: "shards", count: 3, share: 0.5, range: 5 }] }]);
  const shots = record(world, "projectile:spawn");
  kill(world);
  assert.equal(shots.length, 2, "one per enemy in reach, however many it could throw");
  play(world, 40);
  assert.equal(damageTo(world, "extra-0"), 9);
  assert.equal(damageTo(world, "extra-1"), 9);
  assert.equal(damageTo(world, "extra-2"), 0);
});

test("a chain of kills ends at the limit even in a full room", () => {
  const row = Array.from({ length: 9 }, (_, i) => [2 + i * 2.4, 20, 1]);
  const world = crowd(row, [{ triggers: [{ on: "kill", do: "area", kind: "fire-burst", radius: 2.6, share: 1 }] }]);
  world.hit({ attackerId: "hero", targetId: "extra-0", amount: 5 });
  play(world, 120);
  const dead = world.enemies.filter(({ hp }) => hp <= 0).length;
  assert.equal(dead, 1 + CHAIN_LIMIT);
});

test("damage from an effect fires no hit trigger, stops nothing and earns no Focus", () => {
  const world = crowd([], [{ triggers: [{ on: "hit", do: "area", kind: "shockwave", radius: 3, share: 0.5 }] }]);
  world.hit({ attackerId: "hero", targetId: "one", amount: 1 });
  play(world, 10);
  world.hitStop.consume(1);
  const bursts = record(world, "area:created", "impact");
  play(world, 60);
  assert.deepEqual(bursts, []);
  assert.equal(damageTo(world, "one"), 1 + 9);
  assert.equal(world.hero.focus, 0);
});

test("fire jumps from an enemy that dies burning, and only from one that burns", () => {
  const spread = { triggers: [{ on: "kill", against: "burn", do: "status", status: { kind: "burn", share: 0.5, duration: 2 }, radius: 4 }] };
  for (const burning of [false, true]) {
    const world = crowd([[10, 12]], [spread]);
    if (burning) world.statuses.apply("one", { kind: "burn", duration: 5, damage: 1 });
    kill(world);
    assert.equal(world.statuses.get("extra-0", "burn")?.damage, burning ? 9 : undefined);
  }
});

test("a dodge can leave burning ground that hurts whoever stands in it, but not the hero", () => {
  const world = crowd([[8, 9]], [{ triggers: [{ on: "dodge", do: "area", kind: "burning-ground", radius: 1.5, share: 0.2, interval: 0.5, duration: 1 }] }]);
  world.update(STEP, { dodge: true, move: { x: 1, z: 0 } });
  play(world, 90);
  assert.ok(Math.abs(damageTo(world, "extra-0") - 7.2) < 1e-9);
  assert.equal(damageTo(world, "one"), 0);
  assert.equal(world.hero.hp, 80);
});

test("evade effects answer the attacker once for each dodge, even in an area that ticks", () => {
  const world = crowd([], [{ triggers: [{ on: "evade", do: "status", status: { kind: "slow", duration: 3 } }, { on: "evade", do: "gold", amount: 2, perZone: 2 }] }]);
  world.hero.gold = 0;
  world.area({ team: "enemy", attackerId: "one", kind: "vent", x: 8, z: 8, shape: { type: "circle", radius: 9 }, duration: 3, interval: STEP, damage: 0.01 });
  const evades = record(world, "dodge:evade", "evaded");
  world.update(STEP, { dodge: true });
  play(world, 20);
  assert.ok(evades.filter(({ event }) => event === "dodge:evade").length > 5);
  assert.equal(evades.filter(({ event }) => event === "evaded").length, 1);
  assert.equal(world.hero.gold, 2);
  assert.ok(world.statuses.get("one", "slow"));
  for (let i = 0; i < 3; i++) { play(world, 60); world.update(STEP, { dodge: true }); }
  assert.equal(world.hero.gold, 4, "its limit for the zone holds");
});

test("every Nth hit counts only its own hits, and radius effects spare the enemy already struck", () => {
  const world = crowd([[9, 12]], [{ triggers: [{ on: "hit", every: 3, do: "status", status: { kind: "root", duration: 5 }, radius: 3 }] }]);
  const hit = () => world.hit({ attackerId: "hero", targetId: "one", amount: 1 });
  hit(); hit();
  assert.equal(world.statuses.get("extra-0", "root"), undefined);
  hit();
  assert.ok(world.statuses.get("extra-0", "root"));
  assert.equal(world.statuses.get("one", "root"), undefined);
});

test("a kill can ready the dodge, and an evade can shorten cooldowns", () => {
  const world = crowd([[9, 12]], [{ triggers: [{ on: "kill", do: "refresh" }, { on: "evade", do: "cooldowns", seconds: 2 }] }]);
  world.skills.cooldowns.skill1 = 3;
  world.skills.cooldowns.skill2 = 1;
  world.update(STEP, { dodge: true });
  world.hit({ targetId: "hero", attackerId: "one", amount: 1 });
  assert.deepEqual(Object.keys(world.skills.cooldowns), ["skill1"]);
  assert.ok(world.dodge.cooldown > 0);
  kill(world);
  assert.equal(world.dodge.cooldown, 0);
});

test("effects reach neither through walls nor a guardian whose arena is still open", () => {
  const world = crowd([[12, 8]], [{ triggers: [{ on: "dodge", do: "status", status: { kind: "root", duration: 1 }, radius: 40 }] }]);
  for (let y = 0; y < 16; y++) world.floor.layers[0].data[y * 16 + 5] = 0;
  world.update(STEP, { dodge: true });
  assert.ok(world.statuses.get("one", "root"));
  assert.equal(world.statuses.get("extra-0", "root"), undefined);
  assert.equal(world.statuses.get("gatekeeper", "root"), undefined);
});

import test from "node:test";
import assert from "node:assert/strict";
import { MAX_BONUS, SHAKEN } from "./bonuses.mjs";
import { play, record, room } from "./fixtures.mjs";

const near = (actual, expected, text) => assert.ok(Math.abs(actual - expected) < 1e-9, `${text ?? ""} expected ${expected}, got ${actual}`);
const owning = (...entries) => {
  const world = room();
  world.build.entries.push(...entries.map((entry, i) => ({ id: `own-${i}`, ...entry })));
  return world;
};
const strike = (world, amount = 10, targetId = "one") => {
  const { hp } = world.actors.get(targetId);
  world.hit({ attackerId: "hero", targetId, amount });
  return hp - world.actors.get(targetId).hp;
};
const hurt = (world, amount, extra) => {
  const { hp } = world.hero;
  world.hit({ attackerId: "one", targetId: "hero", attack: "rake", amount, ...extra });
  return hp - world.hero.hp;
};

test("each condition strengthens only the blows it names", () => {
  const cases = {
    burning: (w) => w.statuses.apply("one", { kind: "burn", duration: 1, damage: 1 }),
    held: (w) => w.statuses.apply("one", { kind: "slow", duration: 1 }),
    staggered: (w) => w.statuses.apply("one", { kind: "stagger", duration: 1, power: 100 }),
    hunted: (w) => w.statuses.apply("one", { kind: "root", duration: 1 }),
    wounded: (w) => strike(w, 70),
    far: (w) => { w.enemies[0].z = 13; },
    low: (w) => { hurt(w, 30); w.bonuses.struckAt = -Infinity; },
    unhurt: (w) => { play(w, 1); w.time = 20; },
    gold: (w) => { w.hero.gold = 25; },
    crowd: (w) => { w.enemies[0].z = 10; w.enemies.push({ ...w.enemies[0], id: "two" }); },
  };
  const options = { below: 0.5, from: 4.5, per: 10, radius: 3, seconds: 8 };
  for (const [when, prepare] of Object.entries(cases)) {
    const world = owning({ bonuses: [{ when, damage: 0.2, ...options }] });
    if (when === "unhurt") hurt(world, 1);
    near(strike(world), 10, `${when} before`);
    prepare(world);
    near(strike(world), when === "gold" ? 14 : 12, `${when} after`);
  }
  const first = owning({ bonuses: [{ when: "fresh", damage: 0.5 }, { when: "unstruck", damage: 0.2 }] });
  near(strike(first), 17);
  hurt(first, 1);
  near(strike(first), 10);
});

test("bonuses add up instead of multiplying, respect their own limit and stop at the shared one", () => {
  const world = owning({ bonuses: [{ when: "gold", per: 1, damage: 0.1, most: 0.3 }] }, { bonuses: [{ when: "fresh", damage: 0.4 }] });
  world.hero.gold = 90;
  near(strike(world), 17);
  const greedy = owning(...Array.from({ length: 9 }, () => ({ bonuses: [{ when: "fresh", damage: 1 }] })));
  near(strike(greedy), 10 * (1 + MAX_BONUS));
});

test("a prepared hit covers everything one blow lands on, once, and never a tick or an effect", () => {
  const world = room();
  const second = { ...world.enemies[0], id: "two" };
  world.enemies.push(second);
  world.actors.set("two", second);
  world.runtime.health.register({ id: "two", maxHealth: 100, health: 100 });
  const events = record(world, "prepared", "prepared:used");
  world.bonuses.prepare(0.5, 2, "dagger");
  world.bonuses.prepare(0.2, 2, "weaker");
  world.hit({ attackerId: "hero", targetId: "one", amount: 10, overTime: true });
  world.hit({ attackerId: "hero", targetId: "one", amount: 10, depth: 1 });
  assert.equal(world.enemies[0].hp, 80);
  near(strike(world), 15);
  near(strike(world, 10, "two"), 15);
  play(world, 20);
  near(strike(world), 10);
  world.bonuses.prepare(0.5, 0.1, "late");
  play(world, 20);
  near(strike(world), 10);
  assert.deepEqual(events.map(({ event }) => event), ["prepared", "prepared", "prepared:used", "prepared"]);
  assert.equal(events[1].damage, 0.5, "a weaker one never replaces a stronger one");
});

test("a ward takes the blow first, does not add up, and runs out by itself", () => {
  const world = room();
  const events = record(world, "ward:raised", "ward:struck", "impact");
  world.bonuses.raiseWard(12, 1);
  world.bonuses.raiseWard(8, 1);
  assert.equal(hurt(world, 10), 0);
  assert.equal(hurt(world, 10), 8);
  assert.deepEqual(events.map(({ event }) => event), ["ward:raised", "ward:raised", "ward:struck", "ward:struck", "impact"]);
  assert.deepEqual(events.filter(({ event }) => event === "ward:struck").map(({ amount, broken }) => [amount, broken]), [[10, false], [2, true]]);
  world.bonuses.raiseWard(50, 0.1);
  play(world, 30);
  assert.equal(hurt(world, 5), 5);
});

test("a shell rises only on an evade, breaks instead of the hero and needs its price", () => {
  const world = owning({ triggers: [{ on: "evade", do: "shell", gold: 15 }] });
  world.hero.gold = 32;
  const events = record(world, "shell:broken", "shell:raised");
  const evade = () => world.bus.emit("vault:dodge:evade", { attackerId: "one", attack: "rake" });
  assert.equal(hurt(world, 20), 20, "nothing to begin with");
  evade();
  assert.equal(hurt(world, 3, { overTime: true }), 3, "a tick is not worth breaking for");
  assert.equal(hurt(world, 20), 0);
  assert.equal(hurt(world, 20), 20);
  play(world, 60);
  evade();
  assert.equal(hurt(world, 20), 0);
  assert.equal(world.hero.gold, 2);
  play(world, 60);
  evade();
  assert.equal(hurt(world, 5), 5, "too poor");
  assert.deepEqual(events.map(({ event }) => event), ["shell:raised", "shell:broken", "shell:raised", "shell:broken", "shell:raised"]);
});

test("a last stand costs its price, leaves its health, and stays used after a reload", () => {
  const world = owning({ lastStand: { gold: 30, health: 0.1, perZone: 1 } });
  world.hero.gold = 45;
  const events = record(world, "last-stand");
  hurt(world, 500);
  assert.equal(world.hero.hp, 12);
  assert.equal(world.hero.gold, 15);
  world.hero.gold = 45;
  assert.deepEqual(JSON.parse(JSON.stringify(world.zone.spent)), { "own-0": 1 });
  hurt(world, 500);
  assert.equal(world.hero.hp, 0);
  assert.equal(events.length, 1);
  const poor = owning({ lastStand: { gold: 30, health: 0.1, perZone: 1 } });
  hurt(poor, 500);
  assert.equal(poor.hero.hp, 0);
});

test("a last stand that asks for a recent evade ignores a hero who never dodged", () => {
  const cautious = () => owning({ lastStand: { health: 0.1, perZone: 1, within: 5 } });
  const idle = cautious();
  hurt(idle, 500);
  assert.equal(idle.hero.hp, 0);
  for (const [frames, health] of [[60, 12], [6 * 60, 0]]) {
    const world = cautious();
    world.enemies[0].timer = 1000;
    world.bus.emit("vault:dodge:evade", { attackerId: "one", attack: "rake" });
    play(world, frames);
    hurt(world, 500);
    assert.equal(world.hero.hp, health);
  }
});

test("a blow that strikes the hero silences every bonus for a moment, one that a ward stops does not", () => {
  const world = owning({ bonuses: [{ when: "fresh", damage: 0 }, { when: "far", from: 0, damage: 0.5 }] });
  near(strike(world), 15);
  world.bonuses.raiseWard(10, 5);
  hurt(world, 10);
  near(strike(world), 15);
  hurt(world, 10);
  world.bonuses.prepare(0.5, 5, "dagger");
  near(strike(world), 10);
  world.time += SHAKEN;
  near(strike(world), 20, "the prepared hit was kept");
});

test("a price in damage taken is real", () => {
  const world = owning({ taken: 0.5 });
  assert.equal(hurt(world, 10), 15);
});

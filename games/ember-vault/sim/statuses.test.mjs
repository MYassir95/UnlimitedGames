import test from "node:test";
import assert from "node:assert/strict";
import { STEP } from "./world.mjs";
import { play, record, room } from "./fixtures.mjs";

test("slow scales movement and root suppresses it for either side, with a timed end", () => {
  const world = room();
  const events = record(world, "status:applied", "status:ended");
  const intent = { move: { x: 0, z: 1 } };
  for (const id of ["hero", "one"]) world.statuses.apply(id, { kind: "root", duration: 0.1 });
  play(world, 6, { ...intent, dodge: true });
  assert.equal(world.hero.z, 8);
  assert.equal(world.enemies[0].z, 12);
  assert.deepEqual(events.map((e) => e.event), ["status:applied", "status:applied", "status:ended", "status:ended"]);
  for (const id of ["hero", "one"]) world.statuses.apply(id, { kind: "slow", duration: 1, factor: 0.25 });
  const normal = room();
  play(world, 6, intent);
  play(normal, 6, intent);
  assert.ok(Math.abs((world.hero.z - 8) * 4 - (normal.hero.z - 8)) < 1e-10);
  assert.ok(Math.abs((world.enemies[0].z - 12) * 4 - (normal.enemies[0].z - 12)) < 1e-10);
});

test("mark amplifies burn on either side, refreshing replaces and expiry stops damage", () => {
  for (const id of ["hero", "one"]) {
    const world = room(), target = world.actors.get(id), initial = target.hp;
    const events = record(world, "impact", "status:ended");
    world.statuses.apply(id, { kind: "mark", duration: 1, factor: 2 });
    for (const damage of [10, 3]) world.statuses.apply(id, { kind: "burn", duration: 0.25, interval: 0.1, damage });
    play(world, 30);
    assert.equal(target.hp, initial - 12);
    assert.deepEqual(events.map((e) => e.event), ["impact", "impact", "status:ended"]);
    assert.equal(events[2].kind, "burn");
    assert.equal(world.statuses.get(id, "burn"), undefined);
  }
});

test("stagger interrupts a wind-up and an unlanded basic attack and holds both actors until expiry", () => {
  const world = room();
  world.enemies[0].z = 9;
  const events = record(world, "stagger", "impact");
  world.update(STEP, { attack: true });
  assert.ok(world.enemyAttacks.get("one").windup > 0);
  for (const id of ["hero", "one"]) world.statuses.apply(id, { kind: "stagger", duration: 0.6 });
  play(world, 36, { attack: true, dodge: true });
  assert.equal(world.enemyAttacks.has("one"), false);
  assert.equal(world.playerAttack.pending, 0);
  assert.deepEqual(events.map((e) => e.event), ["stagger", "stagger"]);
  world.update(STEP, { attack: true });
  assert.ok(world.enemyAttacks.get("one").windup > 0);
  assert.ok(world.playerAttack.pending > 0);
});

test("a guardian keeps winding up until the full stagger threshold is met", () => {
  const world = room();
  const { boss } = world.zone;
  Object.assign(world.hero, { x: 26, z: 25 });
  world.update(STEP);
  assert.ok(world.enemyAttacks.get(boss.id).windup > 0);
  const effect = { kind: "stagger", duration: 1, power: 50 };
  assert.equal(world.statuses.apply(boss.id, effect), false);
  assert.ok(world.enemyAttacks.get(boss.id).windup > 0);
  assert.equal(world.statuses.apply(boss.id, effect), true);
  assert.equal(world.enemyAttacks.has(boss.id), false);
});

test("each stagger makes a guardian harder to stagger, and never a common enemy", () => {
  const world = room(), { boss } = world.zone;
  const blowsFor = (id, power) => {
    for (let count = 1; count <= 10; count++) {
      if (!world.statuses.apply(id, { kind: "stagger", duration: 1, power })) continue;
      assert.equal(world.statuses.apply(id, { kind: "stagger", duration: 1, power: 1000 }), false);
      world.statuses.update(1, world.statuses.current());
      return count;
    }
    assert.fail("stagger did not build up");
  };
  assert.deepEqual([1, 2, 3].map(() => blowsFor(boss.id, 25)), [4, 5, 7]);
  assert.deepEqual([1, 2, 3].map(() => blowsFor("one", 10)), [3, 3, 3]);
});

test("a fixture status can use apply, tick and end hooks without changing the step", () => {
  const events = [];
  const world = room({ statuses: { fixture: { interval: STEP,
    apply: () => events.push("start"), tick: () => events.push("tick"), end: () => events.push("end") } } });
  world.statuses.apply("one", { kind: "fixture", duration: STEP * 2 });
  play(world, 3);
  assert.deepEqual(events, ["start", "tick", "tick", "end"]);
});

test("ticks hurt without stopping the action, counting as hits or renewing the burn that dealt them", () => {
  const world = room();
  world.build.entries.push({ id: "brand", triggers: [{ on: "hit", do: "status", status: { kind: "burn", duration: 2, damage: 3 } }] });
  world.hit({ attackerId: "hero", targetId: "one", amount: 1 });
  play(world, 30);
  assert.equal(world.hitStop.active, false);
  const impacts = record(world, "impact");
  play(world, 300);
  const burns = impacts.filter(({ targetId }) => targetId === "one");
  assert.deepEqual(burns.map(({ amount, overTime }) => [amount, overTime]), [[3, true], [3, true]]);
  assert.equal(world.statuses.get("one", "burn"), undefined);
});

test("one dodge earns Focus once, and does not escape a burn already caught", () => {
  const world = room();
  const { hp } = world.hero;
  world.statuses.apply("hero", { kind: "burn", duration: 1, interval: 0.05, damage: 1 });
  world.update(STEP, { dodge: true });
  play(world, 6);
  assert.ok(world.hero.hp < hp);
  assert.equal(world.hero.focus, 0);
  const evades = record(world, "dodge:evade");
  for (const attack of ["rake", "lunge"]) world.hit({ attackerId: "one", targetId: "hero", attack, amount: 5 });
  assert.equal(evades.length, 2);
  assert.equal(world.hero.focus, 20);
});

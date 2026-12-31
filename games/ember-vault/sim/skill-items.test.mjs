import test from "node:test";
import assert from "node:assert/strict";
import { play, record, room } from "./fixtures.mjs";
import { buildFor } from "./build.mjs";
import { loadFight, saveFight } from "./fight.mjs";
import { STEP } from "./world.mjs";

const ahead = { x: 8, z: 12 };

/** A hero with these items among enemies that hold still at the given points. */
function equipped(classId, items, points, options) {
  const world = room({ classId, behaviours: { chase() {} }, build: buildFor({ classId, player: { items, nodes: [] } }, { isUnlocked: () => false }), ...options });
  const [first] = world.enemies;
  points.forEach(([x, z], i) => {
    const enemy = i ? { ...first, id: `foe-${i}` } : first;
    Object.assign(enemy, { x, z, hp: 100, timer: 99 });
    if (!i) return;
    world.enemies.push(enemy);
    world.actors.set(enemy.id, enemy);
    world.runtime.health.register({ id: enemy.id, maxHealth: 100, health: 100 });
  });
  world.addFocus(100);
  return world;
}
const wallBehind = (world, row = 6) => { for (let x = 0; x < world.floor.width; x++) world.floor.layers[0].data[row * world.floor.width + x] = 2; };
function cast(world, cursor = ahead) {
  world.update(STEP, { skill: "skill1", cursor });
  play(world, Math.ceil(world.skills.casting.duration / STEP));
}
/** Lets the orb drift clear and lights it with a bolt. */
function light(world) {
  cast(world, { x: 8, z: 11.5 });
  play(world, 40);
  world.update(STEP, { attackPressed: true, cursor: ahead });
  play(world, 40, { cursor: ahead });
}

test("a Drowned Lodestone makes the orb gather enemies, and lighting it slows them", () => {
  for (const items of [[], ["lodestone"]]) {
    const world = equipped("arcanist", items, [[9.8, 11.5]]), [foe] = world.enemies;
    light(world);
    assert.equal(foe.x < 9.5, items.length > 0);
    assert.equal(Boolean(world.statuses.get(foe.id, "slow")), items.length > 0);
  }
});

test("Kiln Glass burns the ground under a lit orb, not where the hero stands, and never for an orb left alone", () => {
  const world = equipped("arcanist", ["kiln"], [[8, 12.5]]);
  light(world);
  const [ground] = world.areas.filter(({ kind }) => kind === "burning-ground");
  assert.ok(ground.z > world.hero.z + 2);
  const alone = equipped("arcanist", ["kiln"], [[14, 20]]), made = record(alone, "area:created");
  cast(alone);
  play(alone, 240);
  assert.ok(!made.some(({ kind }) => kind === "burning-ground"));
});

test("a Tuning Fork pays for lighting an orb with Focus and the dodge ready at once", () => {
  const [plain, fork] = [[], ["fork"]].map((items) => {
    const world = equipped("arcanist", items, [[8, 12.5]]);
    world.dodge.cooldown = 9;
    light(world);
    return world;
  });
  assert.ok(fork.hero.focus >= plain.hero.focus + 9);
  assert.ok(plain.dodge.cooldown > 0);
  assert.equal(fork.dodge.cooldown, 0);
});

test("a Long Bodkin drives a whole row back, further with an Iron Piton", () => {
  const moved = (items) => {
    const row = [[8, 10], [8, 11.5], [8, 13]], world = equipped("ranger", items, row);
    cast(world);
    play(world, 60);
    return row.map(([, z], i) => world.actors.get(i ? `foe-${i}` : "one").z - z);
  };
  assert.equal(moved([]).filter((far) => far > 1).length, 1);
  assert.equal(moved(["bodkin"]).filter((far) => far > 1).length, 3);
  assert.ok(moved(["bodkin", "piton"])[2] > moved(["bodkin"])[2] + 1);
});

test("pinning an enemy sets off the Iron Piton around it and the Huntsman's Tether on it", () => {
  const world = equipped("ranger", ["piton", "tether"], [[8, 9], [9.8, 10.5]]);
  wallBehind(world);
  cast(world);
  play(world, 40);
  assert.ok(world.actors.get("foe-1").hp < 100, "the one beside it is caught");
  assert.ok(world.statuses.get("one", "mark"));
  assert.ok(!world.statuses.get("foe-1", "mark"));
  const open = equipped("ranger", ["piton", "tether"], [[8, 9], [9.8, 10.5]]);
  cast(open);
  play(open, 40);
  assert.deepEqual([open.actors.get("foe-1").hp, open.statuses.get("one", "mark") ?? null], [100, null]);
});

test("a Long Bodkin that pins a whole row gives Focus back once", () => {
  const world = equipped("ranger", ["bodkin"], [[8, 8.2], [8, 8.9], [8, 9.6]]), pins = record(world, "pinned"), back = record(world, "focus:returned");
  wallBehind(world);
  cast(world);
  play(world, 40);
  assert.ok(pins.length > 1);
  assert.equal(back.length, 1);
});

test("a guardian that runs into a wall by itself does not count as pinned by the hero", () => {
  const world = equipped("ranger", ["tether"], [[8, 9]]);
  world.bus.emit("vault:pinned", { id: "one", x: 8, z: 9, dx: 0, dz: 1, crash: true });
  play(world, 1);
  assert.equal(world.statuses.get("one", "mark") ?? null, null);
});

test("a Siege Boss carries the Shield Bash further and ends it in a shockwave", () => {
  const end = (items) => {
    const world = equipped("warden", items, [[10, 13.8]]);
    cast(world);
    play(world, 60);
    return world;
  };
  const plain = end([]), ram = end(["ram"]);
  assert.ok(Math.abs(ram.hero.z - plain.hero.z - 2.2) < 0.2);
  assert.equal(plain.enemies[0].hp, 100);
  assert.ok(ram.enemies[0].hp < 100);
  assert.ok(end(["pennon"]).statuses.get("hero", "haste"));
});

test("the changed skills survive being saved in the middle of their flight", () => {
  for (const [classId, items] of [["arcanist", ["lodestone", "kiln"]], ["ranger", ["bodkin", "piton"]], ["warden", ["ram"]]]) {
    const points = [[8, 11], [9, 12.5]], world = equipped(classId, items, points), other = equipped(classId, items, points);
    cast(world);
    play(world, 2);
    for (const [i, { x, z, hp }] of world.enemies.entries()) Object.assign(other.enemies[i], { x, z, hp });
    Object.assign(other.hero, { x: world.hero.x, z: world.hero.z });
    loadFight(other, JSON.parse(JSON.stringify(saveFight(world))));
    assert.deepEqual(other.areas.map(({ pull }) => pull), world.areas.filter(({ contacts }) => !contacts).map(({ pull }) => pull), classId);
    assert.deepEqual(other.projectiles.map(({ pierce }) => pierce), world.projectiles.map(({ pierce }) => pierce), classId);
  }
});

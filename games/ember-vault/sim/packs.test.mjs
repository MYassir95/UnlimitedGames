import test from "node:test";
import assert from "node:assert/strict";
import { createSaveStore } from "../../../template/src/core/save-store.js";
import { createSession } from "../session.mjs";
import { AFFIXES, createEnemy } from "./enemies.mjs";
import { play, record, room } from "./fixtures.mjs";
import { packModels, WAVES } from "./packs.mjs";

function start(seed, floor, store) {
  const session = createSession({ store });
  session.start({ classId: "warden", seed, floor });
  return session;
}

test("formations are seeded, teach one threat at a time and preserve every rank and reward", () => {
  const all = new Set();
  for (const floor of [1, 2, 3]) {
    const seen = new Set(), rosters = new Set(), allowed = packModels(floor);
    for (let i = 0; i < 12; i++) {
      const session = start(`ranks-${i}`, floor), { world } = session;
      const enemies = world.zone.enemies.filter((enemy) => !enemy.event);
      assert.deepEqual(start(`ranks-${i}`, floor).world.zone.enemies, world.zone.enemies);
      assert.equal(enemies.length, [15, 20, 35][floor - 1]);
      assert.equal(enemies.reduce((sum, enemy) => sum + enemy.xp, 0), enemies.length * 12 + 8);
      assert.equal(enemies.filter((e) => e.elite).length, 1);
      rosters.add(enemies.map((e) => e.kind).join(","));
      for (const { id, role, elite, cells } of world.floor.encounters) {
        const rank = cells.map((_, n) => world.actors.get(`${id}-${n}`)), kinds = rank.map((e) => e.kind);
        assert.equal(rank[0].elite, elite);
        for (const kind of kinds) seen.add(kind);
        if (elite) {
          all.add(rank[0].affix);
          assert.ok(rank[0].name.toLowerCase().includes(rank[0].affix));
        }
        if (floor === 1 && id === "pack-0") assert.deepEqual(kinds, ["husk", "husk", "husk"]);
        if (floor === 1 && role === "path" && id !== "pack-0") assert.deepEqual(kinds.slice(0, 2), ["husk", "archer"]);
        if (floor === 2 && role === "guard" && !elite) assert.ok(kinds[0] === "bulwark" && !kinds.includes("acolyte"));
        if (floor === 2 && role === "path") assert.deepEqual(kinds.slice(0, 2), ["bulwark", "acolyte"]);
        if (floor === 3 && role === "guard" && !elite) assert.ok(kinds.includes("stalker") && !kinds.includes("bearer"));
        if (floor === 3 && role === "path") assert.ok(kinds.includes("bearer"));
      }
    }
    assert.ok(rosters.size > 1);
    assert.deepEqual(seen, allowed);
    for (const wave of WAVES[floor]) assert.equal(new Set(wave.map((ranks) => ranks.length)).size, 1);
    assert.deepEqual(WAVES[floor].map(([ranks]) => ranks.length), [[3, 4], [3, 4, 4], [4, 4, 5]][floor - 1]);
  }
  assert.deepEqual(all, new Set(AFFIXES));
});

test("saved affixes survive and old elites gain one name exactly once", () => {
  const store = createSaveStore({ storage: null }), session = start("affixes", 3, store);
  const elite = () => session.world.zone.enemies.find((e) => e.elite && !e.event);
  const { name, affix } = elite();
  const saved = store.load("roguelike:run");
  for (const enemy of saved.data.zone.enemies) if (enemy.elite) delete enemy.affix;
  store.save("roguelike:run", saved);
  for (let i = 0; i < 2; i++) {
    session.restore();
    assert.deepEqual([elite().name, elite().affix], [name, affix]);
  }
});

function duel(affix) {
  const world = room(), [enemy] = world.enemies;
  Object.assign(enemy, { elite: true, kind: "elite", affix, z: 9.5 });
  return { world, enemy };
}

test("a swift elite sidesteps before attacking and a root pins it down", () => {
  const { world, enemy } = duel("swift");
  play(world, 12);
  assert.ok(Math.abs(enemy.x - 8) > 1 && !world.enemyAttacks.get(enemy.id).attack);
  const { x, z } = enemy;
  world.statuses.apply(enemy.id, { kind: "root", duration: 1 });
  play(world, 30);
  assert.deepEqual([enemy.x, enemy.z], [x, z]);
});

test("a ward only catches the first blow of a wind-up, and breaks again on the next", () => {
  const { world, enemy } = duel("warded");
  const strike = () => world.hit({ targetId: enemy.id, attackerId: "hero", amount: 5 });
  play(world, 1);
  assert.equal(strike(), false);
  assert.equal(strike(), true);
  play(world, 120);
  assert.equal(strike(), false);
  assert.equal(enemy.hp, 95);
});

test("a gravebound leader raises whoever falls beside it once, and nobody once it is dead or far away", () => {
  for (const [far, dead, back] of [[2, false, true], [9, false, false], [2, true, false]]) {
    const { world, enemy } = duel("gravebound"), slay = (id) => world.hit({ targetId: id, attackerId: "hero", amount: 1000 });
    const fallen = createEnemy({ id: "fallen", kind: "husk", point: { x: enemy.x, z: enemy.z + far }, level: 1 });
    world.join({ ...fallen, event: "chest", wave: 1 });
    if (dead) slay(enemy.id);
    slay("fallen");
    const again = world.actors.get("fallen-again");
    assert.equal(Boolean(again), back);
    if (!back) continue;
    assert.ok(again.rise > 1 && again.hp < fallen.hp / 2 && !again.xp && again.event === "chest" && again.wave === 1);
    slay("fallen-again");
    assert.ok(!world.actors.get("fallen-again-again"));
  }
});

test("archers and acolytes step behind a shield, where an arrow at them meets it first", () => {
  for (const kind of ["archer", "acolyte"]) for (const shield of [true, false]) {
    const world = room(), { hero } = world;
    world.enemies[0].hp = 0;
    Object.assign(hero, { x: 8, z: 6 });
    world.join({ ...createEnemy({ id: "back", kind, point: { x: 11, z: 13 }, level: 2 }), timer: 99 });
    if (shield) world.join({ ...createEnemy({ id: "wall", kind: "bulwark", point: { x: 8, z: 10 }, level: 2 }), speed: 0, timer: 99 });
    play(world, 300);
    const { x, z } = world.actors.get("back"), off = Math.abs(x - 8);
    if (shield) assert.ok(off < 0.6 && z > 11, `${kind} at ${x}, ${z}`);
    else assert.ok(off > 0.6 || z < 11);
  }
});

test("burning lights the ground after a miss and leaves another full dodge", () => {
  const { world, enemy } = duel("burning"), strikes = record(world, "attack:strike");
  play(world, 30);
  world.hero.z = 12;
  play(world, 14);
  const fuse = world.enemyAttacks.get(`loose:${enemy.id}`);
  assert.ok(fuse.windup > 1 && fuse.area.z === 12 && world.hero.hp === 80);
  play(world, 75, { move: { x: 1, z: 0 } });
  assert.equal(world.hero.hp, 80);
  assert.deepEqual(strikes.map((e) => e.attack), ["sweep", "afterburn"]);
});

test("a leech only recovers health actually taken, never from a ward or roll", () => {
  for (const answer of ["ward", "dodge", "none"]) {
    const { world, enemy } = duel("leeching"), heals = record(world, "enemy:heal");
    world.hit({ targetId: enemy.id, amount: 30, attackerId: "hero" });
    if (answer === "ward") world.bonuses.raiseWard(30, 2);
    play(world, 36);
    play(world, 10, { dodge: answer === "dodge" });
    assert.equal(enemy.hp, 70 + 80 - world.hero.hp);
    assert.equal(enemy.hp > 70, answer === "none");
    assert.deepEqual(heals.map(({ amount }) => 70 + amount), answer === "none" ? [enemy.hp] : []);
  }
});

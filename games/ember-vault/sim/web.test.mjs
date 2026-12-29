import test from "node:test";
import assert from "node:assert/strict";
import { createSaveStore } from "../../../template/src/core/save-store.js";
import { CLASSES, META_TREE } from "../data.mjs";
import { dropWeight } from "../rules.mjs";
import { createSession } from "../session.mjs";
import { pathTo } from "../ui/tree-model.mjs";
import { ROW } from "./bonuses.mjs";
import { enemyPower } from "./enemies.mjs";
import { play, record, room } from "./fixtures.mjs";
import { webEntry } from "./web.mjs";
import { STEP } from "./world.mjs";

const near = (actual, expected, text) => assert.ok(Math.abs(actual - expected) < 1e-9, `${text ?? ""} expected ${expected}, got ${actual}`);
/** The room of the other tests, with a web made of nothing but these effects. */
const woven = (effects) => {
  const world = room();
  world.setBuild({ ...world.build, entries: [...world.build.entries, webEntry([{ effects }])] });
  return world;
};
const strike = (world, extra = {}) => {
  const [foe] = world.enemies, before = foe.hp;
  world.hit({ attackerId: "hero", targetId: foe.id, amount: 10, ...extra });
  return before - foe.hp;
};
const hurt = (world, amount) => world.hit({ attackerId: "one", targetId: "hero", attack: "rake", amount });
/** Leaves the hero with this much health, and nothing else to show for it. */
const wound = (world, hp) => { hurt(world, world.hero.hp - hp); world.bonuses.struckAt = -Infinity; };
const evade = (world) => {
  play(world, 60, {});
  world.update(STEP, { dodge: true });
  hurt(world, 5);
  assert.equal(world.bonuses.evadedAt, world.time, "dodged through it");
};
const attacking = (world, state) => world.enemyAttacks.set("one", { attack: { id: "rake" }, windup: 0, recovery: 9, area: { dx: 0, dz: -1 }, ...state });

test("each bonus of the web counts only in its moment", () => {
  const with_ = (effects, prepare = () => {}) => { const world = woven(effects); prepare(world); return strike(world); };
  const winding = (w) => attacking(w, { windup: 0.3 }), spent = (w) => attacking(w), turned = (w) => attacking(w, { area: { dx: 0, dz: 1 } });
  near(with_({ punish: 0.4, offTempo: -0.25 }, spent), 14, "after its blow");
  near(with_({ punish: 0.4, offTempo: -0.25 }, winding), 7.5, "before its blow");
  near(with_({ punish: 0.4 }), 10, "at rest");
  near(with_({ punish: 0.4 }, (w) => w.statuses.apply("one", { kind: "stagger", duration: 1, power: 100 })), 10, "a stagger is no opening");
  near(with_({ flank: 0.4, front: -0.2 }, turned), 14, "from behind");
  near(with_({ flank: 0.4, front: -0.2 }, spent), 8, "from the front");
  near(with_({ flank: 0.4 }), 10, "nobody at rest has a back");
  near(with_({ moving: 0.2, still: -0.25 }), 7.5, "standing");
  near(with_({ moving: 0.2, still: -0.25 }, (w) => { w.pace = w.stats.speed; }), 12, "running");
  near(with_({ opener: 0.5 }), 15);
  near(with_({ opener: 0.5 }, (w) => strike(w)), 10);
  near(with_({ execute: 0.5 }, (w) => strike(w, { amount: 71 })), 15);
  near(with_({ bigGame: 0.1, smallGame: -0.2 }), 8);
  near(with_({ bigGame: 0.1, smallGame: -0.2 }, (w) => { w.enemies[0].elite = true; }), 11);
  near(with_({ goldDamage: 0.01 }, (w) => { w.hero.gold = 900; }), 15, "gold stops counting at some point");
});

test("the first hit after a dodge is stronger and may heal, once and only soon enough", () => {
  const world = woven({ riposte: 0.5, riposteHeal: 2 });
  wound(world, 50);
  evade(world);
  near(strike(world), 15);
  assert.equal(world.hero.hp, 52);
  world.time += 0.1;
  near(strike(world), 10);
  play(world, 90, {});
  evade(world);
  play(world, 125, {});
  world.bonuses.struckAt = -Infinity;
  const { hp } = world.hero;
  near(strike(world), 10, "too late");
  assert.equal(world.hero.hp, hp);
});

test("a row of hits grows, stops at its length, and ends with a wound or with waiting", () => {
  const world = woven({ momentum: 0.05, momentumStacks: 1 }), hits = (count) => Array.from({ length: count }, () => { world.time += 0.1; return strike(world, { amount: 2 }); });
  hits(8).forEach((dealt, i) => near(dealt, 2 + Math.min(i, 6) * 0.1, `hit ${i + 1}`));
  world.time += ROW + 0.1;
  near(strike(world), 10, "too slow");
  hits(3);
  hurt(world, 5);
  world.bonuses.struckAt = -Infinity;
  near(strike(world), 10, "after a wound");
  const twice = woven({ momentum: 0.05 });
  strike(twice);
  near(strike(twice), 10, "one swing through a crowd is one hit");
});

test("a drawback counts even while a wound silences the rest, and never takes everything", () => {
  const world = woven({ punish: 0.5, offTempo: -0.25 });
  hurt(world, 5);
  near(strike(world), 7.5);
  attacking(world);
  near(strike(world), 10);
  near(strike(woven({ offTempo: -0.5, still: -0.5 })), 2.5);
});

test("a purse loses its share with each wound, and tells", () => {
  const world = woven({ goldLoss: 0.2 }), lost = record(world, "gold:lost");
  world.hero.gold = 41;
  hurt(world, 5);
  assert.equal(world.hero.gold, 32);
  assert.deepEqual([lost[0].amount, lost[0].gold], [9, 32]);
  world.hero.gold = 0;
  hurt(world, 5);
  assert.equal(lost.length, 1);
});

test("the last ember holds once in the whole run", () => {
  const world = woven({ lastEmber: 1 });
  hurt(world, 500);
  near(world.hero.hp, world.stats.health * 0.01);
  world.zone.spent = {};
  hurt(world, 500);
  assert.equal(world.hero.hp, 0);
  assert.deepEqual(world.data.spent, { web: 1 });
});

test("a build can close healing, or close it above a share, and never kills by it", () => {
  const healed = (rule, hp, amount = 30) => { const world = room(); world.setBuild({ ...world.build, stats: { ...world.stats, ...rule } }); wound(world, hp); world.heal(amount, "test"); return world.hero.hp; };
  const { health } = room().stats;
  assert.deepEqual([healed({}, 10), healed({}, 10, 999), healed({}, 0)], [40, health, 0]);
  assert.equal(healed({ noHeal: true }, 10), 10);
  assert.deepEqual([healed({ healCap: 0.25 }, 10), healed({ healCap: 0.25 }, 60)], [health * 0.25, 60]);
});

test("more health from a new build keeps the share the hero had, so nothing is healed by changing it", () => {
  const world = room(), { health } = world.stats, plain = world.build;
  world.hero.hp = health / 2;
  for (let i = 0; i < 3; i++) {
    world.setBuild({ ...plain, stats: { ...plain.stats, health: health + 40 } });
    near(world.hero.hp, (health + 40) / 2);
    world.setBuild(plain);
    near(world.hero.hp, health / 2);
  }
});

test("pushing against a wall is standing still", () => {
  const world = woven({ moving: 0.2, still: -0.25 });
  play(world, 30, { move: { x: 0, z: -1 } });
  near(strike(world), 12, "on the way");
  play(world, 600, { move: { x: 0, z: -1 } });
  const { z } = world.hero;
  play(world, 5, { move: { x: 0, z: -1 } });
  near(world.hero.z, z, "at the wall");
  near(strike(world), 7.5, "against the wall");
});

const RUN = { classId: "warden", seed: "woven" };
/** A run begun with everything on the way to these nodes. */
function begin(...targets) {
  const store = createSaveStore({ storage: null }), session = createSession({ store });
  const owned = targets.reduce((list, id) => [...list, ...pathTo(META_TREE, list, id).map((node) => node.id)], []);
  session.meta.restore({ unlocks: owned.map((id) => `meta:${id}`), currencies: {} });
  session.start(RUN);
  return session;
}
const ordinary = ({ world }) => world.zone.enemies.find(({ elite }) => !elite);

test("hardships reach the enemies they name, and only those", () => {
  const plain = begin(), harder = begin("thick-blood", "quick-hands"), { stats } = harder.world;
  const power = enemyPower(stats), before = ordinary(plain), after = harder.world.zone.enemies.find(({ id }) => id === before.id);
  assert.ok(power.health > 1 && power.damage > 1 && power.speed > 1);
  near(after.maxHp, before.maxHp * power.health);
  near(after.damage, before.damage * power.damage);
  near(after.speed, before.speed * power.speed);
  const guarded = begin("guardians-due"), { guardianPower } = guarded.world.stats;
  near(guarded.world.zone.boss.maxHp, plain.world.zone.boss.maxHp * (1 + guardianPower));
  near(ordinary(guarded).maxHp, before.maxHp);
  assert.ok(stats.rewardMultiplier > 1);
  const elites = ({ world }) => world.zone.enemies.filter(({ elite, champion }) => elite && !champion).length;
  assert.equal(elites(begin("crowded-halls")), elites(plain) + 1);
});

test("hardships give every elite they are paid for, on every floor", () => {
  const all = ["crowded-halls", "press-of-bodies", "crowned-foes", "guarded-hoard"];
  for (const wanted of [[], all.slice(0, 1), all.slice(0, 3), all]) {
    const owned = wanted.reduce((list, id) => [...list, ...pathTo(META_TREE, list, id).map((node) => node.id)], []);
    for (const floor of [1, 2, 3]) for (const seed of ["a", "b", "c", "d"]) {
      const session = createSession({ store: createSaveStore({ storage: null }) });
      session.meta.restore({ unlocks: owned.map((id) => `meta:${id}`), currencies: {} });
      session.start({ classId: "warden", seed, floor });
      const { stats, zone } = session.world, led = zone.enemies.filter(({ elite, event }) => elite && !event);
      assert.equal(led.length, 1 + stats.elites, `${stats.elites} more on floor ${floor}`);
      assert.ok(led.every(({ affix, name }) => affix && name), "and every one of them is somebody");
      if (floor === 1) assert.ok(!led.some(({ id }) => id.startsWith("pack-0-")), "never where a run begins");
    }
  }
});

test("the gifts of The Delve are there when a run begins", () => {
  const plain = begin().world, scout = begin("map-of-ashes").world, { floor } = scout;
  for (const { x, y } of [floor.treasure, floor.shop, floor.arena.center]) assert.ok(scout.zone.explored.includes(y * floor.width + x));
  assert.ok(scout.zone.explored.length > plain.zone.explored.length);
  const shop = ({ zone }) => zone.offers.find(({ kind }) => kind === "shop")?.choices.length;
  assert.equal(shop(begin("deep-stock").world), shop(plain) + 1);
  const pilgrim = begin("pilgrims-vow").world;
  assert.equal(shop(pilgrim), undefined);
  assert.equal(pilgrim.hero.items.length, 1);
  assert.ok(!pilgrim.zone.offers.some(({ choices }) => choices.some(({ id }) => id === pilgrim.hero.items[0])));
  assert.equal(dropWeight({ rarity: "rare" }, { luck: 0.5 }), dropWeight({ rarity: "rare" }) * 1.5);
  assert.equal(dropWeight({ rarity: "common" }, { luck: 0.5 }), dropWeight({ rarity: "common" }));
});

test("experience grows with the web, and every class can begin with any of it", () => {
  const learned = (session) => { const { world } = session, foe = ordinary(session); world.hit({ attackerId: "hero", targetId: foe.id, amount: 9999 }); return [world.hero.xp, foe.xp]; };
  const [gained, worth] = learned(begin("lore-3"));
  assert.ok(gained > worth && gained === Math.round(worth * (1 + begin("lore-3").world.stats.xpGain)));
  for (const { id: classId } of CLASSES) {
    const session = createSession({ store: createSaveStore({ storage: null }) });
    session.meta.restore({ unlocks: META_TREE.filter(({ kind }) => kind !== "keystone").map(({ id }) => `meta:${id}`), currencies: {} });
    session.start({ classId, seed: "all" });
    for (let i = 0; i < 120; i++) session.update(STEP, { attack: true, move: { x: 0, z: 1 }, block: i % 40 > 20 });
    assert.ok(Object.values(session.world.stats).every((value) => typeof value !== "number" || Number.isFinite(value)), classId);
  }
});

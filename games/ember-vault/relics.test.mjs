import test from "node:test";
import assert from "node:assert/strict";
import { createSaveStore } from "../../template/src/core/save-store.js";
import { ITEMS, META_TREE, RELICS } from "./data.mjs";
import { ECONOMY } from "./loot-data.mjs";
import { createSession } from "./session.mjs";
import { webEntry } from "./sim/web.mjs";
import { STEP } from "./sim/world.mjs";
import { pathTo } from "./ui/tree-model.mjs";
import { worldAt } from "./zone.mjs";

function setup({ unlocks = [], relic = "", stash = 0, classId = "warden", seed = "relics" } = {}) {
  const store = createSaveStore({ storage: null });
  const session = createSession({ store });
  session.meta.restore({ unlocks: [...unlocks, ...(relic ? [relic] : [])], currencies: { embers: 0, stash } });
  if (unlocks.includes("floor:3")) session.selectMode("expedition");
  if (relic) session.equipRelic(relic);
  const begin = () => session.start({ classId, seed });
  begin();
  return { session, store, begin };
}
/** The unlocks of a node of the permanent web and of everything on the way to it. */
const wayTo = (id) => pathTo(META_TREE, [], id).map((node) => `meta:${node.id}`);
const die = (session) => {
  session.world.hit({ attackerId: "one", targetId: "hero", attack: "test", amount: 9999 });
  for (let i = 0; i < 90 && session.active; i++) session.update(STEP);
};
/** Rolls, then lets a blow land inside the roll. */
const evade = ({ world, update }) => {
  for (let i = 0; i < 60; i++) update(STEP);
  update(STEP, { dodge: true });
  world.hit({ attackerId: world.zone.boss.id, targetId: "hero", attack: "test", amount: 5 });
};
const unlocked = (session, id) => session.meta.isUnlocked(id);

test("relics are listed with their state and hint, and only an unlocked one can be equipped", () => {
  const { session, store } = setup();
  const list = session.relics();
  assert.deepEqual(list.map(({ id }) => id), RELICS.map(({ id }) => id));
  assert.ok(list.length >= 6);
  for (const relic of list) assert.deepEqual([relic.unlocked, relic.equipped, typeof relic.hint, relic.entry.id], [false, false, "string", relic.id]);
  assert.equal(session.equipRelic("relic:purse"), false);
  assert.equal(session.equipRelic("relic:unknown"), false);
  session.meta.unlock("relic:purse");
  assert.equal(session.equipRelic("relic:purse"), true);
  assert.equal(session.relics().find(({ id }) => id === "relic:purse").equipped, true);
  assert.equal(store.load("preferences").relic, "relic:purse");
  assert.equal(session.world.data.relic, "", "it waits for the next run");
  assert.equal(session.equipRelic(""), true);
  assert.ok(session.relics().every(({ equipped }) => !equipped));
});

test("relics and upgrades hand out their gold, points and item once, at the start of a run", () => {
  const { session } = setup({ relic: "relic:purse", unlocks: ["meta:old-lessons", "meta:spare-coin"], stash: 12 });
  const { hero } = session.world;
  assert.deepEqual([hero.gold, hero.points, hero.items.length], [40 + 3 + 12, 1, 0]);
  assert.equal(session.meta.getCurrency("stash"), 0);
  session.restore();
  assert.equal(session.world.hero.gold, 55);
  const primer = setup({ relic: "relic:primer" }).session.world;
  assert.equal(primer.hero.points, 2);
  assert.ok(primer.stats.prices > 1);
  const shroud = setup({ relic: "relic:shroud" }).session.world, [found] = shroud.hero.items;
  assert.equal(ITEMS.find(({ id }) => id === found).rarity, "rare");
  assert.deepEqual(setup({ relic: "relic:shroud" }).session.world.hero.items, [found], "from the seed");
  assert.ok(!shroud.zone.offers.some(({ choices }) => choices.some(({ id }) => id === found)));
});

test("effects on entering a zone happen once in it, also after a reload", () => {
  const { session } = setup({ relic: "relic:hourglass" });
  assert.equal(session.world.hero.focus, 50);
  session.world.addFocus(-50);
  session.checkpoint();
  session.restore();
  assert.equal(session.world.hero.focus, 0);
});

test("old debts keep a share of the gold for the next run, up to its limit", () => {
  const { stash } = webEntry(META_TREE.filter(({ id }) => id === "old-debts")), way = wayTo("old-debts");
  for (const [gold, kept] of [[40, 40 * stash.share], [900, stash.limit]]) {
    const { session, begin } = setup({ unlocks: [...way, "floor:3"] }), begun = session.world.hero.gold;
    session.world.hero.gold = gold;
    die(session);
    begin();
    assert.equal(session.world.hero.gold - begun, kept);
  }
});

test("hardships of the purse make offers smaller and prices higher, and the map of ashes shows where they are", () => {
  const { world } = setup({ unlocks: [...wayTo("tithe"), ...wayTo("map-of-ashes")] }).session;
  assert.deepEqual(world.zone.offers.map(({ choices }) => choices.length), [2, 2]);
  const shop = world.zone.offers.find(({ kind }) => kind === "shop");
  const [{ id, price }] = shop.choices;
  assert.equal(price, Math.round(ECONOMY.prices[ITEMS.find((item) => item.id === id).rarity] * 1.4));
  for (const { x, y } of [world.floor.treasure, world.floor.shop]) assert.ok(world.zone.explored.includes(y * world.floor.width + x));
});

test("each relic is earned by a different thing the player does", () => {
  const evader = setup().session;
  for (let i = 0; i < 24; i++) evade(evader);
  assert.equal(unlocked(evader, "relic:hourglass"), false);
  evader.checkpoint();
  evader.restore();
  evade(evader);
  assert.equal(unlocked(evader, "relic:hourglass"), true, "the count survives a reload");

  const rich = setup().session;
  rich.world.hero.gold = 98;
  rich.world.hit({ attackerId: "hero", targetId: rich.world.enemies.find(({ elite }) => !elite).id, amount: 9999 });
  assert.equal(unlocked(rich, "relic:purse"), true);

  const quick = setup().session;
  for (const [i, { id }] of quick.world.enemies.slice(0, 3).entries()) {
    assert.equal(unlocked(quick, "relic:jaw"), false);
    quick.world.time = i * 0.9;
    quick.world.hit({ attackerId: "hero", targetId: id, amount: 9999 });
  }
  assert.equal(unlocked(quick, "relic:jaw"), true);
  const slow = setup().session;
  for (const [i, { id }] of slow.world.enemies.slice(0, 5).entries()) {
    slow.world.time = i * 1.5;
    slow.world.hit({ attackerId: "hero", targetId: id, amount: 9999 });
  }
  assert.equal(unlocked(slow, "relic:jaw"), false);
  assert.equal(slow.world.hero.level < 6 || unlocked(slow, "relic:primer"), true);

  for (const struck of [false, true]) {
    const { session } = setup(), { world } = session;
    world.hit({ attackerId: "one", targetId: "hero", amount: 1 });
    Object.assign(world.hero, worldAt(world.floor.arena.center));
    for (let i = 0; i < 9; i++) session.update(STEP); // The blow above holds the first few still.
    if (struck) world.hit({ attackerId: "one", targetId: "hero", amount: 1 });
    world.hit({ attackerId: "hero", targetId: world.zone.boss.id, amount: 1e6 });
    assert.equal(unlocked(session, "relic:feather"), !struck);
  }

  const { session, begin } = setup();
  for (let i = 0; i < 3; i++) {
    assert.equal(unlocked(session, "relic:nail"), false);
    die(session);
    if (i < 2) assert.ok(session.retry());
  }
  assert.equal(unlocked(session, "relic:nail"), true);
});

test("winning with a hardship and reaching a high level are rewarded too", () => {
  for (const [hardship, expected] of [["meta:ordeal", true], ["meta:strife-1", true], ["meta:raised-shield", false]]) {
    const { session } = setup({ unlocks: [hardship] });
    while (session.active) {
      const { world } = session;
      Object.assign(world.hero, worldAt(world.floor.arena.center));
      session.update(STEP);
      for (const { id } of world.enemies) world.hit({ attackerId: "hero", targetId: id, amount: 1e6 });
      session.nextFloor();
    }
    assert.equal(session.state.status, "victory");
    assert.equal(unlocked(session, "relic:shroud"), expected);
    assert.equal(unlocked(session, "relic:primer"), true);
  }
});

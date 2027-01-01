import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createSaveStore } from "../../template/src/core/save-store.js";
import { ITEMS, META_TREE } from "./data.mjs";
import { generateLegacyFloor } from "./rules.mjs";
import { createSession } from "./session.mjs";
import { worldAt } from "./zone.mjs";
import { SHAKEN } from "./sim/bonuses.mjs";
import { STEP } from "./sim/world.mjs";

/** Written by older versions of the game. "shielded" comes from v0.8.0, in the middle of a fight. The others
 * come from before there were offers, relics and today's items. */
const SAVES = JSON.parse(readFileSync(new URL("./saves.fixture.json", import.meta.url)));

function open(slots) {
  const store = createSaveStore({ storage: null });
  for (const [slot, value] of Object.entries(slots)) store.save(slot, value);
  const session = createSession({ store });
  session.restore();
  return { session, store };
}
const standAt = ({ world }, kind) => Object.assign(world.hero, worldAt(world.floor[kind]));

test("an older run keeps the treasure and shop it had, as offers of one at the old price", () => {
  const { session, store } = open(SAVES.untouched);
  const { zone, player } = SAVES.untouched["roguelike:run"].data;
  assert.equal(session.world.hero.gold, player.gold);
  standAt(session, "treasure");
  assert.deepEqual(session.offers().map(({ id, choices }) => [id, choices.map((choice) => choice.id)]), [["treasure", [zone.treasure.item]]]);
  assert.equal(session.takeOffer("treasure", zone.treasure.item), true);
  standAt(session, "shop");
  assert.equal(session.offers()[0].choices[0].price, 5);
  assert.equal(session.takeOffer("shop", zone.shop.item), true);
  assert.equal(session.world.hero.gold, player.gold - 5);
  const { data } = store.load("roguelike:run");
  assert.equal(data.zone.treasure, undefined);
  assert.equal(data.zone.offers.length, 2);
  session.restore();
  assert.deepEqual(session.world.hero.items, [zone.treasure.item, zone.shop.item]);
  standAt(session, "treasure");
  assert.deepEqual(session.offers(), []);
});

test("treasure and shop already claimed stay claimed, and the run goes on with today's items", () => {
  const { session } = open(SAVES.claimed);
  const before = SAVES.claimed["roguelike:run"].data.player;
  assert.deepEqual(session.world.hero.items, before.items);
  assert.deepEqual(session.world.hero.nodes, before.nodes);
  for (const kind of ["treasure", "shop"]) {
    standAt(session, kind);
    assert.deepEqual(session.offers(), []);
  }
  const elite = session.world.enemies.find((enemy) => enemy.elite);
  session.world.hit({ attackerId: "hero", targetId: elite.id, amount: 9999 });
  const { choices } = session.world.zone.offers.at(-1);
  assert.equal(choices.length, 3);
  assert.ok(choices.every(({ id }) => !before.items.includes(id)));
  for (let i = 0; i < 60; i++) session.update(STEP, { attack: true, dodge: i === 5 });
  assert.equal(session.active, true);
});

test("a veteran's purchases, relic, subclass and passives all still count", () => {
  const { session } = open(SAVES.veteran);
  const { data } = SAVES.veteran["roguelike:run"], { world } = session;
  assert.equal(world.data.relic, "relic:ember");
  assert.deepEqual(world.build.sources.relic.map(({ id }) => id), ["relic:ember"]);
  assert.deepEqual(new Set(world.build.sources.passives.map(({ id }) => id)), new Set(data.player.nodes));
  assert.deepEqual(new Set(world.build.sources.meta.map(({ id }) => `meta:${id}`)),
    new Set(SAVES.veteran["roguelike:meta"].unlocks.filter((id) => id.startsWith("meta:"))));
  assert.deepEqual(new Set(world.build.items.map(({ id }) => id)), new Set(data.player.items));
  assert.ok(world.hero.hp > 0 && world.hero.hp <= world.stats.health);
  assert.equal(session.meta.getCurrency("embers"), 7);
  assert.equal(session.relics().find(({ id }) => id === "relic:ember").equipped, true);
  // This shop held something the run already carries. There is nothing left to buy in it.
  assert.ok(data.player.items.includes(data.zone.shop.item));
  standAt(session, "shop");
  assert.deepEqual(session.offers(), []);
  assert.ok(["iron-oath", "arcanist-pyre"].every((id) => data.player.nodes.includes(id)));
  // It owns two oaths from before they excluded each other. Both stay until the free reset.
  const tree = session.runTree(), points = world.hero.points;
  tree.reset();
  assert.equal(world.hero.points, points + data.player.nodes.length);
  assert.deepEqual(session.world.hero.nodes, []);
  const { owned } = session.metaTree();
  assert.ok(owned.every((id) => META_TREE.some((node) => node.id === id)));
});

test("a run from v0.8.0 keeps its permanent web, its shield and what lay on the floor", () => {
  const { session, store } = open(SAVES.shielded);
  const { data } = SAVES.shielded["roguelike:run"], meta = SAVES.shielded["roguelike:meta"], { world } = session;
  assert.equal(session.active, true);
  // Every purchase is still there at the price it had, so nothing is paid back.
  const bought = meta.unlocks.filter((id) => id.startsWith("meta:")).map((id) => id.slice(5));
  const web = session.metaTree();
  assert.deepEqual(new Set(web.owned), new Set(bought));
  assert.equal(web.returned ?? 0, 0);
  assert.equal(session.meta.getCurrency("embers"), meta.currencies.embers);
  assert.deepEqual(world.build.sources.meta.map(({ id }) => id), ["web"]);
  assert.ok(world.hero.hp > 0 && world.hero.hp <= world.stats.health);
  assert.deepEqual([world.hero.level, world.hero.gold, world.hero.nodes, world.hero.items], [data.player.level, data.player.gold, data.player.nodes, data.player.items]);
  assert.equal(world.hero.hp, data.player.hp, "opening it heals nobody");
  assert.equal(world.shield.points, data.fight.guard.points);
  assert.equal(world.shield.broken, 0);
  assert.deepEqual(world.enemies.map(({ id, hp }) => [id, hp]).slice(0, -1), data.zone.enemies.map(({ id, hp }) => [id, hp]));
  standAt(session, "treasure");
  assert.deepEqual(session.offers().map(({ id, choices }) => [id, choices.map((choice) => choice.id)]), [["treasure", ["coal"]]]);
  // This shop had been restocked once already. Its second item cost more than the first.
  standAt(session, "shop");
  assert.deepEqual(session.offers()[0].choices.map(({ id, price }) => [id, price]), [["cinder", 20]]);
  assert.equal(session.takeOffer("shop", "cinder"), true);
  assert.equal(session.world.hero.gold, data.player.gold - 20);
  Object.assign(session.world.hero, { x: data.player.x, z: data.player.z });
  for (let i = 0; i < 60; i++) session.update(STEP, { block: true });
  assert.equal(store.load("roguelike:run").status, "active");
});

test("what a run from v0.8.0 had silenced or spent stays so, and a count that is none never brings a life back", () => {
  const older = (change) => {
    const slots = structuredClone(SAVES.shielded);
    change(slots["roguelike:run"].data, slots["roguelike:meta"]);
    return open(slots).session;
  };
  const silenced = older((data) => { data.fight.passives = { unfocused: 1.5, momentum: 0, rhythm: 0 }; }).world;
  assert.equal(silenced.bonuses.shaken, true);
  assert.ok(Math.abs(SHAKEN - (silenced.time - silenced.bonuses.struckAt) - 1.5) < 1e-9);
  assert.equal(older((data) => { data.fight.passives = { unfocused: 0 }; }).world.bonuses.shaken, false);
  const { world } = older((data) => { data.player.lastEmberSpent = true; });
  assert.deepEqual(world.data.spent, { web: 1 });
  assert.equal(world.hero.lastEmberSpent, undefined);
  for (const spent of ["bad", 7, 0, false, "", null]) assert.deepEqual(older((data) => { data.spent = spent; data.zone.spent = spent; }).world.data.spent, {}, JSON.stringify(spent));
  for (const uses of [1, -3, "1", "none", 0.5, null]) assert.ok(older((data) => { data.spent = { web: uses }; }).world.data.spent.web >= 1, `${uses} is no life left`);
});

test("a finished run and its permanent progress load without starting anything", () => {
  const { session } = open(SAVES.fallen);
  assert.equal(session.active, false);
  assert.deepEqual(session.offers(), []);
  assert.equal(session.relics().every(({ equipped }) => !equipped), true);
  session.start({ classId: "warden", seed: "next" });
  assert.equal(session.active, true);
});

test("a run that cannot be opened is set aside, and the permanent progress still counts", (t) => {
  t.mock.method(console, "warn", () => {});
  const broken = structuredClone(SAVES.claimed);
  broken["roguelike:run"].data.player.hp = -5;
  broken["roguelike:run"].data.zone.boss.hp = "many";
  const { session, store } = open(broken);
  assert.equal(session.setAside, true);
  assert.equal(session.active, false);
  assert.equal(store.load("roguelike:run"), null);
  assert.deepEqual(store.load("roguelike:set-aside"), broken["roguelike:run"]);
  assert.equal(session.meta.getCurrency("embers"), broken["roguelike:meta"].currencies.embers);
  session.start({ classId: "ranger", seed: "after" });
  assert.equal(session.active, true);
  // Nothing of the world that failed still listens, so a blow counts once.
  const { hero } = session.world, { hp } = hero, felt = [];
  session.bus.on("vault:impact", ({ targetId, amount }) => felt.push([targetId, amount]));
  session.world.hit({ attackerId: session.world.enemies[0].id, targetId: "hero", attack: "slash", amount: 3 });
  assert.deepEqual([hp - hero.hp, felt], [3, [["hero", 3]]]);
  session.update(STEP, {});
  session.restore();
  assert.equal(session.setAside, false);
  assert.equal(session.state.seed, "after");
});

test("a room-based run turns its claimed and unclaimed rewards into offers", () => {
  const slots = structuredClone(SAVES.untouched), run = slots["roguelike:run"], { data } = run;
  const { rooms } = generateLegacyFloor({ seed: `${run.seed}:floor:1`, floor: 1 });
  const id = (type) => rooms.find((room) => room.type === type).id;
  data.zone = null;
  data.player.items = ["heart"];
  data.rooms = { [id("treasure")]: { item: "heart", claimed: true, enemies: [] }, [id("shop")]: { item: "cinder", claimed: false, enemies: [] } };
  const { session } = open(slots);
  assert.match(session.message, /restored/);
  standAt(session, "treasure");
  assert.deepEqual(session.offers(), []);
  standAt(session, "shop");
  assert.deepEqual(session.offers()[0].choices.map((choice) => choice.id), ["cinder"]);
  assert.ok(ITEMS.length > data.itemPool.length);
});

test("legacy descents retain their original two or three floors through the last portal", () => {
  for (const fixture of [SAVES.untouched, SAVES.veteran]) {
    const { session } = open(fixture);
    const { floor, maxFloors } = fixture["roguelike:run"];
    for (let current = floor; current <= maxFloors; current++) {
      session.restore();
      assert.equal(session.state.data.mode, "legacy");
      assert.equal(session.state.maxFloors, maxFloors);
      assert.equal(session.state.floor, current);
      const { world } = session;
      Object.assign(world.zone, { bossDefeated: true, arenaLocked: false });
      world.zone.boss.hp = 0;
      Object.assign(world.hero, worldAt(world.floor.portal ?? world.floor.arena.center));
      session.nextFloor();
    }
    assert.equal(session.state.status, "victory");
    session.dispose();
  }
});

test("subclass choices require the class unlock and persist independently of later preferences", () => {
  for (const choice of [true, "alternate", false, "unknown"]) {
    const { session, store } = open({});
    session.preferences.subclass = choice;
    session.meta.unlock("subclass:warden");
    session.saveMeta();
    session.start({ classId: "ranger", seed: "locked" });
    assert.equal(session.world.data.subclass, false);
    session.abandon();
    session.start({ classId: "warden", seed: "chosen" });
    const expected = choice === "unknown" ? false : choice;
    assert.equal(session.world.data.subclass, expected);
    session.checkpoint();
    session.preferences.subclass = !expected;
    session.saveMeta();
    const resumed = createSession({ store });
    resumed.restore();
    assert.equal(resumed.world.data.subclass, expected);
    assert.deepEqual(resumed.runTree().tree.map(node => node.id), session.runTree().tree.map(node => node.id));
  }
});

import test from "node:test";
import assert from "node:assert/strict";
import { createSaveStore } from "../../../template/src/core/save-store.js";
import { CLASSES, ITEMS } from "../data.mjs";
import { suitsBuild } from "../rules.mjs";
import { createSession } from "../session.mjs";
import { worldAt } from "../zone.mjs";
import { buildFor } from "./build.mjs";
import { buildsOn, createOffer, priceOf } from "./offers.mjs";
import { createRng } from "../../../template/src/procgen/index.js";

function begin(options, store = createSaveStore({ storage: null })) {
  const session = createSession({ store });
  session.start(options);
  return { session, store };
}
const goTo = ({ world }, { x, z }) => Object.assign(world.hero, { x, z });
const saved = (session, id) => session.world.zone.offers.find((offer) => offer.id === id);
/** Shrines hold oaths, which events.test.mjs covers. */
const itemOffers = ({ world }) => world.zone.offers.filter(({ event }) => !event);
const killElite = (session) => {
  const { world } = session, elite = world.enemies.find((enemy) => enemy.elite && !enemy.event);
  world.hit({ attackerId: "hero", targetId: elite.id, amount: 9999 });
  return elite;
};

test("treasure offers one of three, and taking one closes it for good", () => {
  const { session, store } = begin({ classId: "warden", seed: "offers" });
  assert.deepEqual(session.offers(), []);
  goTo(session, saved(session, "treasure"));
  const [offer] = session.offers();
  assert.equal(offer.mode, "pick");
  assert.equal(offer.choices.length, 3);
  for (const choice of offer.choices) {
    assert.deepEqual([choice.price, choice.affordable, choice.taken], [0, true, false]);
    assert.equal(choice.entry.id, choice.id);
  }
  const items = [], { bus } = session;
  bus.on("vault:item", (event) => items.push(event));
  const [, second] = offer.choices;
  assert.equal(session.takeOffer("treasure", "nothing"), false);
  assert.equal(session.takeOffer("elsewhere", second.id), false);
  assert.equal(session.takeOffer("treasure", second.id), true);
  assert.equal(session.takeOffer("treasure", offer.choices[0].id), false);
  assert.deepEqual(items, [{ kind: "treasure", id: second.id }]);
  assert.deepEqual(session.world.hero.items, [second.id]);
  assert.ok(session.world.build.items.some(({ id }) => id === second.id));
  assert.deepEqual(session.offers(), []);
  assert.equal(store.load("roguelike:run").data.zone.offers[0].closed, true);
  session.restore();
  assert.deepEqual(session.offers(), []);
});

test("the shop sells each of its three on its own, for gold, at prices that follow rarity and depth", () => {
  const { session } = begin({ classId: "ranger", seed: "shop" });
  goTo(session, saved(session, "shop"));
  const [shop] = session.offers();
  assert.equal(shop.mode, "buy");
  assert.equal(shop.choices.length, 3);
  for (const { entry, price, affordable } of shop.choices) {
    assert.equal(price, priceOf(entry, 1));
    assert.equal(affordable, false);
  }
  const [first, second, third] = shop.choices;
  assert.equal(session.takeOffer("shop", first.id), false);
  session.world.hero.gold = first.price + second.price;
  assert.equal(session.takeOffer("shop", first.id), true);
  assert.equal(session.world.hero.gold, second.price);
  assert.equal(session.takeOffer("shop", first.id), false, "sold is sold");
  assert.deepEqual(session.offers()[0].choices.map(({ taken }) => taken), [true, false, false]);
  session.takeOffer("shop", second.id);
  session.world.hero.gold = third.price;
  session.takeOffer("shop", third.id);
  assert.deepEqual(session.offers(), [], "an empty shop is closed");
  assert.ok(priceOf({ rarity: "rare" }, 1) > priceOf({ rarity: "common" }, 1));
  assert.ok(priceOf({ rarity: "rare" }, 3) > priceOf({ rarity: "rare" }, 1));
});

test("an elite's offer lies where it fell, is saved at once and never comes twice", () => {
  const { session, store } = begin({ classId: "arcanist", seed: "elite" });
  const elite = killElite(session);
  const id = `spoils:${elite.id}`, kept = saved(session, id);
  assert.deepEqual([kept.kind, kept.x, kept.z, kept.choices.length], ["elite", elite.x, elite.z, 3]);
  assert.deepEqual(store.load("roguelike:run").data.zone.offers.at(-1), kept);
  session.restore();
  assert.deepEqual(saved(session, id), kept);
  goTo(session, kept);
  assert.equal(session.offers()[0].id, id);
  assert.equal(session.takeOffer(id, kept.choices[2].id), true);
  session.restore();
  goTo(session, kept);
  assert.ok(!session.offers().some((offer) => offer.id === id));
  // The same seed and the same fight leave the same things behind.
  const again = begin({ classId: "arcanist", seed: "elite" }).session;
  killElite(again);
  assert.deepEqual(saved(again, id).choices.map((choice) => choice.id), kept.choices.map((choice) => choice.id));
});

test("offers are seeded, never repeat within a zone and never hold what is owned or useless", () => {
  for (const { id: classId } of CLASSES) for (let n = 0; n < 40; n++) {
    const { session } = begin({ classId, seed: `many-${n}` });
    for (let floor = 1; floor <= 2; floor++) {
      killElite(session);
      const { hero, build } = session.world;
      const offered = itemOffers(session).flatMap(({ choices }) => choices.map(({ id }) => id));
      assert.equal(offered.length, 9);
      assert.equal(new Set(offered).size, 9);
      for (const id of offered) {
        const item = ITEMS.find((entry) => entry.id === id);
        assert.ok(!hero.items.includes(id), id);
        assert.ok(!item.unlock, `${id} is still locked`);
        assert.ok(suitsBuild(item, { classId, entries: build.entries }), `${id} for ${classId}`);
      }
      for (const kind of ["treasure", `spoils:${session.world.enemies.find((enemy) => enemy.elite && !enemy.event).id}`]) {
        const offer = saved(session, kind);
        goTo(session, offer);
        assert.equal(session.takeOffer(offer.id, offer.choices[n % 3].id), true);
      }
      const { world } = session;
      Object.assign(world.hero, worldAt(world.floor.arena.center));
      Object.assign(world.zone, { arenaLocked: true, blowsAtSeal: 0 });
      world.hit({ attackerId: "hero", targetId: world.zone.boss.id, amount: 1e6 });
      if (floor === 1) session.nextFloor();
    }
    assert.equal(session.world.hero.items.length, 4);
  }
});

test("rare items come up more often further down, but never become the rule", () => {
  const share = [1, 3].map((floor) => {
    let rare = 0, total = 0;
    for (let n = 0; n < 60; n++) {
      const { session } = begin({ classId: "warden", seed: `rarity-${n}`, floor });
      for (const { choices } of itemOffers(session)) for (const { id } of choices) {
        total++;
        if (ITEMS.find((item) => item.id === id).rarity === "rare") rare++;
      }
    }
    return rare / total;
  });
  assert.ok(share[0] > 0.02 && share[1] > share[0] * 1.3 && share[1] < 0.35, String(share));
});

test("an offer always holds something that builds on what is owned and something that starts anew, never three of a family", () => {
  for (const { id: classId } of CLASSES) for (const items of [["cinder"], ["boots", "censer"], ["dagger", "hammer", "leech"]]) for (let i = 0; i < 60; i++) {
    const data = { classId, player: { items, nodes: [] }, itemPool: ITEMS.map(({ id }) => id) }, build = buildFor(data, { isUnlocked: () => false });
    const { choices } = createOffer({ data, build, floor: 1, rng: createRng(`offer-${i}`), id: "treasure", kind: "treasure", point: { x: 0, z: 0 } });
    const found = choices.map(({ id }) => ITEMS.find((item) => item.id === id)), going = found.filter((item) => buildsOn(item, build)).length;
    assert.ok(going > 0 && going < found.length, `${classId} ${items}: ${found.map(({ id }) => id)}`);
    assert.ok(new Set(found.map(({ family }) => family)).size > 1);
  }
});

test("class synergies count toward building on a loadout", () => {
  const ward = ITEMS.find(({ id }) => id === "ward");
  const { session } = begin({ classId: "warden" });
  assert.ok(buildsOn(ward, session.world.build));
});

test("exhausted earned offers reuse declined gear from closed offers only", () => {
  const { session } = begin({ classId: "warden" });
  const { data, build } = session.world;
  const closed = { closed: true, choices: [{ id: "cinder" }, { id: "heart" }] };
  const make = (kind, offers, items = [], itemPool = ["cinder", "heart"]) => createOffer({
    data: { ...data, itemPool, player: { ...data.player, items } }, build,
    floor: 1, rng: createRng("fallback"), kind, offers, point: { x: 0, z: 0 },
  });
  const active = { closed: false, choices: [{ id: "heart" }] };
  for (const kind of ["elite", "event"]) {
    assert.deepEqual(make(kind, [closed, active]).choices.map(({ id }) => id), ["cinder"]);
    assert.equal(make(kind, [closed, active], ["cinder"]), null);
    assert.deepEqual(make(kind, [closed], [], ["cinder", "heart", "mirror"]).choices.map(({ id }) => id), ["mirror"]);
  }
  for (const kind of ["treasure", "shop"]) assert.equal(make(kind, [closed]), null);
});

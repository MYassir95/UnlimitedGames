import test from "node:test";
import assert from "node:assert/strict";
import { createEventBus } from "../../template/src/core/event-bus.js";
import { createMetaProgression } from "../../template/src/rpg/index.js";
import { BUILD_LIMIT, LEGACY_META_TREE, META_TREE, REGIONS } from "./data.mjs";
import { describe } from "./describe.mjs";
import { buyNode, canReturn, isWhole, legacyNodes, ownedNodes, placesUsed, returnAll, returnNode, runEmbers, settle } from "./permanent.mjs";
import { applyEffects } from "./rules.mjs";
import { GUARD, SHIELD } from "./sim/shield.mjs";
import { webEntry } from "./sim/web.mjs";
import { arena, plain, weave } from "./tools/builds.mjs";

const byId = new Map(META_TREE.map((node) => [node.id, node])), node = (id) => byId.get(id);
const newMeta = (embers, unlocks = []) => createMetaProgression(createEventBus(), { currencies: { embers }, unlocks });
const ids = (nodes) => nodes.map(({ id }) => id);
/** Everything that can be reached from the starts, without the nodes that `skip` names. */
function reach(skip = () => false) {
  const reached = new Set(ids(META_TREE.filter((entry) => entry.start && !skip(entry))));
  for (const id of reached) for (const next of node(id).links) if (!skip(node(next))) reached.add(next);
  return reached;
}

/** Ids of the live game's saves. Never remove one from this list. */
const SAVED = ["raised-shield", "shield-path-3", "bearing-5", "moving-wall", "breaker-4", "shatter-guard", "timing-6", "turned-blade", "shield-bridge-2", "shield-side", "walking-fortress", "heavier-blows", "all-or-nothing",
  "counterstep", "duel-path-3", "patience-5", "opening-read", "answer-4", "answering-blow", "rhythm-6", "unbroken-rhythm", "duel-bridge-2", "duel-side", "stone-patience", "quick-hands", "flawless",
  "light-step", "road-path-3", "sidestep-5", "blind-side", "trail-5", "long-stride", "reach-out-5", "far-reach", "road-bridge-2", "road-side", "restless", "long-hunt", "shadow-step",
  "old-lessons", "delve-path-3", "lore-5", "quick-study", "coin-4", "deep-stock", "keen-eye-5", "map-of-ashes", "delve-bridge-2", "delve-side", "heavy-purse", "guarded-hoard", "pilgrims-vow",
  "first-tithe", "ordeal-road-path-3", "strife-4", "crowned-foes", "hunt-5", "trophy-hunter", "black-road-6", "risen-guardians", "ordeal-road-bridge-2", "ordeal-road-side", "giant-slayer", "no-quarter", "long-night",
  "bared-blade", "wrath-path-3", "ambush-5", "first-blood", "mercy-5", "finishing-cut", "defiance-5", "cornered", "wrath-bridge-2", "wrath-side", "blood-price", "hardened-hides", "burning-low",
  "kept-flame", "hearth-path-3", "warmth-5", "banked-coals", "gleaning-4", "carrion-warmth", "breath-6", "second-breath", "hearth-bridge-2", "hearth-side", "cold-hearth", "thin-air", "last-ember",
  "shield-step", "press-of-bodies", "sure-footing", "restless-dead", "old-map", "crowded-halls", "spare-coin", "thick-blood", "whetstone", "sharp-teeth", "scar-tissue", "guardians-due", "old-scars", "split-shields",
  "reliquary", "tollhouse", "old-debts", "lean-years", "tithe"];

test("the permanent web is whole and readable: linked both ways, nothing overlapping or crossing", () => {
  assert.equal(byId.size, META_TREE.length, "ids are unique");
  for (const id of SAVED) assert.ok(node(id), id);
  assert.equal(reach().size, META_TREE.length);
  const regions = new Set(ids(REGIONS)), lines = [];
  for (const entry of META_TREE) {
    assert.ok(regions.has(entry.region) && entry.name && entry.cost > 0);
    assert.ok([undefined, "notable", "keystone", "hardship"].includes(entry.kind));
    assert.equal(new Set(entry.links).size, entry.links.length);
    for (const id of entry.links) {
      assert.ok(id !== entry.id && node(id)?.links.includes(entry.id), `${entry.id} and ${id} link both ways`);
      if (entry.id < id) lines.push([entry, node(id)]);
    }
    for (const other of META_TREE) if (other !== entry) assert.ok(Math.hypot(entry.x - other.x, entry.y - other.y) >= 48, `${entry.id} overlaps ${other.id}`);
  }
  const side = (a, b, c) => Math.sign((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x));
  for (const [i, [a, b]] of lines.entries()) {
    const dx = b.x - a.x, dy = b.y - a.y, length = Math.hypot(dx, dy);
    for (const entry of META_TREE) if (entry !== a && entry !== b) {
      const along = ((entry.x - a.x) * dx + (entry.y - a.y) * dy) / length, off = Math.abs(dx * (entry.y - a.y) - dy * (entry.x - a.x)) / length;
      assert.ok(along < 0 || along > length || off > 24, `${a.id} to ${b.id} runs under ${entry.id}`);
    }
    for (const [c, d] of lines.slice(i + 1)) if (new Set([a, b, c, d]).size === 4) {
      assert.ok(side(a, b, c) === side(a, b, d) || side(c, d, a) === side(c, d, b), `${a.id}-${b.id} crosses ${c.id}-${d.id}`);
    }
  }
});

test("no start is the only way to a notable or keystone, and only The Ordeal keeps anything behind a hardship", () => {
  for (const cut of META_TREE.filter(({ start }) => start)) {
    const reached = reach((entry) => entry === cut);
    for (const { id, kind } of META_TREE) if (["notable", "keystone"].includes(kind)) assert.ok(reached.has(id), `${id} depends on ${cut.id}`);
  }
  const easy = reach(({ kind }) => kind === "hardship");
  assert.deepEqual(ids(META_TREE).filter((id) => !easy.has(id) && node(id).kind !== "hardship" && node(id).region !== "ordeal-road"), []);
  const guards = (entry) => describe(entry).classId === "warden", unarmed = reach(guards);
  assert.deepEqual(ids(META_TREE).filter((id) => !unarmed.has(id) && !guards(node(id)) && node(id).kind !== "hardship"), [], "nobody needs a shield they do not carry");
});

test("a hardship always pays, and nothing else but a keystone has a price", () => {
  const costs = new Set(["enemyHealth", "enemyDamage", "enemySpeed", "guardianPower", "elites", "damageTaken", "goldLoss", "noHeal", "healCap", "noShop", "blockLeak", "prices"]);
  for (const { id, kind, effects } of META_TREE) {
    const bad = Object.entries(effects).some(([key, value]) => costs.has(key) ? value === true || value > 0 : value < 0);
    if (kind === "hardship") assert.ok(bad && effects.rewardMultiplier > 0, id);
    else assert.equal(bad, kind === "keystone", id);
  }
});

test("a node needs an owned neighbour or a start, its embers, and a place unless it is a hardship", () => {
  const meta = newMeta(4);
  assert.equal(buyNode(meta, node("duel-path-1")), false);
  assert.equal(buyNode(meta, node("counterstep")), true);
  assert.equal(buyNode(meta, node("counterstep")), false);
  assert.equal(buyNode(meta, node("duel-path-1")), true);
  assert.equal(buyNode(meta, node("duel-path-2")), false, "no embers left");
  const rich = newMeta(9999);
  for (let bought = true; bought;) bought = META_TREE.some((entry) => entry.kind !== "hardship" && buyNode(rich, entry));
  assert.equal(placesUsed(ownedNodes(rich)), BUILD_LIMIT);
  assert.ok(META_TREE.some((entry) => entry.kind === "hardship" && buyNode(rich, entry)));
  assert.equal(placesUsed(ownedNodes(rich)), BUILD_LIMIT);
  assert.ok(isWhole(ownedNodes(rich)));
});

test("a node goes back for its full price, but not while another one hangs from it", () => {
  const meta = newMeta(20, ["floor:3", "relic:ember"]);
  for (const id of ["counterstep", "duel-path-1", "duel-path-2"]) assert.ok(buyNode(meta, node(id)));
  assert.equal(returnNode(meta, node("duel-path-1")), 0);
  assert.equal(returnNode(meta, node("counterstep")), 0);
  assert.equal(returnNode(meta, node("duel-path-2")), 2);
  assert.equal(returnNode(meta, node("duel-path-2")), 0, "only once");
  assert.ok(buyNode(meta, node("sure-footing")) && buyNode(meta, node("light-step")));
  assert.equal(canReturn(ownedNodes(meta), node("sure-footing")), true, "both sides have a start of their own");
  returnAll(meta);
  assert.equal(meta.getCurrency("embers"), 20);
  assert.deepEqual(ownedNodes(meta), []);
  assert.ok(meta.isUnlocked("floor:3") && meta.isUnlocked("relic:ember"));
});

test("a copy of a node with another price or id buys and returns nothing but the real one", () => {
  const meta = newMeta(20), real = node("counterstep");
  assert.equal(buyNode(meta, { ...real, id: "gift", cost: -50 }), false);
  assert.equal(buyNode(meta, { ...real, cost: -50 }), true);
  assert.equal(meta.getCurrency("embers"), 20 - real.cost);
  assert.equal(returnNode(meta, { ...real, id: "gift", cost: 900 }), 0);
  assert.equal(returnNode(meta, { ...real, cost: 900 }), real.cost);
  assert.deepEqual([meta.getCurrency("embers"), ownedNodes(meta)], [20, []]);
});

test("what has lost its place becomes its price, once", () => {
  assert.ok(LEGACY_META_TREE.every(({ id }) => !byId.has(id)), "no id is used again");
  const meta = newMeta(1, ["meta:kindle", "meta:edge", "meta:ordeal", "subclass:warden", "item:fang"]);
  assert.equal(legacyNodes(meta).length, 3);
  assert.equal(settle(meta), 8);
  assert.equal(settle(meta), 0);
  assert.deepEqual(meta.serialize(), { unlocks: ["subclass:warden", "item:fang"], currencies: { embers: 9 } });
  assert.equal(settle(newMeta(0, LEGACY_META_TREE.map(({ id }) => `meta:${id}`))), 52);
  // Three of our earlier nodes kept their ids but moved, so a save may hold them without a way there.
  const stranded = newMeta(0, ["meta:old-debts", "meta:counterstep"]);
  assert.equal(settle(stranded), node("old-debts").cost);
  assert.deepEqual(ids(ownedNodes(stranded)), ["counterstep"]);
  const crowded = newMeta(0, META_TREE.map(({ id }) => `meta:${id}`));
  assert.equal(settle(crowded), META_TREE.reduce((sum, { cost }) => sum + cost, 0));
  assert.deepEqual(ownedNodes(crowded), []);
});

test("embers pay for guardians, and a hardship does not pay for dying in the first zone", () => {
  const pay = (floor, guardians, multiplier = 1, abandoned = false) => runEmbers({ floor, guardians, multiplier, abandoned });
  assert.deepEqual([pay(1, 0), pay(1, 1), pay(2, 1), pay(2, 2), pay(3, 2), pay(3, 3)], [3, 6, 9, 12, 15, 18]);
  assert.deepEqual([pay(1, 0, 4), pay(2, 2, 2)], [3, 21]);
  assert.deepEqual([pay(1, 0, 1, true), pay(1, 0, 4, true), pay(1, 1, 1, true), pay(2, 1, 1, true)], [0, 0, 3, 6]);
});

test("raw strength from the web stays small, and so does what every hardship together does", () => {
  const easy = META_TREE.filter(({ kind }) => kind !== "hardship"), most = (key) => easy.reduce((sum, { effects }) => sum + Math.max(0, effects[key] ?? 0), 0);
  for (const [key, limit] of [["health", 32], ["damage", 3], ["speed", 0.71], ["range", 0.46]]) assert.ok(most(key) <= limit, `${most(key)} ${key}`);
  const all = applyEffects(GUARD, META_TREE);
  assert.ok(all.blockLeak >= GUARD.blockLeak && all.guardPoints === GUARD.guardPoints && all.guardRegen === GUARD.guardRegen, "holding the shield never gets better");
  assert.ok(all.timedWindow <= 0.25 && all.blockSpeed <= 1 && all.timedWindow < SHIELD.rearm);
  const { effects } = webEntry(META_TREE.filter(({ kind }) => kind === "hardship"));
  assert.ok(effects.enemyDamage <= 1.6 && effects.enemyHealth <= 1.2 && effects.rewardMultiplier <= 4.5, JSON.stringify(effects));
});

test("a web bought for a purpose is whole and fills its places", () => {
  for (const worth of [{ punish: 1 }, { xpGain: 1, sight: 0.01 }, { lastEmber: 1, health: 0.01 }]) {
    const owned = weave(worth).map(node);
    assert.ok(isWhole(owned));
    assert.equal(placesUsed(owned), BUILD_LIMIT);
  }
});

test("a hero who holds the shield up and never times it beats no guardian, whatever the web gives", () => {
  const purposes = [{ health: 1, zoneHeal: 1, guardianHeal: 1 }, { blockSpeed: 20, health: 1 }, { counterDamage: 10, health: 1, damage: 9 }, { lastEmber: 30, health: 1, killHeal: 5 }];
  for (const purpose of purposes) for (const floor of [1, 2, 3]) {
    const world = arena({ ...plain("warden"), subclass: true, meta: weave(purpose) }, floor), { hero, zone: { boss } } = world;
    for (let i = 0; i < 60 * 120 && hero.hp > 0 && boss.hp > 0; i++) {
      const attacking = world.enemyAttacks.get(boss.id)?.windup > 0, far = Math.hypot(boss.x - hero.x, boss.z - hero.z) > world.stats.range * 0.85;
      // Up early enough to be a held block, and down to strike in between.
      world.update(1 / 60, { cursor: boss, block: attacking, attack: !attacking, holdGround: !far, walkTo: far ? { x: boss.x, z: boss.z } : null });
    }
    assert.ok(boss.hp > 0, `${JSON.stringify(purpose)} on floor ${floor}`);
  }
});

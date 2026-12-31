import test from "node:test";
import assert from "node:assert/strict";
import { CLASSES, ITEMS, LEGACY_META_TREE, META_TREE, RELICS, RUN_TREE } from "./data.mjs";
import { ECONOMY, OATHS, RARITIES } from "./loot-data.mjs";
import { needsSkills, runTreeFor, suitsBuild } from "./rules.mjs";
import { CONDITIONS, STATES } from "./sim/bonuses.mjs";
import { priceOf } from "./sim/offers.mjs";
import { STATUSES } from "./sim/statuses.mjs";
import { TRIGGER_ACTIONS } from "./sim/trigger-actions.mjs";

const everything = [...ITEMS, ...RUN_TREE, ...META_TREE, ...RELICS];
const sources = everything.flatMap((entry) => [entry, ...entry.synergies ?? []]);
const triggers = sources.flatMap(({ id, triggers: list = [] }) => list.map((entry) => ({ id, entry })));
const acts = ({ triggers: list, bonuses, lastStand, variant }) => Boolean(list || bonuses || lastStand || variant);

test("the ten items and the relic of older saves are still here, and most items change what happens in a fight", () => {
  for (const id of ["cinder", "heart", "boots", "fang", "coal", "mantle", "longbow", "stride", "bloodstone", "ward"]) assert.ok(ITEMS.some((item) => item.id === id), id);
  assert.ok(RELICS.some(({ id }) => id === "relic:ember"));
  assert.ok(ITEMS.length >= 34 && ITEMS.length <= 48);
  for (const item of ITEMS) assert.ok(RARITIES.includes(item.rarity) && item.family, item.id);
  for (const rarity of RARITIES) assert.ok(ITEMS.filter((item) => item.rarity === rarity).length >= 8, rarity);
  assert.ok(ITEMS.filter(acts).length >= ITEMS.length * 2 / 3);
  // Plain numbers stay a minority in the tree as well.
  for (const { id } of CLASSES) {
    const tree = runTreeFor(id, true);
    assert.ok(tree.filter(acts).length >= tree.length * 0.75, id);
  }
});

test("triggers only use known moments, actions, statuses, states and conditions", () => {
  const moments = ["hit", "kill", "dodge", "evade", "skill", "stagger", "lowHealth", "enter", "lit", "pinned", "charge", "counter"];
  for (const { id, entry } of triggers) {
    assert.ok(moments.includes(entry.on), `${id} listens for ${entry.on}`);
    assert.ok(TRIGGER_ACTIONS[entry.do], `${id} does ${entry.do}`);
    assert.ok(!entry.against || entry.against === "fresh" || STATES[entry.against], `${id} against ${entry.against}`);
    for (const status of [entry.status, ...entry.statuses ?? []]) if (status) assert.ok(STATUSES[status.kind], `${id} applies ${status.kind}`);
  }
  for (const { id, bonuses = [] } of sources) for (const { when } of bonuses) assert.ok(CONDITIONS[when], `${id} when ${when}`);
});

test("no trigger can fire damage, healing or gold without a brake", () => {
  const strong = ["area", "shards", "heal", "gold", "ward"];
  for (const { id, entry } of triggers) {
    if (!strong.includes(entry.do)) continue;
    // Each enemy dies once, each dodge evades once, and the skills behind these moments have a cooldown. Hits, plain dodges, skills and staggers need a brake of their own.
    if (["kill", "evade", "lit", "pinned", "charge"].includes(entry.on) && !["heal", "ward"].includes(entry.do)) continue;
    assert.ok(entry.cooldown >= 1 || entry.every >= 3 || entry.perZone, `${id} ${entry.on} ${entry.do}`);
  }
});

test("health and wards come from playing well, never from simply trading hits", () => {
  for (const { id, entry } of triggers) {
    if (!["heal", "ward"].includes(entry.do)) continue;
    assert.ok(["kill", "evade", "stagger", "enter"].includes(entry.on), `${id} gives health on ${entry.on}`);
  }
});

test("every synergy has a partner that the same class can own", () => {
  const known = [...ITEMS, ...RUN_TREE, ...RELICS, ...CLASSES];
  for (const entry of everything) for (const { with: partner, id } of entry.synergies ?? []) {
    const other = known.find((candidate) => candidate.id === partner);
    assert.ok(other, `${id} names nothing`);
    if (other.classId && entry.classes) assert.ok(entry.classes.includes(other.classId), id);
  }
  const ids = known.map(({ id }) => id);
  assert.equal(new Set(ids).size, ids.length, "a synergy finds its partner by id alone");
});

test("nothing is offered that a class cannot use, and payoffs wait for their setup", () => {
  const item = (id) => ITEMS.find((entry) => entry.id === id);
  assert.equal(suitsBuild(item("longbow"), { classId: "warden" }), false);
  assert.equal(suitsBuild(item("longbow"), { classId: "ranger" }), true);
  assert.equal(suitsBuild(item("hook"), { classId: "ranger" }), false);
  assert.equal(suitsBuild(item("pitch"), { classId: "arcanist", entries: [] }), false);
  assert.equal(suitsBuild(item("pitch"), { classId: "arcanist", entries: [item("cinder")] }), true);
  assert.equal(suitsBuild(item("net"), { classId: "warden", entries: [item("boots")] }), true);
  assert.deepEqual(ITEMS.filter(needsSkills).map(({ id }) => id).sort(), ["bodkin", "candle", "censer", "fork", "kiln", "lodestone", "pennon", "phial", "piton", "psalter", "ram", "tether"]);
  for (const { id } of CLASSES) assert.ok(ITEMS.filter((entry) => !entry.unlock && suitsBuild(entry, { classId: id })).length >= 20, `${id} has too little to find at first`);
});

test("trees keep every saved node id, and stand on free, separate spots", () => {
  const saved = ["force", "vigor", "reach", "fury", "haste", "bulwark", "fortitude", "iron-oath", "precision", "pursuit", "glass-cannon", "onslaught",
    "swift-strikes", "warden-guard", "warden-riposte", "warden-bastion", "arcanist-spark", "arcanist-flare", "arcanist-pyre", "ranger-trail", "ranger-volley", "ranger-stalker"];
  for (const id of saved) assert.ok(RUN_TREE.some((node) => node.id === id), id);
  for (const id of ["kindle", "edge", "ordeal", "crucible", "vessel", "mastery", "wayfarer", "long-view", "gauntlet", "abyss"]) assert.ok(LEGACY_META_TREE.some((node) => node.id === id), id);
  for (const tree of CLASSES.map(({ id }) => runTreeFor(id, true))) {
    assert.equal(new Set(tree.map(({ x, y }) => `${x},${y}`)).size, tree.length);
    // Links run one row at a time and never far to the side, so the shape can be read.
    for (const node of tree) for (const id of node.requires) {
      const parent = tree.find((entry) => entry.id === id);
      assert.equal(Math.abs(node.y - parent.y), 1, node.id);
      assert.ok(Math.abs(node.x - parent.x) <= 2, node.id);
    }
  }
});

test("a floor's gold buys one or two of the shop's three items, not all of them", () => {
  const enemies = { 1: 14, 2: 19, 3: 34 }; // Ordinary enemies on each floor besides the elite.
  for (const [floor, count] of Object.entries(enemies)) {
    const earned = count * ECONOMY.gold.enemy + ECONOMY.gold.elite;
    const price = (rarity) => priceOf({ rarity }, Number(floor));
    assert.ok(earned >= price("uncommon"), `floor ${floor} affords one uncommon item`);
    assert.ok(earned < price("common") + price("uncommon") + price("rare"), `floor ${floor} never affords a mixed shop`);
  }
});

test("Cold Hearth excludes healing-only gear and oaths, but leaves mixed rewards available", () => {
  const context = { classId: "warden", entries: [{ noHeal: true }] };
  for (const reward of [ITEMS.find(({ id }) => id === "leech"), OATHS.find(({ id }) => id === "oath:hunger").boon]) {
    assert.equal(suitsBuild(reward, { classId: "warden" }), true);
    assert.equal(suitsBuild(reward, context), false);
  }
  assert.equal(suitsBuild(ITEMS.find(({ id }) => id === "bloodstone"), context), true);
});

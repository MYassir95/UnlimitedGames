import test from "node:test";
import assert from "node:assert/strict";
import { ITEMS, META_TREE, RELICS, RUN_TREE, UNLOCK_RULES } from "./data.mjs";
import { describe, TERMS, unlockHint } from "./describe.mjs";
import { buildFor } from "./sim/build.mjs";
import { TRIGGER_ACTIONS } from "./sim/trigger-actions.mjs";
import { webEntry } from "./sim/web.mjs";

const TABLES = { ITEMS, RUN_TREE, META_TREE, RELICS };
const all = Object.values(TABLES).flat();
const text = (entry) => { const { lines, synergies } = describe(entry); return [...lines, ...synergies.map((synergy) => synergy.text)].join(" "); };
/** Fields that say what an entry does, as opposed to what it is called and where it stands. */
const RULES = ["variant", "effects", "triggers", "bonuses", "synergies", "lastStand", "taken", "start", "stash", "streak", "goldLoss", "healCap"];
/** The same for every stagger, so it is explained once in TERMS. */
const EXPLAINED = (path, holder) => holder.kind === "stagger" && path === "duration";

/** Calls back for every number that says what an entry does, with the object holding it. */
function eachNumber(value, visit, keys = Object.keys(value)) {
  for (const key of keys) {
    if (typeof value[key] === "number") visit(key, value);
    else if (value[key] && typeof value[key] === "object") eachNumber(value[key], visit);
  }
}

test("everything with an effect is described in plain, finished sentences", () => {
  for (const entry of all) {
    const { name, kind, lines, synergies } = describe(entry);
    assert.equal(name, entry.name);
    assert.ok(lines.length > 0, `${entry.id} has no text`);
    assert.ok(["item", "relic", "passive", "notable", "keystone", "hardship"].includes(kind), `${entry.id} is a ${kind}`);
    for (const line of [...lines, ...synergies.map((synergy) => synergy.text)]) {
      assert.match(line, /^[A-Z0-9+−].*\.$/, `${entry.id}: ${line}`);
      assert.doesNotMatch(line, /undefined|NaN|null|\[object|\bInfinity\b/, `${entry.id}: ${line}`);
      assert.ok(line.length <= 230, `${entry.id} is too long: ${line}`);
    }
    assert.equal(synergies.length >= (entry.synergies ?? []).length, true);
  }
});

test("every number in the data reaches the text, so changing one changes the other", () => {
  for (const entry of all) {
    const before = text(entry);
    eachNumber(entry, (key, holder) => {
      if (EXPLAINED(key, holder)) return;
      const old = holder[key];
      holder[key] = old + (old < 0 ? -0.07 : key === "perZone" ? 1 : 0.07);
      try { assert.notEqual(text(entry), before, `${entry.id}: ${key} ${old} is not in "${before}"`); }
      finally { holder[key] = old; }
    }, RULES);
    assert.equal(text(entry), before);
  }
});

test("every number in the text comes from the data", () => {
  for (const entry of all) {
    const known = new Set(["1", "30"]); // One of something, and the share of health that counts as low.
    const learn = (value) => { for (const n of [value, value * 100, (value - 1) * 100, (1 - value) * 100]) known.add(String(Math.round(Math.abs(n) * 100) / 100)); };
    const read = (source) => {
      eachNumber(source, (key, holder) => {
        learn(holder[key]);
        if (key === "share" && holder.interval) learn(holder.share / holder.interval);
      }, RULES);
    };
    read(entry.region ? webEntry([entry]) : entry);
    if (entry.effects?.sight) learn(entry.effects.sight * 2); // Sight counts cells of two metres.
    for (const other of all) for (const synergy of other.synergies ?? []) if (synergy.with === entry.id) read(synergy);
    for (const [shown] of text(entry).matchAll(/\d+(\.\d+)?/g)) assert.ok(known.has(shown), `${entry.id} shows ${shown}, which is not in its data`);
  }
});

test("the first line of anything that acts is about the act, not about a stat", () => {
  for (const entry of all) {
    if (!entry.triggers && !entry.bonuses) continue;
    assert.match(describe(entry).lines[0], /^(When|On every|You deal|Your)/, entry.id);
  }
});

test("synergies name their partner from both sides and light up when both are owned", () => {
  const charm = ITEMS.find(({ id }) => id === "coal"), heart = ITEMS.find(({ id }) => id === "heart");
  const build = (items) => buildFor({ classId: "warden", player: { items, nodes: [] } }, { isUnlocked: () => false });
  const pair = (entry, options) => describe(entry, options).synergies.find(({ text: line }) => /Ashen Heart|Coal Charm/.test(line));
  assert.match(pair(charm).text, /^With Ashen Heart: when you kill/);
  assert.match(pair(heart).text, /^With Coal Charm: when you kill/);
  assert.equal(pair(charm).active, false);
  assert.equal(pair(charm, { build: build(["coal"]) }).active, false);
  assert.equal(pair(charm, { build: build(["coal", "heart"]) }).active, true);
  const ward = ITEMS.find(({ id }) => id === "ward");
  assert.equal(describe(ward, { build: build(["ward"]) }).synergies[0].active, true, "the class counts as a partner");
});

test("every action is used and has words, every locked relic says how it is earned, and terms are explained", () => {
  for (const action of Object.keys(TRIGGER_ACTIONS)) {
    const used = all.flatMap((entry) => [entry, ...entry.synergies ?? []]).some(({ triggers = [] }) => triggers.some((entry) => entry.do === action));
    assert.ok(used, `${action} is not used by anything`);
  }
  for (const relic of RELICS) assert.match(unlockHint(relic.id), /\.$/, relic.id);
  const { count } = UNLOCK_RULES.find(({ deed }) => deed === "evades");
  assert.match(unlockHint("relic:hourglass"), new RegExp(`\\b${count}\\b`));
  for (const word of ["stagger", "ward", "marked"]) assert.ok(TERMS[word]);
});

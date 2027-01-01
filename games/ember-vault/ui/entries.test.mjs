import assert from "node:assert/strict";
import test from "node:test";
import { CLASSES, ITEMS, META_TREE, RELICS, RUN_TREE } from "../data.mjs";
import { TERMS } from "../describe.mjs";
import { createSession } from "../session.mjs";
import { abilitiesOf, SLOTS, skillsOf } from "./contracts.mjs";
import { buildWith, subclassOf, termsIn, unlocked, wordsFor } from "./entries.mjs";

test("everything can be put into words", () => {
  for (const entry of [...ITEMS, ...RELICS, ...RUN_TREE, ...META_TREE, ...CLASSES.map(({ id }) => subclassOf(id))]) {
    const { name, lines, synergies } = wordsFor(entry);
    assert.ok(name && lines[0], entry.id);
    assert.ok(Array.isArray(synergies));
  }
});

test("skills come in slot order, and only those that do something", () => {
  for (const { id } of CLASSES) for (const { slot, name, cost } of skillsOf(id)) assert.ok(SLOTS.includes(slot) && name && cost >= 0);
});

test("words that need explaining are, starting with the one that costs the most to miss", () => {
  const terms = (id) => termsIn(wordsFor([...ITEMS, ...RUN_TREE].find((entry) => entry.id === id)).lines).map(({ word }) => word);
  assert.deepEqual(terms("gallows"), ["Struck", "Rooted"]);
  assert.deepEqual(terms("ward"), ["Ward"]);
  assert.deepEqual(terms("leech"), []);
  for (const word of Object.keys(TERMS)) assert.equal(termsIn([`An enemy is ${word}.`])[0]?.word.toLowerCase(), word);
});

test("unlocks are told by name, and inner bookkeeping is left out", () => {
  assert.equal(unlocked("floor:3").entry.name, "Expeditions");
  assert.ok(unlocked("subclass:warden").entry.name.includes(CLASSES[0].subclass));
  assert.equal(unlocked(RELICS[0].id).entry.name, RELICS[0].name);
  assert.equal(unlocked("meta:kindle"), null);
});

test("a choice shows the pairings it would bring to life, before it is made and without making it", () => {
  const session = createSession(), heart = ITEMS.find(({ id }) => id === "heart");
  session.start({ classId: "warden", seed: "pairs" });
  const actives = () => wordsFor(heart, buildWith(session, { item: "heart" })).synergies.filter(({ active }) => active).length;
  assert.equal(actives(), 0);
  session.world.hero.items = ["coal"];
  session.world.hero.equipment.amulet = "coal";
  assert.equal(actives(), 1);
  assert.deepEqual(session.world.hero.items, ["coal"]);
  session.dispose();
});

test("every class lists what its right click does", () => {
  for (const { id } of CLASSES) assert.ok(["block", "secondary"].includes(abilitiesOf(id)[0].slot), id);
});

test("subclass selection resolves legacy, alternate and none", () => {
  for (const hero of CLASSES) {
    assert.equal(subclassOf(hero.id, true).name, hero.subclass);
    assert.equal(subclassOf(hero.id, "alternate").name, hero.alternate.name);
    assert.equal(subclassOf(hero.id, false), null);
    assert.equal(unlocked(`subclass:${hero.id}`).entry.name, `${hero.subclass} & ${hero.alternate.name}`);
  }
});

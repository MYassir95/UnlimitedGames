import assert from "node:assert/strict";
import test from "node:test";
import { CLASSES, ITEMS, META_TREE, RELICS, RUN_TREE } from "../data.mjs";
import { createSession } from "../session.mjs";
import { worldAt } from "../zone.mjs";
import { contracts, SLOTS } from "./contracts.mjs";

test("everything can be put into words", () => {
  for (const entry of [...ITEMS, ...RELICS, ...RUN_TREE, ...META_TREE, ...CLASSES.map(({ id }) => contracts.subclass(id))]) {
    const { name, lines, synergies } = contracts.describe(entry, {});
    assert.ok(name && lines[0], entry.id);
    assert.ok(Array.isArray(synergies));
  }
});

test("skills come in slot order, and only those that do something", () => {
  for (const { id } of CLASSES) for (const { slot, name, cost } of contracts.skills(id)) assert.ok(SLOTS.includes(slot) && name && cost >= 0);
});

test("an offer in reach can be read and taken through the adapter", () => {
  const session = createSession();
  session.start({ classId: "warden", seed: "adapter" });
  const { world } = session, point = worldAt(world.floor.treasure);
  Object.assign(world.hero, { x: point.x, z: point.z });
  const [offer] = contracts.offers(session);
  assert.equal(offer.mode, "pick");
  for (const { id, entry, price, affordable, taken } of offer.choices) assert.ok(id && entry.name && price >= 0 && affordable && !taken);
  assert.ok(contracts.takeOffer(session, offer.id, offer.choices[0].id));
  assert.equal(world.hero.items.length, 1);
  assert.equal(contracts.offers(session).some(({ id }) => id === offer.id), false);
  session.dispose();
});

test("a relic is worn or left behind, and a locked one says how to find it", () => {
  const session = createSession(), [first] = contracts.relics(session);
  assert.equal(first.unlocked, false);
  assert.ok(first.hint);
  session.meta.unlock(RELICS[0].id);
  contracts.equipRelic(session, RELICS[0].id);
  assert.equal(contracts.relics(session).find(({ id }) => id === RELICS[0].id).equipped, true);
  contracts.equipRelic(session, "");
  assert.equal(contracts.relics(session).some(({ equipped }) => equipped), false);
  session.dispose();
});

test("unlocks are told by name, and inner bookkeeping is left out", () => {
  assert.equal(contracts.unlocked("floor:3").entry.name, "Floor 3");
  assert.equal(contracts.unlocked("subclass:warden").entry.name, CLASSES[0].subclass);
  assert.equal(contracts.unlocked(RELICS[0].id).entry.name, RELICS[0].name);
  assert.equal(contracts.unlocked("meta:kindle"), null);
});

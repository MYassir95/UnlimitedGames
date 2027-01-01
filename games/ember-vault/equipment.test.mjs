import { ITEMS } from "./data.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { acquire, activeItems, equip, slotOf, SLOTS } from "./equipment.mjs";

test("physical gear uses the six slots and miscellaneous finds have no slot", () => {
  const examples = {
    weapon: "cinder",
    offhand: "dagger",
    helmet: "hood",
    chest: "surcoat",
    boots: "spurs",
    amulet: "rosary",
  };
  assert.deepEqual(Object.keys(SLOTS), Object.keys(examples));
  for (const [slot, id] of Object.entries(examples)) assert.equal(slotOf(id), slot);
  for (const id of ["pitch", "coin", "quiver", "toString"]) assert.equal(slotOf(id), null);
});

test("acquisition fills empty slots and keeps competing gear in inventory", () => {
  const player = { items: [], equipment: {} };
  for (const id of ["cinder", "hammer", "dagger", "pitch"]) acquire(player, id);
  assert.deepEqual(player.items, ["cinder", "hammer", "dagger", "pitch"]);
  assert.deepEqual(player.equipment, { weapon: "cinder", offhand: "dagger" });
  assert.deepEqual(activeItems(player), ["cinder", "dagger", "pitch"]);
});

test("equipping owned gear swaps its slot and rejects other items", () => {
  const player = {
    items: ["cinder", "hammer", "dagger", "pitch"],
    equipment: { weapon: "cinder", offhand: "dagger" },
  };
  assert.equal(equip(player, "longbow"), false);
  assert.equal(equip(player, "pitch"), false);
  assert.equal(equip(player, "hammer"), true);
  assert.deepEqual(player.equipment, { weapon: "hammer", offhand: "dagger" });
  assert.deepEqual(activeItems(player), ["hammer", "dagger", "pitch"]);
  assert.ok(player.items.includes("cinder"));
});

test("legacy heroes keep every find active after acquisition", () => {
  const player = { items: ["cinder", "pitch"] };
  acquire(player, "hammer");
  assert.equal(equip(player, "hammer"), false);
  assert.deepEqual(activeItems(player), ["cinder", "pitch", "hammer"]);
  assert.equal(Object.hasOwn(player, "equipment"), false);
});

test("gear never rules out its own synergy partner", () => {
  for (const { id, synergies = [] } of ITEMS) {
    if (slotOf(id)) for (const pair of synergies) assert.notEqual(slotOf(id), slotOf(pair.with), id);
  }
});

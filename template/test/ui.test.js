import test from "node:test";
import assert from "node:assert/strict";
import {
  applyTheme,
  createInventoryModel,
  validateItem,
} from "../src/ui/index.js";

const sword = {
  id: "sword",
  name: "Iron Sword",
  rarity: "common",
  stats: { attack: 7 },
  description: "A sturdy blade.",
};
const potion = {
  id: "potion",
  name: "Health Potion",
  rarity: "rare",
};

test("UI module can be imported without a browser document", () => {
  assert.equal(typeof createInventoryModel, "function");
  assert.equal(validateItem(sword), sword);
});

test("inventory model swaps items across inventory and equipment and reports state", () => {
  const changes = [];
  const inventory = createInventoryModel({
    items: [sword, potion],
    size: 3,
    equipmentSlots: ["Weapon"],
    onChange: (change) => changes.push(change),
  });

  assert.equal(inventory.move({ type: "inventory", index: 0 }, { type: "equipment", slot: "Weapon" }), true);
  assert.deepEqual(inventory.getItems(), [null, potion, null]);
  assert.deepEqual(inventory.getEquipment(), { Weapon: sword });

  assert.equal(inventory.move({ type: "inventory", index: 1 }, { type: "equipment", slot: "Weapon" }), true);
  assert.deepEqual(inventory.getItems(), [null, sword, null]);
  assert.deepEqual(inventory.getEquipment(), { Weapon: potion });
  assert.equal(changes.length, 2);
  assert.deepEqual(changes[1].source, { type: "inventory", index: 1 });
  assert.deepEqual(changes[1].destination, { type: "equipment", slot: "Weapon" });
});

test("inventory model returns false for empty or same-slot moves and rejects invalid locations", () => {
  const inventory = createInventoryModel({ items: [sword], size: 1, equipmentSlots: ["Armor"] });
  assert.equal(inventory.move({ type: "inventory", index: 0 }, { type: "inventory", index: 0 }), false);
  assert.equal(inventory.move({ type: "equipment", slot: "Armor" }, { type: "inventory", index: 0 }), false);
  assert.throws(
    () => inventory.move({ type: "inventory", index: 1 }, { type: "equipment", slot: "Armor" }),
    /outside the inventory or equipment slots/,
  );
  assert.throws(() => createInventoryModel({ items: [sword, potion], size: 1 }), /fit all items/);
});

test("inventory model validates item shape and accepts replacement inventory", () => {
  assert.throws(() => validateItem({ id: "missing-name", rarity: "common" }), /Item name/);
  assert.throws(() => validateItem({ ...sword, stats: [] }), /stats must be an object/);
  const inventory = createInventoryModel({ size: 2 });
  inventory.setItems([potion]);
  assert.deepEqual(inventory.getItems(), [potion, null]);
  assert.throws(() => inventory.setItems([sword, potion, sword]), /exceed inventory capacity/);
});

test("theme application restores inline CSS custom properties", () => {
  const values = new Map([["--ui-accent", "blue"]]);
  const element = {
    style: {
      getPropertyValue(name) { return values.get(name) ?? ""; },
      setProperty(name, value) { values.set(name, value); },
      removeProperty(name) { values.delete(name); },
    },
  };
  const restore = applyTheme(element, { "--ui-accent": "#c4b5fd", "--ui-health": "#34d399" });
  assert.equal(values.get("--ui-accent"), "#c4b5fd");
  assert.equal(values.get("--ui-health"), "#34d399");
  restore();
  assert.equal(values.get("--ui-accent"), "blue");
  assert.equal(values.has("--ui-health"), false);
  assert.throws(() => applyTheme(element, { color: "red" }), /Invalid CSS theme variable/);
});

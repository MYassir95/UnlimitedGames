import { assertBus, assertFinite, assertId, matchesOwner } from "./common.js";

export const ITEM_RARITIES = Object.freeze(["common", "uncommon", "rare", "epic", "legendary"]);
export const EQUIPMENT_SLOTS = Object.freeze([
  "head", "chest", "legs", "feet", "hands", "mainHand", "offHand", "accessory",
]);

export function createItem(data) {
  if (!data || typeof data !== "object") throw new TypeError("item must be an object");
  assertId(data.id, "item.id");
  if (typeof data.name !== "string" || data.name.length === 0) throw new TypeError("item.name must be a non-empty string");
  const rarity = data.rarity ?? "common";
  if (!ITEM_RARITIES.includes(rarity)) throw new RangeError(`Unknown item rarity "${rarity}"`);
  if (data.affixes !== undefined && !Array.isArray(data.affixes)) throw new TypeError("item.affixes must be an array");
  const stats = data.stats ?? {};
  if (!stats || typeof stats !== "object" || Array.isArray(stats)) throw new TypeError("item.stats must be an object");
  for (const [stat, value] of Object.entries(stats)) assertFinite(value, `item.stats.${stat}`);
  for (const [index, affix] of (data.affixes ?? []).entries()) {
    if (!affix || typeof affix !== "object" || Array.isArray(affix)) {
      throw new TypeError(`item.affixes[${index}] must be an object`);
    }
    if (affix.additive !== undefined) assertFinite(affix.additive, `item.affixes[${index}].additive`);
    if (affix.multiplier !== undefined) {
      assertFinite(affix.multiplier, `item.affixes[${index}].multiplier`);
      if (affix.multiplier < 0) throw new RangeError(`item.affixes[${index}].multiplier must be non-negative`);
    }
  }
  return {
    ...data,
    rarity,
    affixes: (data.affixes ?? []).map((affix) => ({ ...affix })),
    stats: { ...stats },
  };
}

export function createInventorySystem(bus, { ownerId, capacity = 20, slots = EQUIPMENT_SLOTS } = {}) {
  assertBus(bus);
  if (!Number.isInteger(capacity) || capacity < 0) throw new RangeError("capacity must be a non-negative integer");
  if (!Array.isArray(slots) || slots.some((slot) => typeof slot !== "string")) {
    throw new TypeError("slots must be an array of slot names");
  }
  const inventory = new Map();
  const equipment = new Map();

  function emitInventory() {
    bus.emit("rpg:inventory:changed", {
      ownerId,
      items: [...inventory.values()].map((item) => ({ ...item })),
      capacity,
    });
  }

  function add(item) {
    const instance = createItem(item);
    const key = instance.instanceId ?? instance.id;
    assertId(key, "item.instanceId");
    if (inventory.has(key) || [...equipment.values()].some((equipped) => (equipped.instanceId ?? equipped.id) === key)) {
      throw new RangeError(`Duplicate item instance "${key}"`);
    }
    if (inventory.size >= capacity) {
      bus.emit("rpg:inventory:rejected", { ownerId, item: instance, reason: "capacity" });
      return false;
    }
    inventory.set(key, { ...instance, instanceId: key });
    bus.emit("rpg:inventory:item-added", { ownerId, item: { ...inventory.get(key) } });
    emitInventory();
    return true;
  }

  function remove(itemId) {
    const item = inventory.get(itemId);
    if (!item) return null;
    inventory.delete(itemId);
    bus.emit("rpg:inventory:item-removed", { ownerId, item: { ...item } });
    emitInventory();
    return { ...item };
  }

  function equip(itemId, slot) {
    const item = inventory.get(itemId);
    if (!item) {
      bus.emit("rpg:equipment:rejected", { ownerId, itemId, slot, reason: "item-not-in-inventory" });
      return false;
    }
    const targetSlot = slot ?? item.slot;
    if (!slots.includes(targetSlot)) throw new RangeError(`Unknown equipment slot "${targetSlot}"`);
    inventory.delete(itemId);
    const previous = equipment.get(targetSlot);
    if (previous) inventory.set(previous.instanceId ?? previous.id, previous);
    equipment.set(targetSlot, { ...item, slot: targetSlot });
    bus.emit("rpg:equipment:changed", {
      ownerId,
      slot: targetSlot,
      item: { ...equipment.get(targetSlot) },
      previous: previous ? { ...previous } : null,
    });
    emitInventory();
    return true;
  }

  function unequip(slot) {
    const item = equipment.get(slot);
    if (!item) {
      bus.emit("rpg:equipment:rejected", { ownerId, slot, reason: "slot-empty" });
      return false;
    }
    if (inventory.size >= capacity) {
      bus.emit("rpg:equipment:rejected", { ownerId, slot, reason: "inventory-full" });
      return false;
    }
    equipment.delete(slot);
    inventory.set(item.instanceId ?? item.id, item);
    bus.emit("rpg:equipment:changed", { ownerId, slot, item: null, previous: { ...item } });
    emitInventory();
    return true;
  }

  const unsubscribeAdd = bus.on("rpg:inventory:add", (event) => {
    if (matchesOwner(ownerId, event?.ownerId)) add(event.item);
  });
  const unsubscribeRemove = bus.on("rpg:inventory:remove", (event) => {
    if (matchesOwner(ownerId, event?.ownerId)) remove(event?.itemId);
  });
  const unsubscribeEquip = bus.on("rpg:equipment:equip", (event) => {
    if (matchesOwner(ownerId, event?.ownerId)) equip(event?.itemId, event?.slot);
  });
  const unsubscribeUnequip = bus.on("rpg:equipment:unequip", (event) => {
    if (matchesOwner(ownerId, event?.ownerId)) unequip(event?.slot);
  });

  return {
    add,
    remove,
    equip,
    unequip,
    get items() {
      return [...inventory.values()].map((item) => ({ ...item }));
    },
    get equipment() {
      return Object.fromEntries([...equipment].map(([slot, item]) => [slot, { ...item }]));
    },
    dispose() {
      unsubscribeAdd();
      unsubscribeRemove();
      unsubscribeEquip();
      unsubscribeUnequip();
      inventory.clear();
      equipment.clear();
    },
  };
}

export const SLOTS = Object.freeze({
  weapon: "Weapon",
  offhand: "Offhand",
  helmet: "Helmet",
  chest: "Chest",
  boots: "Boots",
  amulet: "Amulet",
});

const itemSlots = new Map([
  ["cinder", "weapon"],
  ["longbow", "weapon"],
  ["hook", "weapon"],
  ["gallows", "weapon"],
  ["hammer", "weapon"],
  ["tollknife", "weapon"],
  ["backbiter", "weapon"],
  ["dagger", "offhand"],
  ["ward", "offhand"],
  ["ram", "offhand"],
  ["aegis", "offhand"],
  ["hood", "helmet"],
  ["mantle", "chest"],
  ["surcoat", "chest"],
  ["boots", "boots"],
  ["spurs", "boots"],
  ["coal", "amulet"],
  ["rosary", "amulet"],
]);

export function slotOf(itemId) {
  return itemSlots.get(itemId) ?? null;
}

export function acquire(player, id) {
  player.items.push(id);
  const slot = slotOf(id);
  if (slot && player.equipment && player.equipment[slot] == null) {
    player.equipment[slot] = id;
  }
}

export function equip(player, id) {
  const slot = slotOf(id);
  if (!slot || !player.equipment || !player.items.includes(id)) return false;
  player.equipment[slot] = id;
  return true;
}

export function activeItems(player) {
  if (!player.equipment) return player.items.slice();
  return player.items.filter((id) => {
    const slot = slotOf(id);
    return slot === null || player.equipment[slot] === id;
  });
}

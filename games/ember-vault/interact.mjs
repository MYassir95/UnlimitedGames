import { ITEMS } from "./data.mjs";
import { TILE_SIZE, canUsePortal } from "./zone.mjs";

const REACH = 3;

/**
 * Everything the hero can use from where he stands, nearest first. The interact key takes the first one, the prompt
 * stands on it, and the buttons list them all, so the three can never disagree. A hero at 0 health reaches nothing.
 */
export function thingsInReach({ player, state, floor, shopPrice, lastFloor }) {
  if (!(player.hp > 0)) return [];
  const things = [];
  const add = (kind, cell, thing) => {
    const x = cell.x * TILE_SIZE, z = cell.y * TILE_SIZE, distance = Math.hypot(player.x - x, player.z - z);
    if (distance < REACH) things.push({ kind, x, z, distance, price: 0, detail: "", ...thing });
  };
  for (const kind of ["treasure", "shop"]) {
    const item = !state[kind].claimed && ITEMS.find((entry) => entry.id === state[kind].item);
    if (!item) continue;
    const price = kind === "shop" ? shopPrice : 0;
    add(kind, floor[kind], { action: `${kind === "shop" ? "Buy" : "Take"} ${item.name}`, detail: item.description, price, allowed: player.gold >= price });
  }
  if (canUsePortal(state, player, floor)) add("portal", floor.arena.center, { action: lastFloor ? "Complete descent" : "Enter portal", allowed: true });
  return things.sort((a, b) => a.distance - b.distance);
}

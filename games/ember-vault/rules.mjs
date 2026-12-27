import { createRng } from "../../template/src/procgen/index.js";
import { RUN_TREE, UNLOCK_RULES } from "./data.mjs";
import { BUILD_LIMIT } from "./meta-tree.mjs";
export { generateZone as generateFloor } from "./zone.mjs";

export function generateLegacyFloor({ seed, floor }) {
  const rng = createRng(seed);
  const rooms = [{ id: "0,0", x: 0, y: 0, type: "start", neighbors: [] }];
  const directions = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  while (rooms.length < 7) {
    const candidates = [];
    for (const room of rooms) {
      for (const [dx, dy] of directions) {
        const x = room.x + dx;
        const y = room.y + dy;
        if (Math.abs(x) > 3 || Math.abs(y) > 3 || rooms.some((other) => other.x === x && other.y === y)) continue;
        candidates.push({ x, y, parent: room });
      }
    }
    const { x, y, parent } = rng.pick(candidates);
    const room = { id: `${x},${y}`, x, y, type: "combat", neighbors: [parent.id] };
    parent.neighbors.push(room.id);
    rooms.push(room);
  }
  rooms[4].type = "treasure";
  rooms[5].type = "shop";
  rooms[6].type = "boss";
  return { floor, rooms };
}

/** Hardship nodes are free of the build limit. */
export const takesSlot = (node) => node.kind !== "hardship";

/** Nodes with `links` (the permanent tree) need any one neighbour; nodes with `requires` (the run tree) need them all. */
export function canBuyNode(tree, owned, id) {
  const node = tree.find((entry) => entry.id === id);
  if (!node || owned.includes(id)) return false;
  if (!node.links) return node.requires.every((dependency) => owned.includes(dependency));
  if (takesSlot(node) && tree.filter((entry) => owned.includes(entry.id) && takesSlot(entry)).length >= BUILD_LIMIT) return false;
  return Boolean(node.start) || node.links.some((neighbour) => owned.includes(neighbour));
}

export function applyEffects(base, entries) {
  const result = { ...base };
  for (const entry of entries) {
    for (const [key, value] of Object.entries(entry.effects)) result[key] = (result[key] ?? 0) + value;
  }
  return result;
}

export function runTreeFor(classId, subclass) {
  return RUN_TREE.filter((node) => (!node.classId || node.classId === classId) && (!node.subclass || subclass));
}

export function itemEffects(items) {
  return items.flatMap((item) => item.synergy && items.some((other) => other.id === item.synergy.with)
    ? [item, { effects: item.synergy.effects }] : [item]);
}

export function pickItem(items, rng, luck = 0) {
  if (!items.length) return undefined;
  const weights = { common: 6, uncommon: 3 * (1 + luck), rare: 1 + luck };
  const total = items.reduce((sum, item) => sum + weights[item.rarity ?? "common"], 0);
  let roll = rng.next() * total;
  for (const item of items) {
    roll -= weights[item.rarity ?? "common"];
    if (roll < 0) return item;
  }
  return items[items.length - 1];
}

export function unlocksFor(event, context, roll = Math.random) {
  return UNLOCK_RULES.filter((rule) => rule.event === event
    && (rule.floor === undefined || rule.floor === context.floor)
    && (rule.boss === undefined || rule.boss === context.boss)
    && (rule.chance === undefined || roll() < rule.chance))
    .map((rule) => rule.unlock.replace("{class}", context.classId ?? ""));
}

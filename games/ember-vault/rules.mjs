import { createRng } from "../../template/src/procgen/index.js";
import { UNLOCK_RULES } from "./data.mjs";

export function generateFloor({ seed, floor }) {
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

export function canBuyNode(tree, owned, id) {
  const node = tree.find((entry) => entry.id === id);
  return Boolean(node && !owned.includes(id) && node.requires.every((dependency) => owned.includes(dependency)));
}

export function applyEffects(base, entries) {
  const result = { ...base };
  for (const entry of entries) {
    for (const [key, value] of Object.entries(entry.effects)) result[key] = (result[key] ?? 0) + value;
  }
  return result;
}

export function unlocksFor(event, context, roll = Math.random) {
  return UNLOCK_RULES.filter((rule) => rule.event === event
    && (rule.floor === undefined || rule.floor === context.floor)
    && (rule.boss === undefined || rule.boss === context.boss)
    && (rule.chance === undefined || roll() < rule.chance))
    .map((rule) => rule.unlock.replace("{class}", context.classId ?? ""));
}

import { createRng } from "../../template/src/procgen/index.js";
import { RUN_TREE, UNLOCK_RULES } from "./data.mjs";
import { DROP } from "./loot-data.mjs";
import { SKILLS } from "./sim/skills.mjs";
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

export function canBuyNode(tree, owned, id) {
  const node = tree.find((entry) => entry.id === id);
  return Boolean(node && !owned.includes(id) && node.requires.every((dependency) => owned.includes(dependency))
    && !(node.exclusive && tree.some((other) => other.exclusive === node.exclusive && owned.includes(other.id))));
}

export function applyEffects(base, entries) {
  const result = { ...base };
  for (const entry of entries) {
    for (const [key, value] of Object.entries(entry.effects ?? {})) result[key] = (result[key] ?? 0) + value;
  }
  return result;
}

export function runTreeFor(classId, subclass) {
  return RUN_TREE.filter((node) => (!node.classId || node.classId === classId) && (!node.subclass || node.subclass === subclass)
    && (hasSkills(classId) || !needsSkills(node)));
}

/** The synergies that are complete. `ids` are everything owned: items, nodes, relic and class. */
export function activeSynergies(entries, ids) {
  const owned = new Set(ids);
  return entries.flatMap((entry) => (entry.synergies ?? []).filter(({ with: partner }) => owned.has(partner)));
}

export function itemEffects(items, ids = items.map((item) => item.id)) {
  return [...items, ...activeSynergies(items, ids)];
}

const hasSkills = (classId) => Object.keys(SKILLS[classId] ?? {}).some((slot) => slot !== "basic");
const skillTrigger = ({ on, do: action }) => ["skill", "lit", "pinned", "charge"].includes(on) || action === "focus" || action === "cooldowns";
/** Entries that only feed skills, or are only fed by them, do nothing for a class without any. */
export function needsSkills({ triggers = [], bonuses, effects, lastStand, variant }) {
  return Boolean(variant) || triggers.length > 0 && triggers.every(skillTrigger) && !bonuses && !effects && !lastStand;
}

/** What each class's skills set up on their own, once it has them. */
const CLASS_SETS_UP = { warden: ["stagger"], arcanist: [], ranger: ["root", "mark"] };
const HELD = ["root", "slow"];

/** Whether an item is worth offering: it suits the class, and a payoff has something in the build to pay off. */
export function suitsBuild(item, { classId, entries = [] }) {
  if (item.classes && !item.classes.includes(classId)) return false;
  if (needsSkills(item) && !hasSkills(classId)) return false;
  if (entries.some((entry) => entry.noHeal) && item.triggers?.length && item.triggers.every((trigger) => trigger.do === "heal")
    && !item.bonuses && !item.effects && !item.lastStand && !item.variant) return false;
  if (!item.needs) return true;
  const kinds = entries.flatMap(({ triggers = [] }) => triggers.flatMap(({ status, statuses = [] }) => [status, ...statuses]))
    .filter(Boolean).map(({ kind }) => kind);
  if (hasSkills(classId)) kinds.push(...CLASS_SETS_UP[classId] ?? []);
  return kinds.some((kind) => item.needs === "held" ? HELD.includes(kind) : item.needs === kind);
}

/** Rarer items come up a little more often further down, and a family already begun tends to continue. */
export function dropWeight(item, { floor = 1, families = [], luck = 0 } = {}) {
  const rarity = item.rarity ?? "common";
  return (DROP.weights[rarity] + DROP.deeper[rarity] * (floor - 1)) * (families.includes(item.family) ? DROP.family : 1) * (rarity === "common" ? 1 : 1 + luck);
}

export function pickItem(items, rng, context) {
  if (!items.length) return undefined;
  const weights = items.map((item) => dropWeight(item, context));
  let roll = rng.next() * weights.reduce((sum, weight) => sum + weight, 0);
  return items.find((item, i) => (roll -= weights[i]) < 0) ?? items[items.length - 1];
}

export function unlocksFor(event, context, roll = Math.random) {
  return UNLOCK_RULES.filter((rule) => rule.event === event
    && (rule.floor === undefined || rule.floor === context.floor)
    && (rule.boss === undefined || rule.boss === context.boss)
    && (rule.deed === undefined || (rule.deed === context.deed && context.count >= rule.count))
    && (rule.chance === undefined || roll() < rule.chance))
    .map((rule) => rule.unlock.replace("{class}", context.classId ?? ""));
}

import { BUILD_LIMIT, LEGACY_META_TREE, META_TREE } from "./data.mjs";

/**
 * What lasts between runs: buying and returning nodes of the web, and what a run pays. `meta` is the template's meta
 * progression. Nodes change hands only between runs.
 */
const PREFIX = "meta:";
const byId = new Map(META_TREE.map((node) => [node.id, node]));
const holds = (meta) => ({ id }) => meta.isUnlocked(PREFIX + id);

export const ownedNodes = (meta) => META_TREE.filter(holds(meta));
/** Upgrades from the tree before the web. A run that was under way still counts on them. */
export const legacyNodes = (meta) => LEGACY_META_TREE.filter(holds(meta));

const takesPlace = (node) => node.kind !== "hardship";
export const placesUsed = (owned) => owned.filter(takesPlace).length;

/** Whether a node can be bought as far as the web is concerned: next to an owned one or a start, with a place left. */
export function isOpen(owned, node) {
  const ids = new Set(owned.map(({ id }) => id));
  return !ids.has(node.id) && Boolean(node.start || node.links.some((id) => ids.has(id))) && (!takesPlace(node) || placesUsed(owned) < BUILD_LIMIT);
}

/** The owned nodes that still reach an owned start. */
function connected(owned) {
  const kept = new Set(owned.map(({ id }) => id)), reached = new Set(owned.filter(({ start }) => start).map(({ id }) => id));
  // A set hands out what is added while it is walked.
  for (const id of reached) for (const next of byId.get(id).links) if (kept.has(next)) reached.add(next);
  return reached;
}

/** Whether nodes could be owned together: none stranded, and not more than the web holds. */
export const isWhole = (owned) => connected(owned).size === owned.length && placesUsed(owned) <= BUILD_LIMIT;

/** A node can go back while every other one still reaches an owned start without it. */
export function canReturn(owned, node) {
  const rest = owned.filter((other) => other !== node);
  return rest.length < owned.length && connected(rest).size === rest.length;
}

export function buyNode(meta, { id }) {
  const node = byId.get(id);
  if (!node || !isOpen(ownedNodes(meta), node) || !meta.spend("embers", node.cost, "meta-upgrade")) return false;
  meta.unlock(PREFIX + node.id);
  return true;
}

/** Everything goes back for its full price. Returns the embers. */
function giveBack(meta, nodes) {
  if (!nodes.length) return 0;
  const gone = new Set(nodes.map(({ id }) => PREFIX + id)), saved = meta.serialize(), embers = nodes.reduce((sum, { cost }) => sum + cost, 0);
  meta.restore({ ...saved, unlocks: saved.unlocks.filter((id) => !gone.has(id)) });
  meta.grant("embers", embers, "meta-return");
  return embers;
}
export const returnNode = (meta, { id }) => canReturn(ownedNodes(meta), byId.get(id)) ? giveBack(meta, [byId.get(id)]) : 0;
export const returnAll = (meta) => giveBack(meta, ownedNodes(meta));

/**
 * Exchanges what no longer has a place for its price: the tree before the web, and nodes that a change to the web has cut
 * off or that are more than it holds. Safe to repeat.
 */
export function settle(meta) {
  const owned = ownedNodes(meta), reached = connected(owned), old = legacyNodes(meta);
  if (placesUsed(owned) > BUILD_LIMIT) return giveBack(meta, [...old, ...owned]);
  return giveBack(meta, [...old, ...owned.filter(({ id }) => !reached.has(id))]);
}

/** For a run that was seen through, however far it got. */
const FINISHED = 3;
/** For each floor behind the hero, and again for its guardian. */
const PER_FLOOR = 3, PER_GUARDIAN = 3;
/**
 * Embers for a run. Hardships multiply only what comes after the first guardian, so falling early on purpose earns nothing
 * more, and one that is given up earns nothing for itself.
 */
export function runEmbers({ floor, guardians, multiplier, abandoned = false, beforeOath }) {
  const earned = (floor - 1) * PER_FLOOR + guardians * PER_GUARDIAN;
  // Only the oath bonus skips earlier floors. Keep all other bonuses and round once at payout.
  const excluded = beforeOath ? beforeOath.floors * (PER_FLOOR + PER_GUARDIAN) * beforeOath.bonus : 0;
  return (abandoned ? 0 : FINISHED) + Math.floor(earned * multiplier - excluded + 1e-9);
}

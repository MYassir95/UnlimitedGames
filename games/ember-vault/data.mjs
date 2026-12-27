import { EXTRA_ITEMS, EXTRA_META_NODES, EXTRA_RUN_NODES } from "./progression-data.mjs";

export const CLASSES = [
  { id: "warden", name: "Warden", health: 120, damage: 18, range: 2.2, speed: 4, color: "#77b7cc", subclass: "Bastion", subclassBonus: { health: 20 } },
  { id: "arcanist", name: "Arcanist", health: 85, damage: 24, range: 4.5, speed: 4, color: "#c5a5ef", subclass: "Pyre", subclassBonus: { damage: 5 } },
  { id: "ranger", name: "Ranger", health: 95, damage: 17, range: 5.5, speed: 4.6, color: "#9ccf85", subclass: "Stalker", subclassBonus: { speed: 0.5 } },
];

export const RUN_TREE = [
  { id: "force", name: "Force", description: "+5 damage", requires: [], x: 1, y: 0, effects: { damage: 5 } },
  { id: "vigor", name: "Vigor", description: "+25 health", requires: ["force"], x: 0, y: 1, effects: { health: 25 } },
  { id: "reach", name: "Reach", description: "+1 range", requires: ["force"], x: 2, y: 1, effects: { range: 1 } },
  { id: "fury", name: "Fury", description: "+8 damage", requires: ["vigor"], x: 0, y: 2, effects: { damage: 8 } },
  { id: "haste", name: "Haste", description: "+0.8 speed", requires: ["reach"], x: 2, y: 2, effects: { speed: 0.8 } },
  ...EXTRA_RUN_NODES,
];

export const META_TREE = [
  { id: "kindle", name: "Kindle", description: "+10 health", cost: 2, requires: [], x: 1, y: 0, effects: { health: 10 } },
  { id: "edge", name: "Edge", description: "+3 damage", cost: 3, requires: ["kindle"], x: 0, y: 1, effects: { damage: 3 } },
  { id: "ordeal", name: "Ordeal", description: "Enemies +35% health and damage; +50% embers", cost: 3, requires: ["kindle"], x: 2, y: 1, kind: "hardship", effects: { enemyMultiplier: 0.35, rewardMultiplier: 0.5 } },
  { id: "crucible", name: "Crucible", description: "Enemies +35% health and damage; +50% embers", cost: 5, requires: ["ordeal"], x: 2, y: 2, kind: "hardship", effects: { enemyMultiplier: 0.35, rewardMultiplier: 0.5 } },
  ...EXTRA_META_NODES,
];

/** Named parts of the permanent tree: `id`, `name`, `x`, `y` and `color`. Nodes point to one with `region`. */
export const REGIONS = [];

export const ITEMS = [
  { id: "cinder", name: "Cinder Blade", description: "+6 damage", effects: { damage: 6 } },
  { id: "heart", name: "Ashen Heart", description: "+30 health", effects: { health: 30 } },
  { id: "boots", name: "Pilgrim Boots", description: "+0.7 speed", effects: { speed: 0.7 } },
  { id: "fang", name: "Guardian Fang", description: "+10 damage", effects: { damage: 10 }, unlock: "item:fang" },
  ...EXTRA_ITEMS,
];

export const RELICS = [
  { id: "relic:ember", name: "Ember Sigil", description: "+8 damage at the start of a run", effects: { damage: 8 } },
];

export const BOSSES = [
  { id: "gatekeeper", name: "The Gatekeeper", health: 1100, damage: 10, speed: 1.15, xp: 30, color: "#d67f53" },
  { id: "hollow-king", name: "Hollow King", health: 1400, damage: 13, speed: 1.3, xp: 40, color: "#d25d78" },
  { id: "vault-heart", name: "Vault Heart", health: 1700, damage: 16, speed: 1.45, xp: 50, color: "#d99bdb" },
];

export const UNLOCK_RULES = [
  { event: "boss", boss: "gatekeeper", unlock: "item:fang" },
  { event: "boss", boss: "hollow-king", unlock: "item:ward" },
  { event: "floor", floor: 1, unlock: "subclass:{class}" },
  { event: "completion", chance: 0.5, unlock: "relic:ember" },
  { event: "victory", unlock: "floor:3" },
];

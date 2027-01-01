export { RUN_TREE } from "./progression-data.mjs";
export { BUILD_LIMIT, LEGACY_META_TREE, META_TREE, REGIONS } from "./web-data.mjs";
export { ITEMS, OATHS, RELICS } from "./loot-data.mjs";

export const CLASSES = [
  { id: "warden", name: "Warden", health: 120, damage: 18, range: 2.2, speed: 4, shield: true, color: "#77b7cc", subclass: "Bastion", subclassBonus: { health: 10 },
    alternate: { name: "Vanguard", effects: { damage: 2 } } },
  { id: "arcanist", name: "Arcanist", health: 85, damage: 21, range: 4.5, speed: 4, color: "#c5a5ef", subclass: "Pyre", subclassBonus: { damage: 2 },
    alternate: { name: "Riftweaver", effects: { range: 0.5 } } },
  { id: "ranger", name: "Ranger", health: 95, damage: 17, range: 5.5, speed: 4.6, color: "#9ccf85", subclass: "Stalker", subclassBonus: { speed: 0.5 },
    alternate: { name: "Trapper", effects: { speed: 0.3 } } },
];

export const BOSSES = [
  { id: "gatekeeper", name: "The Gatekeeper", health: 1180, damage: 10, speed: 1.15, xp: 30, color: "#d67f53" },
  { id: "hollow-king", name: "The Hollow King", health: 1600, damage: 13, speed: 1.3, xp: 40, color: "#d25d78" },
  { id: "vault-heart", name: "The Vault Heart", health: 2000, damage: 16, speed: 1.45, xp: 50, color: "#d99bdb" },
];

/**
 * `boss`, `floor`, `completion` (any run that ends) and `victory` happen once. A `deed` is counted in session.mjs, and its
 * rule holds from `count` on: see DEEDS there.
 */
export const UNLOCK_RULES = [
  { event: "boss", boss: "gatekeeper", unlock: "item:fang" },
  { event: "boss", boss: "hollow-king", unlock: "item:ward" },
  { event: "boss", boss: "vault-heart", unlock: "relic:anvil" },
  { event: "floor", floor: 1, unlock: "subclass:{class}" },
  { event: "completion", chance: 0.5, unlock: "relic:ember" },
  { event: "victory", unlock: "floor:3" },
  { event: "deed", deed: "evades", count: 25, unlock: "relic:hourglass" },
  { event: "deed", deed: "evades", count: 40, unlock: "relic:knot" },
  { event: "deed", deed: "purse", count: 100, unlock: "relic:purse" },
  { event: "deed", deed: "untouched", count: 1, unlock: "relic:feather" },
  { event: "deed", deed: "falls", count: 3, unlock: "relic:nail" },
  { event: "deed", deed: "ordeals", count: 1, unlock: "relic:shroud" },
  { event: "deed", deed: "level", count: 6, unlock: "relic:primer" },
  { event: "deed", deed: "flurry", count: 3, seconds: 2, unlock: "relic:jaw" },
];

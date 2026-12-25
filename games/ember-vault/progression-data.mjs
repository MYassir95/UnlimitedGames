// Existing node IDs remain stable so checkpointed runs and purchases still load.
export const EXTRA_RUN_NODES = [
  { id: "bulwark", name: "Bulwark", description: "+18 health", requires: ["vigor"], x: -1, y: 2, effects: { health: 18 } },
  { id: "fortitude", name: "Fortitude", description: "+25 health, +2 damage", requires: ["bulwark"], x: -1, y: 3, kind: "notable", effects: { health: 25, damage: 2 } },
  { id: "iron-oath", name: "Iron Oath", description: "+55 health, -5 damage", requires: ["fortitude"], x: -1, y: 4, kind: "keystone", effects: { health: 55, damage: -5 } },
  { id: "precision", name: "Precision", description: "+4 damage, +0.3 range", requires: ["reach"], x: 3, y: 2, effects: { damage: 4, range: 0.3 } },
  { id: "pursuit", name: "Pursuit", description: "+0.4 speed, +0.4 range", requires: ["precision"], x: 3, y: 3, kind: "notable", effects: { speed: 0.4, range: 0.4 } },
  { id: "glass-cannon", name: "Glass Cannon", description: "+15 damage, -25 health", requires: ["pursuit"], x: 3, y: 4, kind: "keystone", effects: { damage: 15, health: -25 } },
  { id: "onslaught", name: "Onslaught", description: "+6 damage", requires: ["fury"], x: 0, y: 3, kind: "notable", effects: { damage: 6 } },
  { id: "swift-strikes", name: "Swift Strikes", description: "+5 damage, +0.3 speed", requires: ["haste"], x: 2, y: 3, kind: "notable", effects: { damage: 5, speed: 0.3 } },
  { id: "warden-guard", name: "Shield Training", description: "+20 health", requires: ["vigor"], x: -2, y: 1, classId: "warden", effects: { health: 20 } },
  { id: "warden-riposte", name: "Riposte", description: "+5 damage, +10 health", requires: ["warden-guard"], x: -2, y: 3, classId: "warden", kind: "notable", effects: { damage: 5, health: 10 } },
  { id: "warden-bastion", name: "Bastion's Resolve", description: "+40 health, -0.3 speed", requires: ["warden-guard"], x: -2, y: 2, classId: "warden", subclass: true, kind: "keystone", effects: { health: 40, speed: -0.3 } },
  { id: "arcanist-spark", name: "Spark", description: "+5 damage", requires: ["reach"], x: 4, y: 1, classId: "arcanist", effects: { damage: 5 } },
  { id: "arcanist-flare", name: "Flare", description: "+4 damage, +0.4 range", requires: ["arcanist-spark"], x: 4, y: 3, classId: "arcanist", kind: "notable", effects: { damage: 4, range: 0.4 } },
  { id: "arcanist-pyre", name: "Pyre's Price", description: "+14 damage, -15 health", requires: ["arcanist-spark"], x: 4, y: 2, classId: "arcanist", subclass: true, kind: "keystone", effects: { damage: 14, health: -15 } },
  { id: "ranger-trail", name: "Trailcraft", description: "+0.5 speed", requires: ["reach"], x: 4, y: 1, classId: "ranger", effects: { speed: 0.5 } },
  { id: "ranger-volley", name: "Volley", description: "+5 damage, +0.3 range", requires: ["ranger-trail"], x: 4, y: 3, classId: "ranger", kind: "notable", effects: { damage: 5, range: 0.3 } },
  { id: "ranger-stalker", name: "Stalker's Reach", description: "+1.2 range, +5 damage, -10 health", requires: ["ranger-trail"], x: 4, y: 2, classId: "ranger", subclass: true, kind: "keystone", effects: { range: 1.2, damage: 5, health: -10 } },
];

export const EXTRA_META_NODES = [
  { id: "vessel", name: "Vessel", description: "+15 health", cost: 4, requires: ["edge"], x: -1, y: 2, effects: { health: 15 } },
  { id: "mastery", name: "Mastery", description: "+5 damage", cost: 6, requires: ["vessel"], x: -1, y: 3, kind: "notable", effects: { damage: 5 } },
  { id: "wayfarer", name: "Wayfarer", description: "+0.35 speed", cost: 4, requires: ["edge"], x: 0, y: 2, effects: { speed: 0.35 } },
  { id: "long-view", name: "Long View", description: "+0.5 range", cost: 6, requires: ["wayfarer"], x: 0, y: 3, effects: { range: 0.5 } },
  { id: "gauntlet", name: "Gauntlet", description: "Enemies +25% health and damage; +40% embers", cost: 7, requires: ["crucible"], x: 2, y: 3, kind: "hardship", effects: { enemyMultiplier: 0.25, rewardMultiplier: 0.4 } },
  { id: "abyss", name: "Abyss", description: "Enemies +35% health and damage; +60% embers", cost: 10, requires: ["gauntlet"], x: 2, y: 4, kind: "hardship", effects: { enemyMultiplier: 0.35, rewardMultiplier: 0.6 } },
];

export const EXTRA_ITEMS = [
  { id: "coal", name: "Coal Charm", description: "+3 damage; with Ashen Heart: +5 damage", rarity: "common", effects: { damage: 3 }, synergy: { with: "heart", effects: { damage: 5 } } },
  { id: "mantle", name: "Ember Mantle", description: "+15 health, +2 damage", rarity: "common", effects: { health: 15, damage: 2 } },
  { id: "longbow", name: "Hollow Longbow", description: "+0.8 range, +3 damage", rarity: "uncommon", effects: { range: 0.8, damage: 3 } },
  { id: "stride", name: "Windstep", description: "+0.4 speed; with Pilgrim Boots: +5 damage", rarity: "uncommon", effects: { speed: 0.4 }, synergy: { with: "boots", effects: { damage: 5 } } },
  { id: "bloodstone", name: "Bloodstone", description: "+12 damage, -15 health", rarity: "rare", effects: { damage: 12, health: -15 } },
  { id: "ward", name: "Guardian Ward", description: "+35 health, +0.4 range", rarity: "rare", effects: { health: 35, range: 0.4 }, unlock: "item:ward" },
];

import { burn, haste, mark, root, slow, stagger } from "./loot-data.mjs";

/**
 * The two passive trees, as data. Entries use the fields explained in loot-data.mjs, and `describe.mjs` writes their text.
 * Node ids are saved in runs and as permanent purchases, so they never change or disappear.
 *
 * `x` runs left to right and `y` downward. The shared part of the run tree grows down from the root in three branches:
 * stand your ground, strike, and move. Each class branch grows up from it. Rows -2 to -4 beside the class branch
 * (x of 2 or more either side) are kept free for the nodes that will alter skills.
 * Only one node of an `exclusive` group can be owned at a time.
 */
export const RUN_TREE = [
  { id: "force", name: "Force", requires: [], x: 0, y: 0, effects: { damageShare: 0.05 } },

  // Stand your ground.
  { id: "vigor", name: "Vigor", requires: ["force"], x: -2, y: 1, effects: { healthShare: 0.04 },
    triggers: [{ on: "kill", cooldown: 1, do: "heal", amount: 1 }] },
  { id: "bulwark", name: "Bulwark", requires: ["vigor"], x: -3, y: 2,
    triggers: [{ on: "evade", cooldown: 3, do: "ward", share: 0.06, duration: 4 }] },
  { id: "fortitude", name: "Fortitude", requires: ["bulwark"], x: -3, y: 3, kind: "notable",
    triggers: [{ on: "stagger", cooldown: 5, do: "heal", amount: 4 }] },
  { id: "iron-oath", name: "Iron Oath", requires: ["fortitude"], x: -3, y: 4, kind: "keystone", exclusive: "oath",
    triggers: [{ on: "hit", do: "status", status: stagger(3) }], effects: { healthShare: 0.3, damageShare: -0.25 } },
  { id: "sunder", name: "Sunder", requires: ["vigor"], x: -2, y: 2,
    triggers: [{ on: "evade", do: "empower", damage: 0.3, duration: 3 }, { on: "evade", do: "status", status: stagger(12) }] },
  { id: "aftershock", name: "Aftershock", requires: ["sunder"], x: -2, y: 3, kind: "notable",
    triggers: [{ on: "stagger", cooldown: 1, do: "area", kind: "shockwave", radius: 3.5, share: 0.8 }] },

  // Strike. The three edges begin three different builds.
  { id: "fury", name: "Fury", requires: ["force"], x: 0, y: 1, triggers: [{ on: "kill", do: "empower", damage: 0.4, duration: 4 }] },
  { id: "kindling", name: "Burning Edge", requires: ["fury"], x: -1, y: 2, exclusive: "edge",
    triggers: [{ on: "hit", every: 3, do: "status", status: burn(0.2, 3) }] },
  { id: "wildfire", name: "Wildfire", requires: ["kindling"], x: -1, y: 3, kind: "notable",
    triggers: [{ on: "kill", against: "burn", do: "status", status: burn(0.35, 3), radius: 4 }] },
  { id: "splinters", name: "Brittle Edge", requires: ["fury"], x: 0, y: 2, exclusive: "edge",
    triggers: [{ on: "kill", do: "shards", like: "shot", count: 2, share: 0.5, range: 5 }] },
  { id: "onslaught", name: "Onslaught", requires: ["splinters"], x: 0, y: 3, kind: "notable",
    triggers: [{ on: "kill", do: "status", status: haste(1.25, 2), target: "hero" }],
    bonuses: [{ when: "crowd", radius: 4, damage: 0.08, most: 0.24 }] },
  { id: "barbs", name: "Barbed Edge", requires: ["fury"], x: 1, y: 2, exclusive: "edge",
    triggers: [{ on: "hit", every: 4, do: "status", status: slow(1.5, 0.6) }] },
  { id: "cull", name: "Cull the Weak", requires: ["barbs"], x: 1, y: 3, kind: "notable",
    bonuses: [{ when: "wounded", below: 0.35, damage: 0.25 }] },

  // Move.
  { id: "reach", name: "Reach", requires: ["force"], x: 2, y: 1, effects: { range: 0.5 } },
  { id: "haste", name: "Haste", requires: ["reach"], x: 2, y: 2, effects: { speed: 0.3 },
    triggers: [{ on: "evade", do: "status", status: haste(1.3, 2.5), target: "hero" }] },
  { id: "swift-strikes", name: "Swift Strikes", requires: ["haste"], x: 2, y: 3, kind: "notable",
    triggers: [{ on: "dodge", do: "empower", damage: 0.35, duration: 1.5 }] },
  { id: "precision", name: "Precision", requires: ["reach"], x: 3, y: 2, bonuses: [{ when: "fresh", damage: 0.5 }] },
  { id: "pursuit", name: "Pursuit", requires: ["precision"], x: 3, y: 3, kind: "notable",
    triggers: [{ on: "evade", do: "status", status: mark(1.25, 4) }] },
  { id: "glass-cannon", name: "Glass Cannon", requires: ["pursuit"], x: 3, y: 4, kind: "keystone", exclusive: "oath",
    effects: { damageShare: 0.4 }, taken: 0.5 },

  // Warden: the wall that answers.
  { id: "warden-guard", name: "Shield Training", requires: ["force"], x: 0, y: -1, classId: "warden",
    triggers: [{ on: "evade", do: "status", status: stagger(20) }] },
  { id: "warden-bastion", name: "Bastion's Resolve", requires: ["warden-guard"], x: 0, y: -2, classId: "warden", subclass: true, kind: "keystone", exclusive: "oath",
    triggers: [{ on: "evade", cooldown: 3, do: "ward", share: 0.12, duration: 5 }], effects: { healthShare: 0.15, damageShare: -0.15, speed: -0.3 } },
  { id: "warden-riposte", name: "Riposte", requires: ["warden-guard"], x: -1, y: -2, classId: "warden", kind: "notable",
    triggers: [{ on: "evade", do: "empower", damage: 0.8, duration: 2.5 }] },
  { id: "warden-reprisal", name: "Ringing Steel", requires: ["warden-riposte"], x: -1, y: -3, classId: "warden", kind: "notable",
    triggers: [{ on: "evade", cooldown: 2, do: "area", kind: "shockwave", radius: 3, share: 0.7, statuses: [slow(2)] }] },
  { id: "warden-weight", name: "Weight of Iron", requires: ["warden-guard"], x: 1, y: -2, classId: "warden", kind: "notable",
    bonuses: [{ when: "staggered", damage: 0.35 }] },
  { id: "warden-break", name: "Break the Line", requires: ["warden-weight"], x: 1, y: -3, classId: "warden", kind: "notable",
    triggers: [{ on: "kill", do: "status", status: stagger(15), radius: 3.5 }] },

  // Arcanist: fire that spreads, and a body that is never where it was.
  { id: "arcanist-spark", name: "Spark", requires: ["force"], x: 0, y: -1, classId: "arcanist",
    triggers: [{ on: "kill", do: "area", kind: "fire-burst", radius: 2.4, share: 0.6, statuses: [burn(0.25, 3)] }] },
  { id: "arcanist-pyre", name: "Pyre's Price", requires: ["arcanist-spark"], x: 0, y: -2, classId: "arcanist", subclass: true, kind: "keystone", exclusive: "oath",
    bonuses: [{ when: "burning", damage: 0.4 }], effects: { healthShare: -0.25 } },
  { id: "arcanist-flare", name: "Flare", requires: ["arcanist-spark"], x: -1, y: -2, classId: "arcanist", kind: "notable",
    triggers: [{ on: "evade", do: "status", status: burn(0.6, 3) }] },
  { id: "arcanist-conflagration", name: "Conflagration", requires: ["arcanist-flare"], x: -1, y: -3, classId: "arcanist", kind: "notable",
    triggers: [{ on: "skill", cooldown: 2, do: "area", at: "burning", within: 9, most: 5, kind: "fire-burst", radius: 1.8, share: 0.6 }] },
  { id: "arcanist-afterimage", name: "Afterimage", requires: ["arcanist-spark"], x: 1, y: -2, classId: "arcanist", kind: "notable",
    triggers: [{ on: "dodge", cooldown: 2, do: "area", kind: "shade", radius: 2.6, share: 0.7, delay: 0.6 }] },
  { id: "arcanist-clarity", name: "Cold Clarity", requires: ["arcanist-afterimage"], x: 1, y: -3, classId: "arcanist", kind: "notable",
    triggers: [{ on: "evade", do: "cooldowns", seconds: 1 }, { on: "evade", do: "focus", amount: 8 }] },

  // Ranger: choose the quarry, pin it, never be caught.
  { id: "ranger-trail", name: "Trailcraft", requires: ["force"], x: 0, y: -1, classId: "ranger", effects: { speed: 0.2 },
    triggers: [{ on: "dodge", do: "status", status: slow(2, 0.6), radius: 3 }] },
  { id: "ranger-stalker", name: "Stalker's Reach", requires: ["ranger-trail"], x: 0, y: -2, classId: "ranger", subclass: true, kind: "keystone", exclusive: "oath",
    bonuses: [{ when: "hunted", damage: 0.4 }, { when: "unhunted", damage: -0.2 }] },
  { id: "ranger-volley", name: "Volley", requires: ["ranger-trail"], x: -1, y: -2, classId: "ranger", kind: "notable",
    triggers: [{ on: "hit", every: 3, do: "shards", like: "shot", count: 2, share: 0.5, range: 6 }] },
  { id: "ranger-longshot", name: "Long Shot", requires: ["ranger-volley"], x: -1, y: -3, classId: "ranger", kind: "notable",
    bonuses: [{ when: "far", from: 4, damage: 0.2 }] },
  { id: "ranger-quarry", name: "Quarry", requires: ["ranger-trail"], x: 1, y: -2, classId: "ranger", kind: "notable",
    triggers: [{ on: "evade", do: "status", status: mark(1.25, 4) }] },
  { id: "ranger-snare", name: "Snaring Step", requires: ["ranger-quarry"], x: 1, y: -3, classId: "ranger", kind: "notable",
    triggers: [{ on: "dodge", cooldown: 5, do: "status", status: root(1.2), radius: 2.8 }] },
];

export const META_TREE = [
  { id: "kindle", name: "Kindle", cost: 2, requires: [], x: 0, y: 0, triggers: [{ on: "evade", cooldown: 1, perZone: 5, do: "heal", amount: 3 }] },
  // Better answers, not bigger numbers.
  { id: "edge", name: "Edge", cost: 3, requires: ["kindle"], x: -2, y: 1, triggers: [{ on: "evade", do: "empower", damage: 0.25, duration: 3 }] },
  { id: "vessel", name: "Vessel", cost: 4, requires: ["edge"], x: -3, y: 2, triggers: [{ on: "enter", do: "heal", amount: 25, perZone: 1 }] },
  { id: "mastery", name: "Mastery", cost: 6, requires: ["vessel"], x: -3, y: 3, kind: "notable", start: { points: 1 } },
  { id: "wayfarer", name: "Wayfarer", cost: 4, requires: ["edge"], x: -2, y: 2, effects: { speed: 0.3 } },
  { id: "long-view", name: "Long View", cost: 6, requires: ["wayfarer"], x: -2, y: 3, kind: "notable", sight: true },
  // More to find, and gold to find it with.
  { id: "provisions", name: "Provisions", cost: 2, requires: ["kindle"], x: 0, y: 1, start: { gold: 15 } },
  { id: "reliquary", name: "Black Reliquary", cost: 4, requires: ["provisions"], x: -1, y: 2, kind: "notable" },
  { id: "tollhouse", name: "The Toll House", cost: 4, requires: ["provisions"], x: 0, y: 2, kind: "notable" },
  { id: "old-debts", name: "Old Debts", cost: 6, requires: ["tollhouse"], x: 0, y: 3, kind: "notable", stash: { share: 0.25, limit: 30 } },
  // Harder runs for more embers.
  { id: "ordeal", name: "Ordeal", cost: 3, requires: ["kindle"], x: 2, y: 1, kind: "hardship", effects: { enemyMultiplier: 0.35, rewardMultiplier: 0.5 } },
  { id: "crucible", name: "Crucible", cost: 5, requires: ["ordeal"], x: 2, y: 2, kind: "hardship", effects: { enemyMultiplier: 0.35, rewardMultiplier: 0.5 } },
  { id: "gauntlet", name: "Gauntlet", cost: 7, requires: ["crucible"], x: 2, y: 3, kind: "hardship", effects: { enemyMultiplier: 0.25, rewardMultiplier: 0.4 } },
  { id: "abyss", name: "Abyss", cost: 10, requires: ["gauntlet"], x: 2, y: 4, kind: "hardship", effects: { enemyMultiplier: 0.35, rewardMultiplier: 0.6 } },
  { id: "lean-years", name: "Lean Years", cost: 4, requires: ["ordeal"], x: 3, y: 2, kind: "hardship", effects: { choices: -1, rewardMultiplier: 0.3 } },
  { id: "tithe", name: "Tithe", cost: 5, requires: ["lean-years"], x: 3, y: 3, kind: "hardship", effects: { prices: 0.4, rewardMultiplier: 0.3 } },
];

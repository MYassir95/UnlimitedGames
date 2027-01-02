/**
 * Items, relics and oaths, as data. `describe.mjs` writes their text from these numbers, so none is repeated here.
 *
 * - `effects` change stats. `healthShare` and `damageShare` are fractions of the class's own.
 * - `triggers` answer an event with an action from sim/trigger-actions.mjs. `share` is a fraction of the hero's damage.
 * - `bonuses` and `lastStand` change damage while it is dealt or taken: see sim/bonuses.mjs. `taken` makes every blow hurt
 *   more, and `goldLoss` makes a wound cost a share of the purse.
 * - `synergies` add any of these while `with` is also owned: an item, node, relic or class id.
 * - `skill` and `variant` change numbers of one of the class's skills: see sim/skills.mjs.
 * - `classes` limits who is offered an item. `needs` holds a payoff back until something in the build can set it up.
 *
 * Power that works without dodging stays small on purpose. tools/builds.mjs searches for builds that win by trading
 * blows, and balance.test.mjs makes sure that none does.
 */
export const RARITIES = ["common", "uncommon", "rare"];

/** Gold earned against prices, in one place. DESIGN.md gives the reasoning. */
export const ECONOMY = {
  gold: { enemy: 3, elite: 12, boss: 20 },
  prices: { common: 25, uncommon: 40, rare: 60 },
  /** Share added to every price for each floor below the first. */
  deeper: 0.2,
};

/** Relative weights on the first floor, what each further floor adds, and the pull of a family already started. */
export const DROP = {
  weights: { common: 6, uncommon: 3, rare: 1 },
  deeper: { common: -0.8, uncommon: 0.3, rare: 0.5 },
  family: 1.6,
};

/** How long an enemy is helpless once its stagger meter is full, whatever filled it. */
export const STAGGER_TIME = 1;

export const burn = (share, duration) => ({ kind: "burn", share, duration });
export const slow = (duration, factor = 0.5) => ({ kind: "slow", factor, duration });
export const root = (duration) => ({ kind: "root", duration });
export const stagger = (power) => ({ kind: "stagger", power, duration: STAGGER_TIME });
export const mark = (factor, duration) => ({ kind: "mark", factor, duration });
export const haste = (factor, duration) => ({ kind: "haste", factor, duration });

export const ITEMS = [
  // Fire: set one enemy alight and let it spread.
  { id: "cinder", name: "Cinder Blade", rarity: "common", family: "fire",
    triggers: [{ on: "hit", every: 4, do: "status", status: burn(0.2, 3) }],
    synergies: [{ with: "arcanist-pyre", triggers: [{ on: "kill", against: "burn", do: "heal", amount: 3, cooldown: 1 }] }] },
  { id: "coal", name: "Coal Charm", rarity: "common", family: "fire",
    triggers: [{ on: "kill", do: "status", status: burn(0.3, 3), radius: 4, nearest: 1 }],
    synergies: [{ with: "heart", triggers: [{ on: "kill", do: "heal", amount: 2, cooldown: 1 }] }] },
  { id: "mantle", name: "Scorched Mantle", rarity: "uncommon", family: "fire",
    triggers: [{ on: "dodge", cooldown: 2, do: "area", kind: "burning-ground", radius: 1.5, share: 0.15, interval: 0.5, duration: 2.5 }],
    synergies: [{ with: "bramble", bonuses: [{ when: "held", damage: 0.15 }] }] },
  { id: "pitch", name: "Pitch Flask", rarity: "rare", family: "fire", needs: "burn", unlock: "meta:reliquary",
    triggers: [{ on: "kill", against: "burn", do: "area", kind: "fire-burst", radius: 2.6, share: 0.8, delay: 0.4, statuses: [burn(0.3, 3)] }] },
  { id: "kiln", name: "Kiln Glass", rarity: "rare", family: "fire", classes: ["arcanist"],
    triggers: [{ on: "lit", do: "area", kind: "burning-ground", radius: 2.4, share: 0.2, interval: 0.5, duration: 4 }] },

  // Splinter: every kill reaches further than the enemy it fell on.
  { id: "longbow", name: "Hollow Longbow", rarity: "uncommon", family: "splinter", classes: ["arcanist", "ranger"], effects: { range: 0.6 },
    triggers: [{ on: "kill", do: "shards", like: "shot", count: 2, share: 0.6, range: 6 }],
    synergies: [{ with: "ranger-volley", triggers: [{ on: "kill", do: "shards", like: "shot", count: 2, share: 0.4, range: 6 }] }] },
  { id: "quiver", name: "Split Shafts", rarity: "common", family: "splinter", classes: ["arcanist", "ranger"],
    triggers: [{ on: "hit", every: 4, do: "shards", like: "shot", count: 3, share: 0.5, range: 6 }] },
  { id: "hook", name: "Butcher's Hook", rarity: "common", family: "splinter", classes: ["warden"],
    triggers: [{ on: "kill", do: "area", kind: "shockwave", radius: 2.6, share: 0.6 }],
    synergies: [{ with: "bell", triggers: [{ on: "kill", do: "status", status: slow(2), radius: 2.6 }] }] },
  { id: "rosary", name: "Glass Rosary", rarity: "rare", family: "splinter",
    triggers: [{ on: "dodge", cooldown: 1.6, do: "shards", around: true, count: 6, share: 0.35, range: 4.5 }],
    synergies: [{ with: "mirror", triggers: [{ on: "evade", do: "shards", around: true, count: 6, share: 0.35, range: 4.5 }] }] },
  { id: "bodkin", name: "Long Bodkin", rarity: "uncommon", family: "splinter", classes: ["ranger"], skill: "skill1", variant: { pierce: 3 },
    synergies: [{ with: "piton", skill: "skill1", variant: { drive: 4.5 } }] },

  // Snare: hold them, then punish them for standing still.
  { id: "boots", name: "Pilgrim Boots", rarity: "common", family: "snare", effects: { speed: 0.3 },
    triggers: [{ on: "dodge", do: "status", status: slow(2), radius: 2.5 }] },
  { id: "bramble", name: "Bramble Cuff", rarity: "uncommon", family: "snare",
    triggers: [{ on: "dodge", cooldown: 4, do: "status", status: root(1.4), radius: 2.6 }] },
  { id: "gallows", name: "Gallows Knife", rarity: "common", family: "snare",
    triggers: [{ on: "evade", do: "status", status: slow(3) }], bonuses: [{ when: "held", damage: 0.2 }] },
  { id: "net", name: "Fowler's Net", rarity: "rare", family: "snare", needs: "held", unlock: "meta:reliquary",
    triggers: [{ on: "kill", against: "held", do: "status", status: root(1.5), radius: 4 },
      { on: "kill", against: "held", do: "status", status: mark(1.3, 4), radius: 4 }] },
  { id: "lodestone", name: "Drowned Lodestone", rarity: "uncommon", family: "snare", classes: ["arcanist"], skill: "skill1", variant: { pull: 3 },
    triggers: [{ on: "lit", do: "status", status: slow(3), radius: 3 }],
    synergies: [{ with: "kiln", triggers: [{ on: "lit", do: "status", status: root(1), radius: 3 }] },
      { with: "arcanist-riftweaver", triggers: [{ on: "lit", do: "shards", around: true, count: 6, share: 0.3, range: 5 }] }] },

  // Riposte: dodge through the blow and answer it.
  { id: "dagger", name: "Parrying Dagger", rarity: "common", family: "riposte",
    triggers: [{ on: "evade", do: "empower", damage: 0.9, duration: 3 }],
    synergies: [{ with: "warden-riposte", triggers: [{ on: "evade", do: "status", status: stagger(15) }] }] },
  { id: "stride", name: "Windstep", rarity: "uncommon", family: "riposte", effects: { speed: 0.2 },
    triggers: [{ on: "kill", do: "refresh" }],
    synergies: [{ with: "boots", triggers: [{ on: "kill", do: "empower", damage: 0.4, duration: 3 }] }] },
  { id: "ward", name: "Guardian Ward", rarity: "rare", family: "riposte", unlock: "item:ward",
    triggers: [{ on: "evade", cooldown: 4, do: "ward", share: 0.08, duration: 4 }],
    synergies: [{ with: "warden", triggers: [{ on: "evade", cooldown: 3, do: "area", kind: "shockwave", radius: 3, share: 0.6 }] },
      { with: "warden-bastion", triggers: [{ on: "counter", cooldown: 1, do: "area", kind: "shockwave", radius: 2.4, share: 0.45 }] }] },
  { id: "mirror", name: "Tarnished Mirror", rarity: "rare", family: "riposte",
    triggers: [{ on: "evade", do: "area", kind: "shade", radius: 3, share: 1.4, delay: 0.5 }] },
  { id: "gauntlet", name: "Spiked Gauntlet", rarity: "uncommon", family: "riposte", classes: ["warden"], effects: { counterArea: 2 },
    triggers: [{ on: "counter", do: "cooldowns", seconds: 2 }],
    synergies: [{ with: "dagger", triggers: [{ on: "counter", do: "empower", damage: 0.5, duration: 3 }] }] },

  // Breaker: knock them off balance and make the opening count.
  { id: "hammer", name: "Quarry Hammer", rarity: "common", family: "breaker",
    triggers: [{ on: "hit", every: 3, do: "status", status: stagger(8) }] },
  { id: "fang", name: "Guardian Fang", rarity: "uncommon", family: "breaker", unlock: "item:fang",
    triggers: [{ on: "evade", do: "status", status: stagger(20) }], bonuses: [{ when: "staggered", damage: 0.4 }] },
  { id: "bell", name: "Tolling Bell", rarity: "uncommon", family: "breaker",
    triggers: [{ on: "stagger", cooldown: 1, do: "area", kind: "shockwave", radius: 4, share: 1, statuses: [slow(2)] }],
    synergies: [{ with: "hammer", triggers: [{ on: "stagger", cooldown: 6, do: "heal", amount: 3 }] }] },
  { id: "hood", name: "Headsman's Hood", rarity: "rare", family: "breaker", unlock: "meta:reliquary",
    triggers: [{ on: "kill", against: "stagger", do: "status", status: stagger(30), radius: 3.5 }],
    bonuses: [{ when: "wounded", below: 0.35, damage: 0.3 }] },
  { id: "ram", name: "Siege Boss", rarity: "uncommon", family: "breaker", classes: ["warden"], skill: "skill1", variant: { length: 5.5 },
    triggers: [{ on: "charge", do: "area", kind: "shockwave", radius: 2.6, share: 0.6 }],
    synergies: [{ with: "hammer", triggers: [{ on: "charge", do: "status", status: stagger(8), radius: 2.6 }] },
      { with: "warden-vanguard", triggers: [{ on: "charge", do: "status", status: slow(2), radius: 2.6 }] }] },
  { id: "piton", name: "Iron Piton", rarity: "rare", family: "breaker", classes: ["ranger"],
    triggers: [{ on: "pinned", do: "area", kind: "shockwave", radius: 3, share: 0.8, statuses: [stagger(15)] }],
    synergies: [{ with: "ranger-trapper", triggers: [{ on: "pinned", do: "status", status: slow(3), radius: 3 }] }] },

  // Gold: what you do not spend works for you.
  { id: "tollknife", name: "Toll-Taker's Knife", rarity: "common", family: "gold",
    triggers: [{ on: "kill", do: "gold", amount: 1 }], bonuses: [{ when: "gold", per: 10, damage: 0.02, most: 0.1 }],
    synergies: [{ with: "aegis", triggers: [{ on: "kill", do: "gold", amount: 2 }] }] },
  { id: "bowl", name: "Beggar's Bowl", rarity: "common", family: "gold", unlock: "meta:tollhouse",
    triggers: [{ on: "evade", cooldown: 1, do: "gold", amount: 2, perZone: 15 }],
    synergies: [{ with: "tollknife", triggers: [{ on: "evade", do: "empower", damage: 0.4, duration: 3 }] }] },
  { id: "coin", name: "Ferryman's Coin", rarity: "uncommon", family: "gold", unlock: "meta:tollhouse",
    lastStand: { gold: 35, health: 0.05, perZone: 1, within: 10 } },
  { id: "aegis", name: "Gilded Shell", rarity: "rare", family: "gold", unlock: "meta:tollhouse",
    triggers: [{ on: "evade", every: 3, do: "shell", gold: 15 }] },

  // Blood: strong now, paid for later.
  { id: "heart", name: "Ashen Heart", rarity: "common", family: "blood",
    triggers: [{ on: "lowHealth", cooldown: 20, do: "refresh" },
      { on: "lowHealth", cooldown: 20, do: "area", kind: "ash-burst", radius: 3.5, share: 1.2, statuses: [slow(3)] }] },
  { id: "leech", name: "Leech Jar", rarity: "uncommon", family: "blood",
    triggers: [{ on: "kill", do: "heal", amount: 3, cooldown: 1 }] },
  { id: "cord", name: "Flagellant's Cord", rarity: "uncommon", family: "blood",
    triggers: [{ on: "lowHealth", do: "status", status: haste(1.4, 4), target: "hero" }],
    bonuses: [{ when: "low", below: 0.35, damage: 0.25 }] },
  { id: "bloodstone", name: "Bloodstone", rarity: "rare", family: "blood", effects: { healthShare: -0.3 },
    triggers: [{ on: "kill", do: "heal", amount: 3, cooldown: 1 }], bonuses: [{ when: "unhurt", seconds: 3, damage: 0.45 }],
    synergies: [{ with: "leech", triggers: [{ on: "kill", do: "heal", amount: 3, cooldown: 1 }] }] },

  // Focus: skills feed the blade, and the blade feeds skills.
  { id: "candle", name: "Vigil Candle", rarity: "common", family: "focus",
    triggers: [{ on: "evade", do: "focus", amount: 10 }],
    synergies: [{ with: "psalter", triggers: [{ on: "evade", do: "cooldowns", seconds: 1 }] }] },
  { id: "censer", name: "Iron Censer", rarity: "uncommon", family: "focus",
    triggers: [{ on: "skill", do: "empower", damage: 0.5, duration: 4 }] },
  { id: "phial", name: "Bottled Breath", rarity: "uncommon", family: "focus",
    triggers: [{ on: "evade", do: "cooldowns", seconds: 1.5 }] },
  { id: "psalter", name: "Torn Psalter", rarity: "rare", family: "focus",
    triggers: [{ on: "skill", cooldown: 3, do: "shards", around: true, count: 8, share: 0.3, range: 5 }] },
  { id: "fork", name: "Tuning Fork", rarity: "common", family: "focus", classes: ["arcanist"],
    triggers: [{ on: "lit", do: "focus", amount: 10 }, { on: "lit", do: "refresh" }],
    synergies: [{ with: "arcanist-spark", triggers: [{ on: "lit", do: "empower", damage: 0.5, duration: 3 }] }] },

  // Hunt: stay clear, stay quick, choose the target.
  { id: "lens", name: "Marksman's Glass", rarity: "common", family: "hunt", classes: ["arcanist", "ranger"],
    bonuses: [{ when: "far", from: 4.2, damage: 0.3 }] },
  { id: "spurs", name: "Rider's Spurs", rarity: "common", family: "hunt",
    triggers: [{ on: "kill", do: "status", status: haste(1.35, 2.5), target: "hero" }], bonuses: [{ when: "moving", damage: 0.2 }] },
  { id: "surcoat", name: "White Surcoat", rarity: "uncommon", family: "hunt",
    bonuses: [{ when: "recovering", damage: 0.3 }] },
  { id: "backbiter", name: "Backbiter", rarity: "common", family: "riposte",
    bonuses: [{ when: "behind", damage: 0.4 }],
    synergies: [{ with: "boots", triggers: [{ on: "evade", do: "status", status: haste(1.3, 2), target: "hero" }] }] },
  { id: "brand", name: "Hunter's Brand", rarity: "uncommon", family: "hunt",
    triggers: [{ on: "evade", do: "status", status: mark(1.3, 4) }],
    synergies: [{ with: "ranger-stalker", triggers: [{ on: "kill", against: "mark", do: "status", status: mark(1.3, 4), radius: 6, nearest: 1 }] }] },
  { id: "tether", name: "Huntsman's Tether", rarity: "common", family: "hunt", classes: ["ranger"],
    triggers: [{ on: "pinned", do: "cooldowns", seconds: 1.5 }, { on: "pinned", do: "status", status: mark(1.3, 4) }],
    synergies: [{ with: "brand", triggers: [{ on: "pinned", do: "status", status: mark(1.3, 4), radius: 4 }] }] },
  { id: "pennon", name: "Torn Pennon", rarity: "common", family: "hunt", classes: ["warden"],
    triggers: [{ on: "charge", do: "empower", damage: 0.6, duration: 3 }, { on: "charge", do: "status", status: haste(1.35, 2), target: "hero" }] },
];

/** A relic is carried from the start of a run. `start` is granted once, when the run begins. */
export const RELICS = [
  { id: "relic:ember", name: "Ember Sigil", family: "fire",
    triggers: [{ on: "hit", against: "fresh", do: "status", status: burn(0.35, 4) }] },
  { id: "relic:purse", name: "Grave Purse", family: "gold", start: { gold: 40 }, effects: { healthShare: -0.1 } },
  { id: "relic:hourglass", name: "Cracked Hourglass", family: "focus",
    triggers: [{ on: "enter", do: "focus", amount: 50, perZone: 1 }] },
  { id: "relic:feather", name: "Unstruck Feather", family: "hunt", bonuses: [{ when: "unstruck", damage: 0.25 }] },
  { id: "relic:nail", name: "Coffin Nail", family: "blood", lastStand: { health: 0.05, perZone: 1, within: 10 }, effects: { healthShare: -0.15 } },
  { id: "relic:shroud", name: "Penitent's Shroud", family: "blood", start: { item: "rare" }, effects: { healthShare: -0.2 } },
  { id: "relic:primer", name: "Scholar's Primer", family: "focus", start: { points: 2 }, effects: { prices: 0.4 } },
  { id: "relic:jaw", name: "Wolf's Jaw", family: "hunt", bonuses: [{ when: "crowd", radius: 4, damage: 0.1, most: 0.4 }] },
  { id: "relic:anvil", name: "Cracked Anvil", family: "breaker",
    triggers: [{ on: "stagger", do: "cooldowns", seconds: 3 }] },
  { id: "relic:knot", name: "Hangman's Knot", family: "snare",
    triggers: [{ on: "skill", do: "status", status: slow(2, 0.6), radius: 4 }] },
];

/**
 * An oath is sworn at a shrine and holds until the run ends. `boon` and `price` are two entries of their own, so a card
 * can tell them apart. `grant` happens once, at the shrine: points.
 *
 * Every price makes trading blows worse than it was, which leaves the boon to those who dodge.
 */
export const OATHS = [
  { id: "oath:glass", name: "Oath of Glass", family: "blood", boon: { effects: { damageShare: 0.3 } }, price: { taken: 0.5 } },
  { id: "oath:duel", name: "Oath of the Duel", family: "riposte",
    boon: { triggers: [{ on: "evade", do: "empower", damage: 0.8, duration: 3 }] }, price: { taken: 0.3 } },
  { id: "oath:road", name: "Oath of the Road", family: "hunt", boon: { effects: { speed: 0.6 } }, price: { effects: { healthShare: -0.2 } } },
  { id: "oath:hunger", name: "Oath of Hunger", family: "blood",
    boon: { triggers: [{ on: "kill", do: "heal", amount: 4, cooldown: 1 }] }, price: { effects: { healthShare: -0.25 } } },
  { id: "oath:vigil", name: "Oath of the Vigil", family: "focus",
    boon: { triggers: [{ on: "evade", do: "focus", amount: 15 }] }, price: { effects: { healthShare: -0.15 } } },
  { id: "oath:hoard", name: "Oath of the Hoard", family: "gold", boon: { effects: { choices: 1 } }, price: { effects: { prices: 0.6 } } },
  { id: "oath:ember", name: "Oath of Embers", family: "fire", boon: { effects: { rewardMultiplier: 0.5 } }, price: { taken: 0.25 } },
  { id: "oath:flesh", name: "Tithe of Flesh", family: "breaker", boon: { grant: { points: 2 } }, price: { effects: { healthShare: -0.2 } } },
];

for (const item of ITEMS) for (const synergy of item.synergies ?? []) synergy.id = `${item.id}+${synergy.with}`;

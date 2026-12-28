import { GUARD } from "./guard.mjs";
import { joinRegions, layRegion, polar, SLICE } from "./meta-layout.mjs";

/**
 * The permanent tree, bought with embers between runs. Node ids are saved as `meta:<id>` unlocks: never rename or
 * reuse one. Descriptions are written from the effects by `describeEffects`, so text and rules cannot disagree.
 */

/** Hardship nodes do not count towards this, so a harder game never costs a build slot. */
export const BUILD_LIMIT = 40;

const percent = (value) => `${value > 0 ? "+" : "-"}${Math.round(Math.abs(value) * 1000) / 10}%`;
const signed = (value) => `${value > 0 ? "+" : ""}${value}`;

/** Every effect a passive may use, with its wording. The rules are in passives.mjs. */
export const EFFECT_TEXT = {
  health: (v) => `${signed(v)} health`,
  damage: (v) => `${signed(v)} damage`,
  range: (v) => `${signed(v)} range`,
  speed: (v) => `${signed(v)} speed`,
  punish: (v) => `${percent(v)} damage to enemies recovering from their own attack`,
  offTempo: (v) => `${percent(v)} damage to enemies that are not recovering`,
  riposte: (v) => `${percent(v)} damage on your next hit within 2 seconds of dodging through an attack`,
  riposteHeal: (v) => `The first hit after dodging through an attack heals ${v}`,
  momentum: (v) => `${percent(v)} damage for each hit in a row, up to 5; lost when you are hit or stop for 4 seconds`,
  momentumStacks: (v) => `Hits in a row count up to ${v} more`,
  flank: (v) => `${percent(v)} damage from behind an attacking enemy`,
  front: (v) => `${percent(v)} damage from anywhere else`,
  moving: (v) => `${percent(v)} damage while moving`,
  still: (v) => `${percent(v)} damage while standing still`,
  opener: (v) => `${percent(v)} damage to unhurt enemies`,
  execute: (v) => `${percent(v)} damage to enemies below 30% health`,
  lastStand: (v) => `${percent(v)} damage while you are at or below a third of your health`,
  bigGame: (v) => `${percent(v)} damage to elites and guardians`,
  smallGame: (v) => `${percent(v)} damage to ordinary enemies`,
  goldDamage: (v) => `${percent(v)} damage per gold carried, up to 50 gold`,
  goldLoss: (v) => `Each hit you take loses ${Math.round(v * 100)}% of your gold`,
  damageTaken: (v) => `You take ${percent(v)} damage`,
  killHeal: (v) => `Heal ${v} for each enemy you kill`,
  zoneHeal: (v) => `Heal ${Math.round(v * 100)}% of your health when you enter a new zone`,
  guardianHeal: (v) => `Defeating a guardian heals ${Math.round(Math.abs(v) * 100)}% ${v > 0 ? "more" : "less"} of your health`,
  lastEmber: () => "Once per run, a hit that would kill you leaves you at 1 health",
  noHeal: () => "Nothing can heal you",
  healCap: () => "Nothing can heal you above a third of your health",
  counterDamage: (v) => `A heavy counter deals a further ${Math.round(v * 100)}% of your damage`,
  counterArea: (v) => `A heavy counter also strikes enemies within ${v} metres of its target`,
  openTime: (v) => `A timed block leaves the enemy open ${v} seconds longer`,
  timedWindow: (v) => `You may raise the shield ${v} seconds earlier for a timed block`,
  timedRefund: (v) => `A timed block restores ${v} more guard`,
  blockSpeed: (v) => `${percent(v)} of your normal speed while blocking`,
  blockLeak: (v) => (GUARD.blockLeak + v >= 1 ? "Blocks without timing stop no damage"
    : `Blocks without timing let ${Math.round((GUARD.blockLeak + v) * 100)}% of the damage through, not ${Math.round(GUARD.blockLeak * 100)}%`),
  startPoints: (v) => `Start each run with ${v} passive point${v > 1 ? "s" : ""}`,
  startGold: (v) => `Start each run with ${v} gold`,
  startItem: () => "Start each run with a random item",
  xpGain: (v) => `${percent(v)} experience`,
  luck: (v) => `${percent(v)} chance of uncommon and rare items`,
  sight: (v) => `Reveal the map ${v * 2} metres further away`,
  scout: () => "The treasure, shop and guardian are marked on the map from the start",
  restock: () => "Each shop has a second item, for 20 gold",
  noShop: () => "Shops are closed to you",
  enemyMultiplier: (v) => `Enemies ${percent(v)} health and damage`,
  enemyHealth: (v) => `Enemies ${percent(v)} health`,
  enemyDamage: (v) => `Enemies ${percent(v)} damage`,
  enemySpeed: (v) => `Enemies move ${percent(v)} faster`.replace("+", ""),
  guardianPower: (v) => `Guardians ${percent(v)} health and damage`,
  elites: (v) => `${v} more pack${v > 1 ? "s" : ""} in each zone led by an elite`,
  rewardMultiplier: (v) => `${percent(v)} embers`,
};

export function describeEffects(effects) {
  return Object.entries(effects).map(([key, value]) => EFFECT_TEXT[key](value)).join("; ");
}

/** Slot 0 points straight down. */
const sliceAngle = (slot) => Math.PI / 2 - slot * SLICE;

const SPECS = [
  // Only the Warden can block. More guard, faster guard and less leak are left out on purpose: they would pay for
  // holding the shield up, which must not become a safe way to win.
  { id: "shield", name: "The Shield (Warden only)", color: "#77b7cc", angle: sliceAngle(0), pathName: "Shield Drill", classId: "warden",
    theme: "Block at the last moment, then break what you opened",
    start: ["raised-shield", "Raised Shield", { counterDamage: 0.5 }],
    path: [{ openTime: 0.1 }, { timedRefund: 3 }, { counterDamage: 0.1 }], bridge: [{ timedRefund: 3 }, { openTime: 0.1 }],
    left: { id: "bearing", name: "Bearing", shape: "wheel", count: 5, effects: [{ blockSpeed: 0.03 }, { timedRefund: 3 }], notable: ["moving-wall", "Moving Wall", { blockSpeed: 0.15 }] },
    right: { id: "breaker", name: "Breaker", shape: "loop", count: 5, effects: [{ counterDamage: 0.1 }], notable: ["shatter-guard", "Shatter Guard", { counterArea: 2.5 }] },
    far: { id: "timing", name: "Timing", shape: "wheel", count: 6, effects: [{ openTime: 0.1 }, { counterDamage: 0.1 }], notable: ["turned-blade", "Turned Blade", { timedWindow: 0.03, openTime: 0.3 }] },
    side: [{ timedRefund: 3 }, ["walking-fortress", "Walking Fortress", { blockSpeed: 0.3, blockLeak: 0.2 }]],
    trial: ["heavier-blows", "Heavier Blows", { enemyDamage: 0.15, rewardMultiplier: 0.15 }],
    crown: ["all-or-nothing", "All or Nothing", { counterDamage: 1.5, blockLeak: 0.6 }] },
  { id: "duel", name: "The Duel", color: "#d9a441", angle: sliceAngle(1), pathName: "Watchfulness",
    theme: "Read an attack, dodge through it, answer it",
    start: ["counterstep", "Counterstep", { riposte: 0.25 }],
    path: [{ punish: 0.03 }, { punish: 0.03 }, { riposte: 0.05 }], bridge: [{ punish: 0.03 }, { riposte: 0.05 }],
    left: { id: "patience", name: "Patience", shape: "wheel", count: 5, effects: [{ punish: 0.03 }], notable: ["opening-read", "Opening Read", { punish: 0.1 }] },
    right: { id: "answer", name: "Answer", shape: "loop", count: 5, effects: [{ riposte: 0.05 }], notable: ["answering-blow", "Answering Blow", { riposte: 0.25 }] },
    far: { id: "rhythm", name: "Rhythm", shape: "wheel", count: 6, effects: [{ momentum: 0.01 }, { riposte: 0.05 }], notable: ["unbroken-rhythm", "Unbroken Rhythm", { momentum: 0.02 }] },
    side: [{ punish: 0.03 }, ["stone-patience", "Patience of Stone", { punish: 0.35, offTempo: -0.25 }]],
    trial: ["quick-hands", "Quick Hands", { enemySpeed: 0.15, enemyDamage: 0.05, rewardMultiplier: 0.15 }],
    crown: ["flawless", "Flawless", { momentumStacks: 3, damageTaken: 0.3 }] },
  { id: "road", name: "The Road", color: "#7fb069", angle: sliceAngle(2), pathName: "Footwork",
    theme: "Move, reach, and strike from behind",
    start: ["light-step", "Light Step", { speed: 0.2 }],
    path: [{ speed: 0.05 }, { flank: 0.05 }, { speed: 0.05 }], bridge: [{ flank: 0.05 }, { range: 0.05 }],
    left: { id: "sidestep", name: "Sidestep", shape: "loop", count: 6, effects: [{ flank: 0.05 }], notable: ["blind-side", "Blind Side", { flank: 0.2 }] },
    right: { id: "trail", name: "Trail", shape: "wheel", count: 5, effects: [{ speed: 0.05 }, { sight: 1 }], notable: ["long-stride", "Long Stride", { speed: 0.15 }] },
    far: { id: "reach-out", name: "Long Arm", shape: "spiral", count: 5, effects: [{ range: 0.05 }, { flank: 0.05 }], notable: ["far-reach", "Far Reach", { range: 0.25 }] },
    side: [{ speed: 0.05 }, ["restless", "Restless", { moving: 0.15, still: -0.25 }]],
    trial: ["long-hunt", "The Long Hunt", { enemySpeed: 0.2, enemyHealth: 0.05, rewardMultiplier: 0.15 }],
    crown: ["shadow-step", "Shadow Step", { flank: 0.35, front: -0.2 }] },
  { id: "delve", name: "The Delve", color: "#5fb3b3", angle: sliceAngle(3), pathName: "Provision",
    theme: "Better starts, items and maps, not strength",
    start: ["old-lessons", "Old Lessons", { startPoints: 1 }],
    path: [{ xpGain: 0.03 }, { xpGain: 0.03 }, { startGold: 3 }], bridge: [{ sight: 1 }, { luck: 0.1 }],
    left: { id: "lore", name: "Lore", shape: "wheel", count: 5, effects: [{ xpGain: 0.03 }], notable: ["quick-study", "Quick Study", { startPoints: 1 }] },
    right: { id: "coin", name: "Coin", shape: "loop", count: 5, effects: [{ startGold: 3 }], notable: ["deep-stock", "Deep Stock", { restock: 1 }] },
    far: { id: "keen-eye", name: "Keen Eye", shape: "wheel", count: 5, effects: [{ luck: 0.1 }, { sight: 1 }], notable: ["map-of-ashes", "Map of Ashes", { scout: 1, luck: 0.2 }] },
    side: [{ startGold: 3 }, ["heavy-purse", "Heavy Purse", { goldDamage: 0.003, goldLoss: 0.25 }]],
    trial: ["guarded-hoard", "Guarded Hoard", { elites: 1, enemyHealth: 0.05, rewardMultiplier: 0.15 }],
    crown: ["pilgrims-vow", "Pilgrim's Vow", { startItem: 1, noShop: 1 }] },
  { id: "ordeal-road", name: "The Ordeal", color: "#c2503f", angle: sliceAngle(4), pathName: "Tithe",
    theme: "A harder vault for more embers",
    start: ["first-tithe", "First Tithe", { rewardMultiplier: 0.1 }],
    path: [{ rewardMultiplier: 0.03 }, { rewardMultiplier: 0.03 }, { bigGame: 0.02 }], bridge: [{ rewardMultiplier: 0.03 }, { bigGame: 0.02 }],
    left: { id: "strife", name: "Strife", shape: "loop", count: 5, kind: "hardship", effects: [{ enemyHealth: 0.06, rewardMultiplier: 0.06 }, { enemyDamage: 0.06, rewardMultiplier: 0.06 }],
      notable: ["crowned-foes", "Crowned Foes", { elites: 2, rewardMultiplier: 0.2 }] },
    right: { id: "hunt", name: "The Hunt", shape: "wheel", count: 5, effects: [{ bigGame: 0.02 }], notable: ["trophy-hunter", "Trophy Hunter", { bigGame: 0.05, luck: 0.2 }] },
    far: { id: "black-road", name: "Black Road", shape: "wheel", count: 6, kind: "hardship", effects: [{ enemyDamage: 0.07, rewardMultiplier: 0.08 }, { enemyHealth: 0.07, rewardMultiplier: 0.08 }],
      notable: ["risen-guardians", "Risen Guardians", { guardianPower: 0.3, rewardMultiplier: 0.35 }] },
    side: [{ bigGame: 0.02 }, ["giant-slayer", "Giant Slayer", { bigGame: 0.15, smallGame: -0.25 }]],
    trial: ["no-quarter", "No Quarter", { enemyDamage: 0.15, rewardMultiplier: 0.15 }],
    crown: ["long-night", "The Long Night", { enemyDamage: 0.25, guardianHeal: -0.25, rewardMultiplier: 0.4 }, "hardship"] },
  { id: "wrath", name: "The Wrath", color: "#b0486b", angle: sliceAngle(5), pathName: "Spite",
    theme: "Strike first, finish fast, live dangerously",
    start: ["bared-blade", "Bared Blade", { damage: 2 }],
    path: [{ opener: 0.05 }, { opener: 0.05 }, { execute: 0.03 }], bridge: [{ lastStand: 0.03 }, { execute: 0.03 }],
    left: { id: "ambush", name: "Ambush", shape: "wheel", count: 5, effects: [{ opener: 0.05 }], notable: ["first-blood", "First Blood", { opener: 0.25 }] },
    right: { id: "mercy", name: "Mercy", shape: "loop", count: 6, effects: [{ execute: 0.03 }], notable: ["finishing-cut", "Finishing Cut", { execute: 0.15 }] },
    far: { id: "defiance", name: "Defiance", shape: "wheel", count: 5, effects: [{ lastStand: 0.03 }], notable: ["cornered", "Cornered", { lastStand: 0.12 }] },
    side: [{ execute: 0.03 }, ["blood-price", "Blood Price", { damage: 3, health: -30 }]],
    trial: ["hardened-hides", "Hardened Hides", { enemyHealth: 0.15, rewardMultiplier: 0.15 }],
    crown: ["burning-low", "Burning Low", { lastStand: 0.25, healCap: 1 }] },
  { id: "hearth", name: "The Hearth", color: "#e08a4f", angle: sliceAngle(6), pathName: "Endurance",
    theme: "Recover between fights and survive a mistake",
    start: ["kept-flame", "Kept Flame", { health: 8 }],
    path: [{ health: 2 }, { zoneHeal: 0.03 }, { killHeal: 0.25 }], bridge: [{ guardianHeal: 0.03 }, { health: 2 }],
    left: { id: "warmth", name: "Warmth", shape: "wheel", count: 5, effects: [{ zoneHeal: 0.03 }, { killHeal: 0.25 }], notable: ["banked-coals", "Banked Coals", { zoneHeal: 0.12 }] },
    right: { id: "gleaning", name: "Gleaning", shape: "loop", count: 5, effects: [{ killHeal: 0.25 }], notable: ["carrion-warmth", "Carrion Warmth", { killHeal: 1 }] },
    far: { id: "breath", name: "Breath", shape: "spiral", count: 6, effects: [{ guardianHeal: 0.03 }, { killHeal: 0.25 }], notable: ["second-breath", "Second Breath", { riposteHeal: 2 }] },
    side: [{ health: 3 }, ["cold-hearth", "Cold Hearth", { health: 10, noHeal: 1 }]],
    trial: ["thin-air", "Thin Air", { guardianHeal: -0.15, enemyDamage: 0.05, rewardMultiplier: 0.15 }],
    crown: ["last-ember", "Last Ember", { lastEmber: 1, health: -20 }] },
];

/** Links between neighbouring regions, in the order of SPECS: a small node near the middle and a hardship node further out. */
const BORDERS = [
  [["shield-step", "Shield Step", { punish: 0.03 }], ["press-of-bodies", "Press of Bodies", { elites: 1, rewardMultiplier: 0.08 }]],
  [["sure-footing", "Sure Footing", { speed: 0.05 }], ["restless-dead", "Restless Dead", { enemySpeed: 0.15, rewardMultiplier: 0.08 }]],
  [["old-map", "Old Map", { sight: 1 }], ["crowded-halls", "Crowded Halls", { elites: 1, rewardMultiplier: 0.08 }]],
  [["spare-coin", "Spare Coin", { startGold: 3 }], ["thick-blood", "Thick Blood", { enemyHealth: 0.1, rewardMultiplier: 0.1 }]],
  [["whetstone", "Whetstone", { opener: 0.05 }], ["sharp-teeth", "Sharp Teeth", { enemyDamage: 0.1, rewardMultiplier: 0.1 }]],
  [["scar-tissue", "Scar Tissue", { health: 3 }], ["guardians-due", "Guardian's Due", { guardianPower: 0.1, rewardMultiplier: 0.1 }]],
  [["old-scars", "Old Scars", { health: 2 }], ["split-shields", "Split Shields", { guardianPower: 0.1, rewardMultiplier: 0.1 }]],
];

export const REGIONS = SPECS.map(({ id, name, theme, color, angle, classId }) => ({ id, name, theme, color, ...polar(angle, 930), ...(classId && { classId }) }));

/** Effects that only do something for a hero with a shield. */
const SHIELD_EFFECTS = new Set(Object.keys(GUARD));
const nodes = SPECS.flatMap(layRegion);
// The slices run anticlockwise, so each region's neighbour on its right-hand side is the one before it.
BORDERS.forEach(([small, hardship], i) => joinRegions(nodes, SPECS[(i + 1) % SPECS.length], SPECS[i], small, hardship));
export const META_TREE = nodes.map((node) => {
  const shield = Object.keys(node.effects).some((key) => SHIELD_EFFECTS.has(key));
  return { ...node, ...(shield && { classId: "warden" }), description: `${shield ? "Warden only: " : ""}${describeEffects(node.effects)}` };
});

/** The tree before v0.6. Still in force for a run that was already under way; its price is returned after that. */
export const LEGACY_META_TREE = [
  { id: "kindle", cost: 2, effects: { health: 10 } },
  { id: "edge", cost: 3, effects: { damage: 3 } },
  { id: "ordeal", cost: 3, effects: { enemyMultiplier: 0.35, rewardMultiplier: 0.5 } },
  { id: "crucible", cost: 5, effects: { enemyMultiplier: 0.35, rewardMultiplier: 0.5 } },
  { id: "vessel", cost: 4, effects: { health: 15 } },
  { id: "mastery", cost: 6, effects: { damage: 5 } },
  { id: "wayfarer", cost: 4, effects: { speed: 0.35 } },
  { id: "long-view", cost: 6, effects: { range: 0.5 } },
  { id: "gauntlet", cost: 7, effects: { enemyMultiplier: 0.25, rewardMultiplier: 0.4 } },
  { id: "abyss", cost: 10, effects: { enemyMultiplier: 0.35, rewardMultiplier: 0.6 } },
];

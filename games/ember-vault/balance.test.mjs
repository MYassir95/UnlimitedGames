import test from "node:test";
import assert from "node:assert/strict";
import { CLASSES } from "./data.mjs";
import { careless, fight, hidingScore, isLegal, plain, search, tradeScore, veteran } from "./tools/builds.mjs";

const FLOORS = [1, 2, 3];

/** The strongest builds that long searches found, which the short search below starts from. `purpose` buys their web. Renew them with tools/builds.mjs. */
const STRONGEST = [
  { floor: 2, classId: "ranger", relic: "relic:primer",
    nodes: ["precision", "pursuit", "barbs", "fury", "glass-cannon", "ranger-trail", "ranger-quarry", "cull", "reach", "force", "haste"],
    items: ["hood", "censer", "surcoat", "heart", "cinder", "tollknife", "cord", "psalter", "gallows"],
    purpose: { health: 0.31, damage: 0.25, range: 11, speed: 0.37, punish: 9.9, riposte: 0.27, riposteHeal: 4.4, momentum: 0.88, momentumStacks: 2.4, bigGame: 19, opener: 15, execute: 13, lastStand: 2.1, goldDamage: 1200, lastEmber: 9.4, killHeal: 0.86, zoneHeal: 19, startPoints: 7.9, xpGain: 23, startGold: 0.036, startItem: 7.7, moving: 28, flank: 3.7 } },
  { floor: 2, classId: "ranger", relic: "relic:primer",
    nodes: ["fury", "barbs", "cull", "force", "pursuit", "precision", "reach", "glass-cannon", "ranger-quarry", "ranger-trail", "haste"],
    items: ["gallows", "cinder", "psalter", "hood", "censer", "surcoat", "tollknife", "cord", "heart"],
    purpose: { health: 0.29, damage: 4.6, range: 2.5, speed: 1.2, punish: 0.54, riposte: 0.006, riposteHeal: 3.5, momentum: 95, momentumStacks: 2.5, bigGame: 29, opener: 0.85, execute: 17, lastStand: 16, goldDamage: 170, lastEmber: 37, killHeal: 0.16, zoneHeal: 53, startPoints: 3, xpGain: 55, startGold: 0.84, startItem: 3.3, moving: 0.028, flank: 0.44 } },
  { floor: 1, classId: "ranger", relic: "relic:primer", oaths: ["oath:glass"],
    nodes: ["barbs", "glass-cannon", "pursuit", "precision", "force", "reach", "vigor", "fury"],
    items: ["psalter", "gallows", "censer", "surcoat"],
    purpose: { health: 0.86, damage: 0.075, range: 0.48, speed: 0.19, punish: 1.5, riposte: 0.31, riposteHeal: 4.1, momentum: 46, momentumStacks: 1.3, bigGame: 50, opener: 3.2, execute: 6.4, lastStand: 49, goldDamage: 4000, lastEmber: 6.7, killHeal: 0.72, zoneHeal: 34, startPoints: 3.4, xpGain: 11, startGold: 6.5e-8, startItem: 17, moving: 0.24, flank: 13 } },
  { floor: 1, classId: "ranger", relic: "relic:feather",
    nodes: ["precision", "glass-cannon", "pursuit", "force", "vigor", "reach"],
    items: ["censer", "psalter", "hood", "cord"],
    purpose: { health: 0.13, damage: 6.7, range: 0.69, speed: 11, punish: 0.0082, riposte: 0.91, riposteHeal: 5, momentum: 0.034, momentumStacks: 0.0052, bigGame: 70, opener: 0.52, execute: 28, lastStand: 4.4, goldDamage: 880, lastEmber: 1.3, killHeal: 0.7, zoneHeal: 1.4, startPoints: 14, xpGain: 0.43, startGold: 0.15, startItem: 1.7, moving: 2.5, flank: 0.2 } },
  { floor: 2, classId: "warden", relic: "relic:feather", oaths: ["oath:hoard"],
    nodes: ["barbs", "vigor", "fury", "warden-guard", "bulwark", "force", "fortitude", "cull"],
    items: ["cord", "psalter", "censer", "hood", "gallows", "surcoat", "tollknife"],
    purpose: { health: 0.1, damage: 5.1, range: 2.1, speed: 0.015, punish: 0.32, riposte: 6.7, riposteHeal: 5, momentum: 200, momentumStacks: 0.018, bigGame: 71, opener: 16, execute: 0.14, lastStand: 30, goldDamage: 1800, lastEmber: 0.3, killHeal: 0.58, zoneHeal: 12, startPoints: 0.041, xpGain: 31, startGold: 0.03, startItem: 0.024, moving: 20, flank: 3.6 } },
  { floor: 2, classId: "warden", relic: "relic:feather", oaths: ["oath:hoard"],
    nodes: ["cull", "vigor", "force", "precision", "barbs", "fury", "reach", "haste"],
    items: ["tollknife", "surcoat", "censer", "gallows", "psalter", "hood", "cord"],
    purpose: { health: 0.1, damage: 5.1, range: 2.1, speed: 0.015, punish: 0.32, riposte: 6.7, riposteHeal: 5, momentum: 200, momentumStacks: 0.018, bigGame: 71, opener: 16, execute: 0.14, lastStand: 30, goldDamage: 1800, lastEmber: 0.3, killHeal: 0.58, zoneHeal: 12, startPoints: 0.041, xpGain: 31, startGold: 0.03, startItem: 0.024, moving: 20, flank: 3.6 } },
  { floor: 2, classId: "arcanist", relic: "relic:feather",
    nodes: ["precision", "glass-cannon", "barbs", "fury", "reach", "force", "vigor", "pursuit"],
    items: ["psalter", "censer", "gallows", "cinder", "bramble", "cord", "mantle", "heart", "tollknife", "surcoat"],
    purpose: { health: 0.53, damage: 2.7, range: 2.1, speed: 0.92, punish: 0.0029, riposte: 6.5, riposteHeal: 0.088, momentum: 60, momentumStacks: 1.2, bigGame: 4.9, opener: 0.49, execute: 3.1, lastStand: 0.03, goldDamage: 2200, lastEmber: 33, killHeal: 0.018, zoneHeal: 0.74, startPoints: 0.00073, xpGain: 49, startGold: 0.02, startItem: 12, moving: 0.29, flank: 0.05 } },
  { floor: 2, classId: "arcanist", relic: "relic:feather",
    nodes: ["fury", "glass-cannon", "vigor", "reach", "barbs", "pursuit", "force", "precision"],
    items: ["psalter", "cinder", "tollknife", "heart", "bramble", "surcoat", "gallows", "mantle", "censer", "cord"],
    purpose: { health: 0.53, damage: 2.7, range: 2.1, speed: 0.92, punish: 0.0029, riposte: 6.5, riposteHeal: 0.088, momentum: 60, momentumStacks: 1.2, bigGame: 4.9, opener: 0.49, execute: 3.1, lastStand: 0.03, goldDamage: 2200, lastEmber: 33, killHeal: 0.018, zoneHeal: 0.74, startPoints: 0.00073, xpGain: 49, startGold: 0.02, startItem: 12, moving: 0.29, flank: 0.05 } },
  { floor: 1, classId: "warden", relic: "relic:primer",
    nodes: ["force", "aftershock", "vigor", "fury", "warden-guard", "warden-riposte", "kindling", "sunder"],
    items: ["hammer", "censer", "psalter", "cord"],
    purpose: { health: 0.33, damage: 1.7, range: 0.33, speed: 0.77, punish: 0.053, riposte: 11, riposteHeal: 9, momentum: 110, momentumStacks: 0.56, bigGame: 66, opener: 0.0036, execute: 17, lastStand: 0.13, goldDamage: 2200, lastEmber: 18, killHeal: 0.015, zoneHeal: 0.0071, startPoints: 6.6, xpGain: 26, startGold: 0.037, startItem: 0.029, moving: 26, flank: 3.7 } },
  { floor: 1, classId: "warden", relic: "relic:primer",
    nodes: ["pursuit", "haste", "vigor", "precision", "swift-strikes", "force", "reach", "glass-cannon"],
    items: ["heart", "psalter", "censer", "cinder", "boots", "surcoat"],
    purpose: { health: 0.39, damage: 6.8, range: 0.027, speed: 0.0012, punish: 0.29, riposte: 5.3, riposteHeal: 0.19, momentum: 79, momentumStacks: 0.92, bigGame: 64, opener: 0.0085, execute: 0.0000099, lastStand: 1, goldDamage: 690, lastEmber: 15, killHeal: 0.0002, zoneHeal: 0.043, startPoints: 6.4, xpGain: 11, startGold: 0.04, startItem: 6.1, moving: 3.3, flank: 0.074 } },
  { floor: 1, classId: "arcanist", relic: "relic:feather", oaths: ["oath:glass"],
    nodes: ["force", "precision", "pursuit", "glass-cannon", "reach", "fury"],
    items: ["cord", "heart", "censer", "psalter"],
    purpose: { health: 0.19, damage: 0.042, range: 0.59, speed: 0.28, punish: 0.15, riposte: 0.076, riposteHeal: 0.075, momentum: 150, momentumStacks: 0.063, bigGame: 3.9, opener: 12, execute: 1.3, lastStand: 13, goldDamage: 1900, lastEmber: 33, killHeal: 0.49, zoneHeal: 0.017, startPoints: 0.38, xpGain: 0.0033, startGold: 0.00016, startItem: 1.3, moving: 0.12, flank: 0.093 } },
  { floor: 1, classId: "arcanist", relic: "relic:feather", oaths: ["oath:glass"],
    nodes: ["glass-cannon", "precision", "reach", "haste", "pursuit", "force"],
    items: ["cord", "psalter", "cinder", "censer"],
    purpose: { health: 0.051, damage: 1.9, range: 0.4, speed: 0.31, punish: 2, riposte: 0.92, riposteHeal: 7.9, momentum: 28, momentumStacks: 0.11, bigGame: 0.0039, opener: 7.4, execute: 3.8, lastStand: 49, goldDamage: 2300, lastEmber: 13, killHeal: 3.2, zoneHeal: 0.63, startPoints: 7.2, xpGain: 0.000069, startGold: 0.00033, startItem: 4.2, moving: 6.3, flank: 0.68 } },
  { floor: 3, classId: "ranger", relic: "relic:feather", oaths: ["oath:glass"],
    nodes: ["force", "fury", "glass-cannon", "precision", "ranger-trail", "barbs", "haste", "reach", "swift-strikes", "pursuit", "vigor", "cull"],
    items: ["heart", "bloodstone", "surcoat", "censer", "mantle", "bramble", "psalter", "aegis", "candle", "spurs", "cord", "cinder", "quiver", "net", "hammer", "coin", "stride", "mirror", "tollknife", "gallows"],
    purpose: { health: 0.043, damage: 5.9, range: 6.8, speed: 9, punish: 8.5, riposte: 3.5, riposteHeal: 0.91, momentum: 140, momentumStacks: 1.2, bigGame: 6.7, opener: 1.6, execute: 7.7, lastStand: 38, goldDamage: 1400, lastEmber: 29, killHeal: 0.019, zoneHeal: 19, startPoints: 3.8, xpGain: 55, startGold: 0.39, startItem: 1.6, moving: 0.0028, flank: 0.91 } },
  { floor: 3, classId: "warden", relic: "relic:feather",
    nodes: ["force", "fury", "barbs", "precision", "bulwark", "glass-cannon", "reach", "sunder", "aftershock", "pursuit", "vigor"],
    items: ["censer", "heart", "hammer", "cinder", "gallows", "bell", "cord", "coal", "pitch", "surcoat", "boots", "psalter", "fang", "aegis", "tollknife", "phial", "bowl"],
    purpose: { health: 0.62, damage: 0.079, range: 1.7, speed: 0.27, punish: 5.9, riposte: 3.6, riposteHeal: 0.0011, momentum: 84, momentumStacks: 0.053, bigGame: 31, opener: 2, execute: 0.57, lastStand: 39, goldDamage: 1400, lastEmber: 18, killHeal: 0.43, zoneHeal: 2.7, startPoints: 0.48, xpGain: 20, startGold: 0.0066, startItem: 0.0056, moving: 0.037, flank: 0.092 } },
  { floor: 3, classId: "arcanist", relic: "relic:feather", oaths: ["oath:hoard", "oath:glass"],
    nodes: ["arcanist-flare", "force", "glass-cannon", "arcanist-conflagration", "fury", "precision", "pursuit", "haste", "vigor", "reach", "arcanist-spark", "sunder"],
    items: ["cinder", "heart", "censer", "tollknife", "bloodstone", "surcoat", "psalter", "gallows", "dagger", "bramble", "mantle", "phial", "longbow", "boots", "stride", "coin", "cord", "quiver", "spurs"],
    purpose: { health: 0.004, damage: 8.3, range: 17, speed: 0.5, punish: 5.5, riposte: 2.1, riposteHeal: 0.13, momentum: 0.035, momentumStacks: 1.1, bigGame: 55, opener: 5.5, execute: 0.035, lastStand: 4.6, goldDamage: 3400, lastEmber: 33, killHeal: 0.57, zoneHeal: 5.8, startPoints: 3.5, xpGain: 0.17, startGold: 0.051, startItem: 0.00017, moving: 25, flank: 0.03 } },
];

/** The builds that get furthest by hiding behind the shield, found with `--block`. */
const SHIELDED = [
  { floor: 1, classId: "warden", relic: "relic:primer",
    nodes: ["fury", "kindling", "reach", "aftershock", "force", "wildfire", "sunder", "vigor"],
    items: ["hammer", "heart", "cord", "psalter", "fang"],
    purpose: { health: 0.52, damage: 7.4, range: 14, speed: 19, punish: 1, riposte: 0.12, riposteHeal: 7.5, momentum: 0.46, momentumStacks: 4.6, bigGame: 10, opener: 11, execute: 8.3, lastStand: 10, goldDamage: 440, lastEmber: 17, killHeal: 8.6, zoneHeal: 1.1, startPoints: 6.6, xpGain: 11, startGold: 0.33, startItem: 5.8, moving: 32, flank: 0.89 } },
  { floor: 2, classId: "warden", relic: "relic:primer",
    nodes: ["fury", "warden-guard", "cull", "barbs", "haste", "precision", "vigor", "reach", "force", "warden-riposte", "warden-weight"],
    items: ["censer", "tollknife", "fang", "boots", "psalter", "cinder", "cord", "hood"],
    purpose: { health: 0.0029, damage: 5.2, range: 0.068, speed: 7, punish: 0.43, riposte: 1.7, riposteHeal: 1.2, momentum: 34, momentumStacks: 1.3, bigGame: 10, opener: 1.9, execute: 15, lastStand: 12, goldDamage: 930, lastEmber: 0.46, killHeal: 2.2, zoneHeal: 0.0024, startPoints: 12, xpGain: 0.0082, startGold: 0.03, startItem: 16, moving: 5.8, flank: 0.35 } },
  { floor: 3, classId: "warden", relic: "relic:feather",
    nodes: ["glass-cannon", "barbs", "vigor", "reach", "pursuit", "cull", "warden-riposte", "force", "fury", "warden-guard", "precision"],
    items: ["censer", "heart", "cord", "psalter", "tollknife", "cinder", "gallows", "boots", "surcoat", "hammer", "fang", "bramble", "coin", "mantle", "hood", "stride", "bowl"],
    purpose: { health: 0.62, damage: 0.079, range: 1.7, speed: 0.27, punish: 5.9, riposte: 3.6, riposteHeal: 0.0011, momentum: 84, momentumStacks: 0.053, bigGame: 31, opener: 2, execute: 0.57, lastStand: 39, goldDamage: 1400, lastEmber: 18, killHeal: 0.43, zoneHeal: 2.7, startPoints: 0.48, xpGain: 20, startGold: 0.0066, startItem: 0.0056, moving: 0.037, flank: 0.092 } },
];

/** The builds that forgive a careless player most, found with `--dodge=3`. */
const FORGIVING = [
  { classId: "ranger", relic: "relic:feather",
    nodes: ["force", "vigor", "ranger-stalker", "ranger-trail", "fury", "splinters", "ranger-volley", "reach", "ranger-quarry", "fortitude", "onslaught", "bulwark"],
    items: ["censer", "psalter", "surcoat", "mirror", "bell", "bramble", "rosary", "spurs", "cinder", "mantle", "stride", "hammer", "quiver", "phial", "coal", "aegis", "tollknife", "ward", "hood", "lens", "longbow", "heart"],
    purpose: { health: 0.028, damage: 0.15, range: 6.3, speed: 4.6, punish: 0.039, riposte: 0.49, riposteHeal: 0.57, momentum: 73, momentumStacks: 2.7, bigGame: 79, opener: 8.4, execute: 0.69, lastStand: 17, goldDamage: 63, lastEmber: 0.68, killHeal: 0.051, zoneHeal: 13, startPoints: 4.3, xpGain: 6.4, startGold: 0.071, startItem: 0.084, moving: 8.6, flank: 0.26 } },
  { classId: "ranger", relic: "relic:feather",
    nodes: ["glass-cannon", "barbs", "force", "precision", "ranger-trail", "pursuit", "vigor", "reach", "fury", "ranger-quarry", "haste", "sunder"],
    items: ["aegis", "mirror", "rosary", "quiver", "lens", "gallows", "censer", "hood", "dagger", "cinder", "stride", "bramble", "ward", "tollknife", "boots", "phial", "bowl"],
    purpose: { health: 0.97, damage: 0.0098, range: 0.000018, speed: 1.4, punish: 0.035, riposte: 0.31, riposteHeal: 0.66, momentum: 64, momentumStacks: 0.1, bigGame: 30, opener: 0.012, execute: 41, lastStand: 1.3, goldDamage: 100, lastEmber: 16, killHeal: 4.4, zoneHeal: 3.3, startPoints: 0.84, xpGain: 12, startGold: 0.75, startItem: 2.6, moving: 8.2, flank: 0.089 } },
  { classId: "warden", relic: "relic:primer", oaths: ["oath:hoard"],
    nodes: ["precision", "pursuit", "fury", "glass-cannon", "reach", "cull", "warden-guard", "sunder", "aftershock", "force", "haste", "vigor", "barbs", "bulwark"],
    items: ["hammer", "gallows", "bramble", "cinder", "surcoat", "mantle", "rosary", "fang", "aegis", "coal", "bell", "brand", "hook", "spurs", "hood", "cord", "mirror", "bowl", "censer"],
    purpose: { health: 0.65, damage: 0.0000034, range: 0.014, speed: 0.00059, punish: 0.046, riposte: 20, riposteHeal: 2, momentum: 96, momentumStacks: 0.022, bigGame: 14, opener: 1.1, execute: 8.8, lastStand: 0.87, goldDamage: 3100, lastEmber: 14, killHeal: 0.56, zoneHeal: 0.85, startPoints: 3.8, xpGain: 21, startGold: 0.44, startItem: 13, moving: 1.6, flank: 0.27 } },
  { classId: "warden", relic: "relic:primer",
    nodes: ["pursuit", "haste", "glass-cannon", "bulwark", "fortitude", "fury", "aftershock", "reach", "force", "vigor", "sunder", "precision", "kindling", "warden-guard"],
    items: ["boots", "gallows", "tollknife", "censer", "hood", "rosary", "aegis", "mirror", "stride", "brand", "net", "coal", "ward", "fang", "candle", "surcoat", "pitch", "leech"],
    purpose: { health: 0.039, damage: 5.4, range: 6, speed: 0.059, punish: 40, riposte: 28, riposteHeal: 7, momentum: 120, momentumStacks: 0.05, bigGame: 0.024, opener: 0.0033, execute: 10, lastStand: 5.9, goldDamage: 160, lastEmber: 1.2, killHeal: 0.038, zoneHeal: 12, startPoints: 9.2, xpGain: 30, startGold: 0.19, startItem: 0.00079, moving: 15, flank: 11 } },
  { classId: "arcanist", relic: "relic:feather",
    nodes: ["vigor", "sunder", "fury", "splinters", "arcanist-spark", "onslaught", "aftershock", "force", "reach", "haste", "arcanist-flare", "bulwark"],
    items: ["surcoat", "aegis", "censer", "brand", "coin", "gallows", "mirror", "hammer", "fang", "net", "mantle", "lens", "bell", "candle", "bowl", "rosary"],
    purpose: { health: 0.59, damage: 0.038, range: 1, speed: 0.087, punish: 7.6, riposte: 2.1, riposteHeal: 3, momentum: 15, momentumStacks: 0.46, bigGame: 71, opener: 15, execute: 44, lastStand: 41, goldDamage: 1900, lastEmber: 4.2, killHeal: 0.00059, zoneHeal: 32, startPoints: 3.5, xpGain: 16, startGold: 0.00087, startItem: 2.3, moving: 2, flank: 3.8 } },
  { classId: "arcanist", relic: "relic:ember",
    nodes: ["arcanist-flare", "arcanist-spark", "arcanist-afterimage", "vigor", "force", "fury", "sunder", "reach", "aftershock", "cull", "arcanist-conflagration", "barbs"],
    items: ["censer", "gallows", "coin", "mirror", "mantle", "lens", "rosary", "ward", "aegis", "pitch", "leech", "brand", "quiver"],
    purpose: { health: 0.75, damage: 2, range: 0.0000038, speed: 16, punish: 0.99, riposte: 5.2, riposteHeal: 0.74, momentum: 110, momentumStacks: 0.0067, bigGame: 50, opener: 0.45, execute: 24, lastStand: 7, goldDamage: 1500, lastEmber: 16, killHeal: 9.7, zoneHeal: 1.2, startPoints: 9.3, xpGain: 3, startGold: 0.0082, startItem: 19, moving: 27, flank: 1.3 } },
];

/** One build of dodging per class. */
const BUILDS = {
  warden: { nodes: ["force", "warden-guard", "warden-riposte", "warden-reprisal"], items: ["dagger", "ward", "mirror"] },
  arcanist: { nodes: ["force", "arcanist-spark", "arcanist-afterimage", "arcanist-clarity"], items: ["rosary", "mirror", "bramble"] },
  ranger: { nodes: ["force", "ranger-trail", "ranger-quarry", "ranger-snare"], items: ["gallows", "bramble", "net", "brand"] },
};

test("no class defeats a guardian by trading blows, with or without everything bought between runs", () => {
  for (const { id } of CLASSES) for (const floor of FLOORS) for (const build of [plain(id), veteran(id)]) {
    const score = tradeScore(build, floor);
    assert.ok(score < 1, `${id}, floor ${floor}: ${score.toFixed(2)}`);
  }
});

test("neither the strongest known builds nor any found near them win by trading blows", () => {
  for (const { floor, ...known } of STRONGEST) {
    const from = { ...veteran(known.classId, known.purpose), ...known };
    assert.ok(isLegal(from, floor), `${known.classId}, floor ${floor}, is no longer a legal build`);
    const { score, build } = search(known.classId, floor, { rounds: 30, from });
    assert.ok(score < 1, `floor ${floor}: ${score.toFixed(2)} ${JSON.stringify(build)}`);
  }
});

test("nor does anyone win by hiding behind the shield and striking in between or to a rhythm", () => {
  for (const { floor, ...known } of SHIELDED) {
    const from = { ...veteran(known.classId, known.purpose), ...known };
    assert.ok(isLegal(from, floor), `floor ${floor} is no longer a legal build`);
    const { score, build } = search(known.classId, floor, { rounds: 20, from, rate: hidingScore });
    assert.ok(score < 1, `floor ${floor}: ${score.toFixed(2)} ${JSON.stringify(build)}`);
  }
});

test("no build lets a hero who dodges only every third blow leave the last guardian barely hurt", () => {
  const answers = careless(3);
  for (const known of FORGIVING) {
    const from = { ...veteran(known.classId, known.purpose), ...known };
    assert.ok(isLegal(from, 3), `${known.classId} is no longer a legal build`);
    const { score, build } = search(known.classId, 3, { rounds: 20, from, answers });
    assert.ok(score < 1.75, `${score.toFixed(2)} ${JSON.stringify(build)}`);
    assert.ok(tradeScore(plain(known.classId), 3, answers) < 1, `a plain ${known.classId} loses`);
  }
});

test("a plain character defeats every guardian by dodging alone, and may miss some of the blows", () => {
  for (const { id } of CLASSES) {
    for (const floor of FLOORS) {
      const { won, health } = fight(plain(id), floor, { answers: () => true });
      assert.ok(won && health === 1, `${id}, floor ${floor}`);
    }
    assert.ok(fight(plain(id), 1, { answers: (blow) => blow % 3 }).won, `${id} may miss every third blow on the first floor`);
  }
});

test("a build pays off for a hero who dodges and hardly helps one who does not", () => {
  for (const [classId, parts] of Object.entries(BUILDS)) {
    const build = { ...plain(classId), ...parts }, dodging = { answers: () => true };
    assert.ok(fight(build, 3, dodging).seconds < fight(plain(classId), 3, dodging).seconds * 0.75, `${classId} fights faster`);
    assert.ok(tradeScore(build, 3) < tradeScore(plain(classId), 3) + 0.1, `${classId} still has to dodge`);
  }
});

test("the search rejects builds that a run could never have", () => {
  const legal = { ...plain("warden"), nodes: ["force", "fury"], items: ["cinder", "hammer"] };
  assert.ok(isLegal(legal, 1));
  for (const wrong of [{ nodes: ["fury"] }, { nodes: ["force", "arcanist-spark"] }, { items: ["cinder", "cinder"] }, { items: ["longbow"] },
    { nodes: ["force", "fury", "kindling", "splinters"] }, { items: ["mirror", "rosary", "pitch", "hood", "aegis", "bloodstone"] }]) {
    assert.ok(!isLegal({ ...legal, ...wrong }, 1), JSON.stringify(wrong));
  }
});

import test from "node:test";
import assert from "node:assert/strict";
import { CLASSES } from "./data.mjs";
import { careless, fight, hidingScore, isLegal, plain, search, tradeScore, veteran } from "./tools/builds.mjs";

const FLOORS = [1, 2, 3];

/** The strongest builds that long searches found, which the short search below starts from. `purpose` buys their web. Renew them with tools/builds.mjs. */
const STRONGEST = [
  { floor: 1, classId: "arcanist", relic: "relic:knot", oaths: ["oath:glass"],
    nodes: ["force", "precision", "pursuit", "reach", "vigor", "glass-cannon"],
    items: ["kiln", "censer", "cord", "fork"],
    purpose: { health: 0.051, damage: 1.9, range: 0.4, speed: 0.31, punish: 2, riposte: 0.92, riposteHeal: 7.9, momentum: 28, momentumStacks: 0.11, bigGame: 0.0039, opener: 7.4, execute: 3.8, lastStand: 49, goldDamage: 2300, lastEmber: 13, killHeal: 3.2, zoneHeal: 0.63, startPoints: 7.2, xpGain: 0.000069, startGold: 0.00033, startItem: 4.2, moving: 6.3, flank: 0.68 } },
  { floor: 2, classId: "arcanist", relic: "relic:knot",
    nodes: ["force", "arcanist-flare", "precision", "vigor", "arcanist-conflagration", "reach", "bulwark", "arcanist-spark", "fury"],
    items: ["gallows", "cinder", "tollknife", "psalter", "lodestone", "kiln", "cord", "hood", "rosary"],
    purpose: { health: 0.73, damage: 4.8, range: 16, speed: 6.1, punish: 0.2, riposte: 2.3, riposteHeal: 0.004, momentum: 4.5, momentumStacks: 1.5, bigGame: 3.7, opener: 5.5, execute: 14, lastStand: 8.6, goldDamage: 1900, lastEmber: 0.23, killHeal: 9.5, zoneHeal: 56, startPoints: 1.4, xpGain: 33, startGold: 0.54, startItem: 7.3, moving: 22, flank: 4.5 } },
  { floor: 3, classId: "arcanist", relic: "relic:knot", oaths: ["oath:glass"],
    nodes: ["glass-cannon", "vigor", "arcanist-flare", "force", "arcanist-conflagration", "haste", "precision", "reach", "arcanist-spark", "pursuit", "fortitude", "bulwark"],
    items: ["cinder", "heart", "censer", "bloodstone", "gallows", "bramble", "mantle", "dagger", "cord", "tollknife", "fork", "coal", "lens", "kiln", "psalter", "mirror", "ward", "net", "coin", "hammer", "brand"],
    purpose: { health: 0.4, damage: 7, range: 2.8, speed: 4.8, punish: 1.4, riposte: 10, riposteHeal: 0.014, momentum: 96, momentumStacks: 1.2, bigGame: 6.5, opener: 1.6, execute: 0.00059, lastStand: 10, goldDamage: 2300, lastEmber: 27, killHeal: 0.55, zoneHeal: 7.7, startPoints: 1.7, xpGain: 13, startGold: 0.0005, startItem: 0.054, moving: 0.013, flank: 3.8 } },
  { floor: 1, classId: "ranger", relic: "relic:primer", oaths: ["oath:glass"],
    nodes: ["barbs", "fury", "glass-cannon", "pursuit", "cull", "reach", "force", "precision"],
    items: ["gallows", "bloodstone", "censer", "cord", "cinder"],
    purpose: { health: 0.0096, damage: 0.18, range: 5.3, speed: 13, punish: 6.6, riposte: 3, riposteHeal: 0.19, momentum: 11, momentumStacks: 2.9, bigGame: 0.29, opener: 9.7, execute: 34, lastStand: 21, goldDamage: 430, lastEmber: 19, killHeal: 0.031, zoneHeal: 5.8, startPoints: 5.4, xpGain: 26, startGold: 0.0014, startItem: 17, moving: 8.3, flank: 0.94 } },
  { floor: 2, classId: "ranger", relic: "relic:primer",
    nodes: ["glass-cannon", "barbs", "pursuit", "reach", "ranger-trail", "fury", "cull", "ranger-quarry", "force", "precision", "ranger-snare"],
    items: ["cord", "gallows", "surcoat", "psalter", "tollknife", "hood", "cinder", "piton", "mantle"],
    purpose: { health: 0.42, damage: 4.5, range: 3.5, speed: 0.27, punish: 0.89, riposte: 1.7, riposteHeal: 0.0021, momentum: 11, momentumStacks: 0.00025, bigGame: 4.7, opener: 5, execute: 15, lastStand: 20, goldDamage: 2900, lastEmber: 39, killHeal: 0.31, zoneHeal: 0.13, startPoints: 1.4, xpGain: 6.4, startGold: 0.0000084, startItem: 14, moving: 7.9, flank: 0.016 } },
  { floor: 3, classId: "ranger", relic: "relic:knot", oaths: ["oath:glass"],
    nodes: ["precision", "glass-cannon", "barbs", "pursuit", "haste", "fury", "sunder", "aftershock", "force", "vigor", "ranger-trail", "reach"],
    items: ["bloodstone", "censer", "bramble", "cinder", "tollknife", "gallows", "cord", "mantle", "hood", "psalter", "heart", "piton", "pitch", "mirror", "lens", "aegis", "stride", "hammer", "candle", "coin", "tether", "fang"],
    purpose: { health: 0.025, damage: 1, range: 0.1, speed: 4.9, punish: 1.2, riposte: 0.91, riposteHeal: 0.052, momentum: 5.8, momentumStacks: 0.19, bigGame: 40, opener: 5, execute: 20, lastStand: 17, goldDamage: 150, lastEmber: 28, killHeal: 3, zoneHeal: 0.82, startPoints: 0.62, xpGain: 8.8, startGold: 0.00049, startItem: 7.3, moving: 1.6, flank: 0.11 } },
  { floor: 1, classId: "warden", relic: "relic:primer",
    nodes: ["warden-weight", "sunder", "vigor", "aftershock", "warden-guard", "force", "fury", "warden-riposte"],
    items: ["hammer", "ram", "psalter", "cord", "heart"],
    purpose: { health: 0.33, damage: 1.7, range: 0.33, speed: 0.77, punish: 0.053, riposte: 11, riposteHeal: 9, momentum: 110, momentumStacks: 0.56, bigGame: 66, opener: 0.0036, execute: 17, lastStand: 0.13, goldDamage: 2200, lastEmber: 18, killHeal: 0.015, zoneHeal: 0.0071, startPoints: 6.6, xpGain: 26, startGold: 0.037, startItem: 0.029, moving: 26, flank: 3.7 } },
  { floor: 2, classId: "warden", relic: "relic:anvil",
    nodes: ["aftershock", "warden-guard", "reach", "vigor", "precision", "warden-weight", "force", "sunder"],
    items: ["psalter", "cord", "hood", "censer", "tollknife", "ram", "bell", "bramble", "mantle", "pennon", "cinder", "gallows"],
    purpose: { health: 0.22, damage: 3.9, range: 2.2, speed: 0.015, punish: 13, riposte: 5.3, riposteHeal: 0.025, momentum: 86, momentumStacks: 0.77, bigGame: 72, opener: 7.5, execute: 28, lastStand: 26, goldDamage: 140, lastEmber: 19, killHeal: 0.83, zoneHeal: 7.6, startPoints: 11, xpGain: 0.48, startGold: 0.11, startItem: 0.000066, moving: 25, flank: 6.9 } },
  { floor: 3, classId: "warden", relic: "relic:knot",
    nodes: ["barbs", "vigor", "aftershock", "sunder", "glass-cannon", "pursuit", "cull", "fury", "reach", "force", "precision"],
    items: ["cinder", "psalter", "pennon", "mantle", "bramble", "boots", "censer", "hammer", "fang", "heart", "hood", "spurs", "cord", "stride", "tollknife", "gallows", "net"],
    purpose: { health: 0.62, damage: 0.079, range: 1.7, speed: 0.27, punish: 5.9, riposte: 3.6, riposteHeal: 0.0011, momentum: 84, momentumStacks: 0.053, bigGame: 31, opener: 2, execute: 0.57, lastStand: 39, goldDamage: 1400, lastEmber: 18, killHeal: 0.43, zoneHeal: 2.7, startPoints: 0.48, xpGain: 20, startGold: 0.0066, startItem: 0.0056, moving: 0.037, flank: 0.092 } },
];

/** The builds that get furthest by hiding behind the shield, found with `--block`. */
const SHIELDED = [
  { floor: 1, classId: "warden", relic: "relic:primer",
    nodes: ["aftershock", "kindling", "sunder", "warden-guard", "force", "warden-weight", "vigor", "fury"],
    items: ["hammer", "heart", "psalter", "ram", "spurs"],
    purpose: { health: 0.52, damage: 7.4, range: 14, speed: 19, punish: 1, riposte: 0.12, riposteHeal: 7.5, momentum: 0.46, momentumStacks: 4.6, bigGame: 10, opener: 11, execute: 8.3, lastStand: 10, goldDamage: 440, lastEmber: 17, killHeal: 8.6, zoneHeal: 1.1, startPoints: 6.6, xpGain: 11, startGold: 0.33, startItem: 5.8, moving: 32, flank: 0.89 } },
  { floor: 1, classId: "warden", relic: "relic:feather",
    nodes: ["vigor", "sunder", "aftershock", "warden-guard", "force", "fury"],
    items: ["hammer", "heart", "psalter", "ram", "cinder", "spurs"],
    purpose: { health: 0.41, damage: 6.4, range: 2.5, speed: 0.0088, punish: 0.0024, riposte: 0.21, riposteHeal: 0.68, momentum: 33, momentumStacks: 3.3, bigGame: 8.6, opener: 0.84, execute: 0.12, lastStand: 0.023, goldDamage: 1800, lastEmber: 18, killHeal: 0.078, zoneHeal: 24, startPoints: 4.6, xpGain: 10, startGold: 0.00015, startItem: 0.37, moving: 0.094, flank: 0.12 } },
  { floor: 2, classId: "warden", relic: "relic:primer",
    nodes: ["bulwark", "haste", "fortitude", "precision", "fury", "force", "cull", "warden-guard", "barbs", "vigor", "reach"],
    items: ["cord", "hood", "boots", "ram", "psalter", "censer", "pennon", "cinder", "heart"],
    purpose: { health: 0.0029, damage: 5.2, range: 0.068, speed: 7, punish: 0.43, riposte: 1.7, riposteHeal: 1.2, momentum: 34, momentumStacks: 1.3, bigGame: 10, opener: 1.9, execute: 15, lastStand: 12, goldDamage: 930, lastEmber: 0.46, killHeal: 2.2, zoneHeal: 0.0024, startPoints: 12, xpGain: 0.0082, startGold: 0.03, startItem: 16, moving: 5.8, flank: 0.35 } },
  { floor: 2, classId: "warden", relic: "relic:primer",
    nodes: ["haste", "fortitude", "force", "vigor", "reach", "barbs", "cull", "fury", "warden-guard", "precision", "bulwark"],
    items: ["cord", "hood", "ram", "censer", "pennon", "cinder", "heart", "boots", "psalter"],
    purpose: { health: 0.0029, damage: 5.2, range: 0.068, speed: 7, punish: 0.43, riposte: 1.7, riposteHeal: 1.2, momentum: 34, momentumStacks: 1.3, bigGame: 10, opener: 1.9, execute: 15, lastStand: 12, goldDamage: 930, lastEmber: 0.46, killHeal: 2.2, zoneHeal: 0.0024, startPoints: 12, xpGain: 0.0082, startGold: 0.03, startItem: 16, moving: 5.8, flank: 0.35 } },
  { floor: 3, classId: "warden", relic: "relic:anvil",
    nodes: ["glass-cannon", "aftershock", "vigor", "precision", "sunder", "fury", "kindling", "pursuit", "force", "warden-weight", "reach", "warden-guard"],
    items: ["psalter", "heart", "censer", "gallows", "cord", "pennon", "fang", "tollknife", "ram", "bell", "spurs", "hammer", "boots", "bramble", "mantle", "hood", "hook", "net"],
    purpose: { health: 0.47, damage: 6.7, range: 2.8, speed: 7.8, punish: 11, riposte: 7.2, riposteHeal: 1.2, momentum: 26, momentumStacks: 1.9, bigGame: 9.5, opener: 3, execute: 0.15, lastStand: 1.6, goldDamage: 1300, lastEmber: 0.77, killHeal: 2.4, zoneHeal: 1.1, startPoints: 7.2, xpGain: 2, startGold: 0.000073, startItem: 4, moving: 0.0086, flank: 8.9 } },
  { floor: 3, classId: "warden", relic: "relic:anvil", oaths: ["oath:glass"],
    nodes: ["force", "haste", "fury", "pursuit", "glass-cannon", "precision", "barbs", "reach", "vigor", "warden-guard", "bulwark"],
    items: ["heart", "cord", "tollknife", "gallows", "hammer", "mantle", "bell", "ram", "psalter", "pennon", "spurs", "censer", "rosary", "gauntlet", "cinder", "bramble", "boots"],
    purpose: { health: 0.62, damage: 0.079, range: 1.7, speed: 0.27, punish: 5.9, riposte: 3.6, riposteHeal: 0.0011, momentum: 84, momentumStacks: 0.053, bigGame: 31, opener: 2, execute: 0.57, lastStand: 39, goldDamage: 1400, lastEmber: 18, killHeal: 0.43, zoneHeal: 2.7, startPoints: 0.48, xpGain: 20, startGold: 0.0066, startItem: 0.0056, moving: 0.037, flank: 0.092 } },
];

/** The builds that forgive a careless player most, found with `--dodge=3`. */
const FORGIVING = [
  { classId: "arcanist", relic: "relic:primer",
    nodes: ["vigor", "arcanist-conflagration", "fury", "arcanist-afterimage", "barbs", "sunder", "arcanist-flare", "precision", "arcanist-spark", "cull", "reach", "aftershock", "force", "haste"],
    items: ["mirror", "mantle", "rosary", "gallows", "censer", "coin", "psalter", "brand", "dagger", "hood", "kiln", "ward", "aegis", "leech", "quiver", "cord", "backbiter", "longbow", "bowl"],
    purpose: { health: 0.75, damage: 2, range: 0.0000038, speed: 16, punish: 0.99, riposte: 5.2, riposteHeal: 0.74, momentum: 110, momentumStacks: 0.0067, bigGame: 50, opener: 0.45, execute: 24, lastStand: 7, goldDamage: 1500, lastEmber: 16, killHeal: 9.7, zoneHeal: 1.2, startPoints: 9.3, xpGain: 3, startGold: 0.0082, startItem: 19, moving: 27, flank: 1.3 } },
  { classId: "arcanist", relic: "relic:knot",
    nodes: ["vigor", "force", "precision", "arcanist-spark", "arcanist-afterimage", "haste", "bulwark", "arcanist-flare", "swift-strikes", "arcanist-conflagration", "sunder", "reach"],
    items: ["censer", "mirror", "mantle", "rosary", "hood", "gallows", "lodestone", "coin", "backbiter", "kiln", "bramble", "brand", "spurs", "coal", "heart", "boots", "net", "longbow", "lens"],
    purpose: { health: 0.34, damage: 2.7, range: 18, speed: 7.7, punish: 2.9, riposte: 8.3, riposteHeal: 3.5, momentum: 0.00076, momentumStacks: 0.072, bigGame: 0.064, opener: 0.69, execute: 24, lastStand: 0.00023, goldDamage: 85, lastEmber: 0.047, killHeal: 0.059, zoneHeal: 52, startPoints: 1.6, xpGain: 0.69, startGold: 0.12, startItem: 17, moving: 35, flank: 8.6 } },
  { classId: "ranger", relic: "relic:knot",
    nodes: ["fortitude", "ranger-stalker", "ranger-quarry", "bulwark", "vigor", "ranger-snare", "force", "cull", "barbs", "sunder", "fury", "ranger-trail"],
    items: ["aegis", "hammer", "tollknife", "coin", "cinder", "candle", "gallows", "phial", "hood", "dagger", "ward", "cord", "mantle", "lens", "spurs", "surcoat", "piton", "bell", "longbow", "quiver"],
    purpose: { health: 0.33, damage: 6.5, range: 13, speed: 9.4, punish: 50, riposte: 12, riposteHeal: 8.6, momentum: 0.026, momentumStacks: 0.089, bigGame: 51, opener: 0.16, execute: 5, lastStand: 15, goldDamage: 2700, lastEmber: 0.03, killHeal: 0.00026, zoneHeal: 0.000067, startPoints: 6.5, xpGain: 3.5, startGold: 0.38, startItem: 1.3, moving: 2.5, flank: 10 } },
  { classId: "ranger", relic: "relic:knot",
    nodes: ["bulwark", "reach", "vigor", "barbs", "force", "fortitude", "ranger-stalker", "sunder", "fury", "cull", "ranger-quarry", "ranger-trail"],
    items: ["aegis", "phial", "hammer", "tollknife", "bramble", "bell", "coin", "psalter", "hood", "surcoat", "cinder", "coal", "dagger", "candle", "mantle", "tether"],
    purpose: { health: 0.33, damage: 6.5, range: 13, speed: 9.4, punish: 50, riposte: 12, riposteHeal: 8.6, momentum: 0.026, momentumStacks: 0.089, bigGame: 51, opener: 0.16, execute: 5, lastStand: 15, goldDamage: 2700, lastEmber: 0.03, killHeal: 0.00026, zoneHeal: 0.000067, startPoints: 6.5, xpGain: 3.5, startGold: 0.38, startItem: 1.3, moving: 2.5, flank: 10 } },
  { classId: "warden", relic: "relic:primer",
    nodes: ["vigor", "fury", "warden-guard", "barbs", "fortitude", "warden-weight", "warden-reprisal", "reach", "bulwark", "warden-break", "force", "warden-riposte", "warden-bastion", "sunder"],
    items: ["gallows", "mantle", "rosary", "cinder", "spurs", "dagger", "ram", "ward", "censer", "aegis", "bell", "mirror", "candle", "hammer", "brand", "fang", "bowl", "heart"],
    purpose: { health: 0.26, damage: 1.4, range: 0.013, speed: 0.81, punish: 0.086, riposte: 9.9, riposteHeal: 1.7, momentum: 20, momentumStacks: 0.000088, bigGame: 73, opener: 0.59, execute: 31, lastStand: 6.8, goldDamage: 1000, lastEmber: 1.8, killHeal: 0.22, zoneHeal: 30, startPoints: 13, xpGain: 26, startGold: 0.14, startItem: 3.9, moving: 13, flank: 2.5 } },
  { classId: "warden", relic: "relic:primer",
    nodes: ["fury", "bulwark", "warden-guard", "warden-weight", "vigor", "warden-bastion", "barbs", "reach", "warden-reprisal", "warden-break", "warden-riposte", "force", "cull", "fortitude"],
    items: ["bramble", "rosary", "aegis", "hood", "mirror", "cinder", "mantle", "fang", "tollknife", "gallows", "boots", "bowl", "net", "gauntlet", "heart", "backbiter", "hammer", "pitch", "coal", "bell", "candle"],
    purpose: { health: 0.26, damage: 0.097, range: 13, speed: 0.018, punish: 1.6, riposte: 2.3, riposteHeal: 0.23, momentum: 22, momentumStacks: 0.82, bigGame: 18, opener: 4.8, execute: 49, lastStand: 1.7, goldDamage: 2200, lastEmber: 0.26, killHeal: 0.06, zoneHeal: 7.5, startPoints: 0.57, xpGain: 0.099, startGold: 0.22, startItem: 13, moving: 1.3, flank: 0.0029 } },
];

/** One build of dodging per class. */
const BUILDS = {
  warden: { nodes: ["force", "warden-guard", "warden-riposte", "warden-reprisal"], items: ["dagger", "ward", "mirror"] },
  arcanist: { nodes: ["force", "arcanist-spark", "arcanist-afterimage", "arcanist-clarity"], items: ["rosary", "mirror", "bramble"] },
  ranger: { nodes: ["force", "ranger-trail", "ranger-quarry", "ranger-snare"], items: ["gallows", "tollknife", "net", "brand"] },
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

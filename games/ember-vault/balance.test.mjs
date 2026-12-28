import test from "node:test";
import assert from "node:assert/strict";
import { CLASSES } from "./data.mjs";
import { careless, fight, isLegal, plain, search, tradeScore, veteran } from "./tools/builds.mjs";

const FLOORS = [1, 2, 3];

/** The strongest builds that long searches found, which the short search below starts from. Renew them with tools/builds.mjs. */
const STRONGEST = [
  { floor: 1, classId: "ranger", relic: "relic:nail", oaths: ["oath:glass"],
    nodes: ["glass-cannon", "precision", "reach", "pursuit", "force"],
    items: ["tollknife", "censer", "psalter", "surcoat"] },
  { floor: 2, classId: "warden", relic: "relic:primer",
    nodes: ["barbs", "warden-guard", "warden-weight", "cull", "warden-riposte", "vigor", "force", "bulwark", "fury"],
    items: ["psalter", "cord", "gallows", "heart", "tollknife", "cinder", "censer", "hood", "dagger", "bowl", "fang", "pitch"] },
  { floor: 2, classId: "warden", relic: "relic:primer", oaths: ["oath:hoard"],
    nodes: ["fury", "barbs", "reach", "cull", "force", "vigor", "warden-guard", "precision", "warden-riposte"],
    items: ["psalter", "tollknife", "censer", "heart", "cord", "fang", "surcoat", "gallows", "boots", "hood", "aegis"] },
  { floor: 2, classId: "ranger", relic: "relic:primer",
    nodes: ["precision", "barbs", "ranger-stalker", "reach", "ranger-trail", "cull", "vigor", "force", "fury"],
    items: ["gallows", "cinder", "tollknife", "cord", "hood", "hammer", "bell", "heart", "stride", "ward", "censer"] },
  { floor: 1, classId: "warden", relic: "relic:feather",
    nodes: ["warden-bastion", "force", "warden-guard", "kindling", "fury"],
    items: ["psalter", "bell", "fang", "censer", "tollknife"] },
  { floor: 2, classId: "ranger", relic: "relic:ember", oaths: ["oath:hoard"],
    nodes: ["reach", "precision", "ranger-trail", "vigor", "ranger-volley", "force", "ranger-longshot"],
    items: ["surcoat", "psalter", "cinder", "bell", "hammer", "hood", "tollknife", "censer", "lens", "candle", "gallows", "brand", "rosary"] },
  { floor: 1, classId: "ranger", relic: "relic:feather",
    nodes: ["fury", "ranger-stalker", "ranger-trail", "barbs", "force"],
    items: ["cinder", "censer", "tollknife", "heart", "psalter", "gallows", "surcoat"] },
  { floor: 1, classId: "warden", relic: "relic:nail", oaths: ["oath:glass"],
    nodes: ["fury", "kindling", "warden-guard", "force", "warden-riposte"],
    items: ["cord", "tollknife", "coal", "hook", "censer"] },
  { floor: 1, classId: "arcanist", relic: "relic:feather", oaths: ["oath:glass"],
    nodes: ["force", "glass-cannon", "pursuit", "precision", "reach"],
    items: ["cord", "psalter", "censer", "cinder", "gallows", "heart"] },
  { floor: 1, classId: "arcanist", relic: "relic:nail",
    nodes: ["force", "reach", "precision", "vigor"],
    items: ["surcoat", "cord", "cinder", "heart", "hood"] },
  { floor: 2, classId: "arcanist", relic: "relic:primer",
    nodes: ["force", "vigor", "bulwark", "fortitude", "iron-oath", "fury", "kindling", "reach"],
    items: ["surcoat", "hood", "gallows", "hammer", "fang", "tollknife", "cord", "bell"] },
  { floor: 2, classId: "arcanist", relic: "relic:ember",
    nodes: ["force", "cull", "arcanist-spark", "arcanist-pyre", "fury", "vigor", "barbs"],
    items: ["cinder", "cord", "censer", "hammer", "gallows", "bell", "tollknife", "mantle", "bramble", "coin", "longbow", "ward"] },
  { floor: 3, classId: "arcanist", relic: "relic:nail",
    nodes: ["force", "reach", "precision", "pursuit", "glass-cannon", "fury", "barbs", "vigor", "bulwark"],
    items: ["surcoat", "cord", "gallows", "cinder", "bramble", "heart", "mantle", "bowl", "coin", "hood", "net", "fang", "tollknife", "hammer", "aegis"] },
  { floor: 3, classId: "ranger", relic: "relic:nail",
    nodes: ["force", "reach", "precision", "pursuit", "glass-cannon", "fury", "barbs", "ranger-trail", "ranger-volley"],
    items: ["cinder", "heart", "gallows", "bramble", "mantle", "cord", "tollknife", "boots", "brand", "bell", "leech", "rosary", "bowl", "net", "surcoat"] },
  { floor: 3, classId: "warden", relic: "relic:feather",
    nodes: ["force", "fury", "kindling", "reach", "precision", "haste", "warden-guard", "warden-weight", "vigor"],
    items: ["tollknife", "surcoat", "cord", "mantle", "bramble", "gallows", "boots", "heart", "leech", "spurs", "bell", "stride"] },
];

/** The builds that forgive a careless player most, found with `--dodge=3`. */
const FORGIVING = [
  { classId: "warden", relic: "relic:primer", oaths: ["oath:hoard"],
    nodes: ["vigor", "bulwark", "fortitude", "reach", "warden-riposte", "warden-guard", "iron-oath", "precision", "force", "warden-reprisal", "pursuit", "warden-weight"],
    items: ["aegis", "rosary", "ward", "psalter", "mirror", "censer", "gallows", "hood", "stride", "mantle", "boots", "coin", "cord", "net", "leech", "pitch", "heart"] },
  { classId: "warden", relic: "relic:primer",
    nodes: ["force", "iron-oath", "kindling", "warden-riposte", "aftershock", "fury", "vigor", "sunder", "fortitude", "warden-weight", "warden-guard", "bulwark"],
    items: ["ward", "aegis", "hood", "brand", "censer", "phial", "mirror", "mantle", "surcoat", "rosary", "coin", "candle", "stride", "cinder"] },
  { classId: "ranger", relic: "relic:jaw",
    nodes: ["ranger-trail", "precision", "pursuit", "force", "ranger-volley", "vigor", "reach", "ranger-longshot", "ranger-stalker", "fury"],
    items: ["coin", "cinder", "censer", "psalter", "dagger", "mirror", "candle", "cord", "hood", "aegis", "ward", "mantle", "tollknife", "heart", "rosary", "longbow"] },
  { classId: "warden", relic: "relic:nail", oaths: ["oath:glass", "oath:hoard"],
    nodes: ["vigor", "warden-riposte", "glass-cannon", "reach", "fortitude", "warden-guard", "force", "bulwark", "pursuit", "precision"],
    items: ["rosary", "coin", "fang", "phial", "tollknife", "surcoat", "hood", "candle", "aegis", "gallows", "cinder", "stride", "pitch", "net"] },
  { classId: "ranger", relic: "relic:primer", oaths: ["oath:glass"],
    nodes: ["ranger-trail", "fury", "ranger-volley", "bulwark", "fortitude", "barbs", "vigor", "ranger-stalker", "precision", "force", "ranger-quarry", "reach"],
    items: ["coin", "aegis", "surcoat", "cinder", "ward", "brand", "bell"] },
  { classId: "arcanist", relic: "relic:nail",
    nodes: ["force", "fury", "barbs", "cull", "vigor", "bulwark", "fortitude", "reach", "precision"],
    items: ["aegis", "hood", "bloodstone", "heart", "coal", "brand", "hammer", "mirror", "bell", "leech", "fang", "dagger", "mantle", "rosary"] },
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
    const from = { ...veteran(known.classId), ...known };
    assert.ok(isLegal(from, floor), `${known.classId}, floor ${floor}, is no longer a legal build`);
    const { score, build } = search(known.classId, floor, { rounds: 30, from });
    assert.ok(score < 1, `floor ${floor}: ${score.toFixed(2)} ${JSON.stringify(build)}`);
  }
});

test("no build lets a hero who dodges only every third blow leave the last guardian barely hurt", () => {
  const answers = careless(3);
  for (const known of FORGIVING) {
    const from = { ...veteran(known.classId), ...known };
    assert.ok(isLegal(from, 3), `${known.classId} is no longer a legal build`);
    const { score, build } = search(known.classId, 3, { rounds: 20, from, answers });
    assert.ok(score < 1.67, `${score.toFixed(2)} ${JSON.stringify(build)}`);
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
    assert.ok(fight(build, 3, dodging).seconds < fight(plain(classId), 3, dodging).seconds * 0.7, `${classId} fights faster`);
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

import test from "node:test";
import assert from "node:assert/strict";
import { createEventBus } from "../../template/src/core/event-bus.js";
import { createMetaProgression } from "../../template/src/rpg/index.js";
import { ENEMY_ATTACKS, insideArea } from "./attacks.mjs";
import { createEnemyAttack, updateEnemyAttack } from "./combat.mjs";
import { BOSSES, CLASSES } from "./data.mjs";
import { BUILD_LIMIT, EFFECT_TEXT, LEGACY_META_TREE, META_TREE, REGIONS } from "./meta-tree.mjs";
import { buyNode, canRefund, createPassives, enemyScale, healedTo, isBehind, ownedNodes, refundAll, refundLegacy, refundNode, runEmbers, slotsUsed } from "./passives.mjs";
import { applyEffects, canBuyNode } from "./rules.mjs";
import { wardenPlan } from "./warden-plan.mjs";

const byId = new Map(META_TREE.map((node) => [node.id, node]));
const newMeta = (embers, unlocks = []) => createMetaProgression(createEventBus(), { currencies: { embers }, unlocks });
const BASE = { health: 100, damage: 10, range: 2, speed: 4, enemyMultiplier: 1, rewardMultiplier: 1 };

function checkGraph(nodes) {
  const all = new Map(nodes.map((node) => [node.id, node]));
  assert.equal(all.size, nodes.length, "ids are unique");
  const reached = new Set(nodes.filter((node) => node.start).map(({ id }) => id));
  for (const id of reached) for (const next of all.get(id).links) reached.add(next);
  assert.deepEqual(nodes.filter(({ id }) => !reached.has(id)), []);
  const lines = [];
  for (const node of nodes) {
    assert.equal(new Set(node.links).size, node.links.length);
    for (const id of node.links) {
      assert.ok(id !== node.id && all.get(id)?.links.includes(node.id), `${node.id} and ${id} link both ways`);
      if (node.id < id) lines.push([node, all.get(id)]);
    }
    for (const other of nodes) if (other !== node) {
      assert.ok(Math.hypot(node.x - other.x, node.y - other.y) >= 48, `${node.id} overlaps ${other.id}`);
    }
  }
  const side = (a, b, c) => Math.sign((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x));
  for (const [i, [a, b]] of lines.entries()) {
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    for (const node of nodes) if (node !== a && node !== b) {
      const along = ((node.x - a.x) * (b.x - a.x) + (node.y - a.y) * (b.y - a.y)) / length;
      assert.ok(along < 0 || along > length || Math.abs((b.x - a.x) * (node.y - a.y) - (b.y - a.y) * (node.x - a.x)) / length > 24,
        `${a.id} to ${b.id} runs under ${node.id}`);
    }
    for (const [c, d] of lines.slice(i + 1)) if (new Set([a, b, c, d]).size === 4) {
      assert.ok(side(a, b, c) === side(a, b, d) || side(c, d, a) === side(c, d, b), `${a.id}-${b.id} crosses ${c.id}-${d.id}`);
    }
  }
}

test("the permanent tree is one readable web: reachable, linked both ways, nothing overlapping or crossing", () => {
  assert.ok(META_TREE.length >= 150 && META_TREE.length <= 200);
  checkGraph(META_TREE);
  checkGraph(wardenPlan(META_TREE).all);
  const regions = new Set(REGIONS.map(({ id }) => id));
  for (const node of META_TREE) {
    assert.ok(regions.has(node.region) && node.name && node.cost > 0);
    assert.ok([undefined, "notable", "keystone", "hardship"].includes(node.kind));
    for (const key of Object.keys(node.effects)) assert.ok(EFFECT_TEXT[key], `${node.id} uses unknown effect ${key}`);
    assert.doesNotMatch(node.description, /undefined|NaN/);
  }
});

test("every notable and keystone can be reached by at least two routes", () => {
  for (const node of META_TREE.filter(({ kind }) => kind === "notable" || kind === "keystone")) {
    for (const cut of META_TREE.filter(({ id, start }) => start && id !== node.id)) {
      const reached = new Set(META_TREE.filter(({ id, start }) => start && id !== cut.id).map(({ id }) => id));
      for (const id of reached) for (const next of byId.get(id).links) if (next !== cut.id) reached.add(next);
      assert.ok(reached.has(node.id), `${node.id} depends on ${cut.id}`);
    }
  }
});

test("hardship always pays, and nothing else but keystones carries a price", () => {
  const worse = (key, value) => (["enemyMultiplier", "enemyHealth", "enemyDamage", "enemySpeed", "guardianPower", "elites", "damageTaken", "goldLoss", "noHeal", "healCap", "noShop"].includes(key) ? value > 0 : value < 0);
  for (const { id, kind, effects } of META_TREE) {
    const bad = Object.entries(effects).filter(([key, value]) => worse(key, value));
    if (kind === "hardship") assert.ok(bad.length && effects.rewardMultiplier > 0, id);
    else assert.equal(bad.length > 0, kind === "keystone", id);
  }
});

test("buying needs a start node or any owned neighbour, embers, and a free build slot", () => {
  const meta = newMeta(4);
  assert.equal(buyNode(meta, "duel-path-1"), false);
  assert.equal(buyNode(meta, "counterstep"), true);
  assert.equal(buyNode(meta, "counterstep"), false);
  assert.equal(buyNode(meta, "duel-path-1"), true);
  assert.equal(buyNode(meta, "duel-path-2"), false, "no embers left");
  const rich = newMeta(9999);
  for (let bought = true; bought;) bought = META_TREE.some((node) => node.kind !== "hardship" && buyNode(rich, node.id));
  assert.equal(slotsUsed(ownedNodes(rich)), BUILD_LIMIT);
  const hardship = META_TREE.find(({ id, kind }) => kind === "hardship" && canBuyNode(META_TREE, ownedNodes(rich), id));
  assert.ok(buyNode(rich, hardship.id), "hardship needs no slot");
  assert.equal(slotsUsed(ownedNodes(rich)), BUILD_LIMIT);
});

test("refunds return the full price and never strand another node", () => {
  const meta = newMeta(20, ["floor:3", "relic:ember"]);
  for (const id of ["counterstep", "duel-path-1", "duel-path-2"]) assert.ok(buyNode(meta, id));
  assert.equal(refundNode(meta, "duel-path-1"), 0);
  assert.equal(refundNode(meta, "counterstep"), 0);
  assert.equal(refundNode(meta, "duel-path-2"), 2);
  assert.ok(buyNode(meta, "sure-footing") && buyNode(meta, "light-step"));
  assert.equal(canRefund(ownedNodes(meta), "sure-footing"), true, "both sides have their own start");
  refundAll(meta);
  assert.equal(meta.getCurrency("embers"), 20);
  assert.deepEqual(ownedNodes(meta), []);
  assert.ok(meta.isUnlocked("floor:3") && meta.isUnlocked("relic:ember"));
});

test("old upgrades become their price in embers once, and new ids never reuse theirs", () => {
  assert.ok(LEGACY_META_TREE.every(({ id }) => !byId.has(id)));
  const meta = newMeta(1, ["meta:kindle", "meta:edge", "meta:ordeal", "subclass:warden", "item:fang"]);
  assert.equal(refundLegacy(meta), 8);
  assert.equal(refundLegacy(meta), 0);
  assert.deepEqual(meta.serialize(), { unlocks: ["subclass:warden", "item:fang"], currencies: { embers: 9 } });
  const full = newMeta(0, LEGACY_META_TREE.map(({ id }) => `meta:${id}`));
  assert.equal(refundLegacy(full), 50);
});

test("embers pay for guardians, and hardship does not pay for dying in the first zone", () => {
  const pay = (floor, guardians, multiplier = 1) => runEmbers({ floor, guardians, multiplier });
  assert.deepEqual([pay(1, 0), pay(1, 1), pay(2, 1), pay(2, 2), pay(3, 2), pay(3, 3)], [3, 6, 9, 12, 15, 18]);
  assert.equal(pay(1, 0, 4), 3);
  assert.equal(pay(2, 2, 2), 21);
});

test("each hit bonus applies only in its moment", () => {
  const player = { x: 0, z: 0, hp: 100, gold: 30 }, target = { x: 0, z: 1, hp: 50, maxHp: 100 };
  const hit = (effects, { attack, moving = false, foe = target, hero = player, passives = createPassives() } = {}) =>
    Math.round(passives.strike({ ...BASE, ...effects }, { target: foe, player: hero, attack, moving }).amount * 100) / 100;
  const recovering = { attack: {}, windup: 0, area: { dx: 0, dz: -1 } }, winding = { ...recovering, windup: 0.3 }, away = { ...recovering, area: { dx: 0, dz: 1 } };
  assert.equal(hit({}), 10);
  assert.deepEqual([hit({ punish: 0.4, offTempo: -0.25 }, { attack: recovering }), hit({ punish: 0.4, offTempo: -0.25 }, { attack: winding }), hit({ offTempo: -0.25 })], [14, 7.5, 7.5]);
  assert.deepEqual([hit({ flank: 0.4, front: -0.2 }, { attack: away }), hit({ flank: 0.4, front: -0.2 }, { attack: recovering }), hit({ flank: 0.4 })], [14, 8, 10]);
  assert.equal(isBehind({ attack: null, area: null }, target, player), false);
  assert.deepEqual([hit({ moving: 0.2, still: -0.25 }, { moving: true }), hit({ moving: 0.2, still: -0.25 })], [12, 7.5]);
  assert.deepEqual([hit({ opener: 0.5 }), hit({ opener: 0.5 }, { foe: { ...target, hp: 100 } })], [10, 15]);
  assert.deepEqual([hit({ execute: 0.5 }), hit({ execute: 0.5 }, { foe: { ...target, hp: 29 } })], [10, 15]);
  assert.deepEqual([hit({ lastStand: 0.5 }), hit({ lastStand: 0.5 }, { hero: { ...player, hp: 50 } })], [10, 15]);
  assert.deepEqual([hit({ bigGame: 0.1, smallGame: -0.2 }), hit({ bigGame: 0.1, smallGame: -0.2 }, { foe: { ...target, boss: true } })], [8, 11]);
  assert.deepEqual([hit({ goldDamage: 0.01 }), hit({ goldDamage: 0.01 }, { hero: { ...player, gold: 900 } })], [13, 15]);
});

test("ripostes are spent by one hit, and a streak ends on being hit or on waiting", () => {
  const player = { x: 0, z: 0, hp: 100 }, target = { x: 0, z: 1, hp: 50, maxHp: 100 }, passives = createPassives();
  const strike = (effects) => passives.strike({ ...BASE, ...effects }, { target, player });
  passives.evaded();
  assert.deepEqual(strike({ riposte: 0.5, riposteHeal: 2 }), { amount: 15, heal: 2 });
  assert.deepEqual(strike({ riposte: 0.5, riposteHeal: 2 }), { amount: 10, heal: 0 });
  passives.evaded();
  passives.update(2.1);
  assert.equal(strike({ riposte: 0.5 }).amount, 10);
  const streak = { momentum: 0.1 };
  for (let i = 0; i < 9; i++) strike(streak);
  assert.equal(strike(streak).amount, 15);
  assert.equal(strike({ ...streak, momentumStacks: 3 }).amount, 18);
  passives.suffer(BASE, player, 5);
  assert.equal(strike(streak).amount, 10);
  strike(streak);
  passives.update(4.1);
  assert.equal(strike(streak).amount, 10);
});

test("the last ember works once, and healing obeys its keystones", () => {
  const passives = createPassives(), player = { hp: 20, gold: 40 }, a = { ...BASE, lastEmber: 1, damageTaken: 0.5, goldLoss: 0.25 };
  assert.equal(passives.suffer(a, player, 10), 15);
  assert.equal(player.gold, 30);
  assert.equal(passives.suffer(a, player, 30), 19);
  assert.equal(passives.suffer(a, player, 30), 45);
  assert.equal(healedTo(BASE, 90, 25), 100);
  assert.equal(healedTo(BASE, 0, 25), 0);
  assert.equal(healedTo({ ...BASE, noHeal: 1 }, 40, 25), 40);
  assert.deepEqual([healedTo({ ...BASE, healCap: 1 }, 40, 25), healedTo({ ...BASE, healCap: 1 }, 80, 25)], [50, 80]);
});

/** The strongest nodes for some goal, ignoring links: no real build of this size can score higher. */
function bestCase(score) {
  const worth = (node) => score(node.effects);
  return META_TREE.filter((node) => node.kind !== "hardship" && worth(node) > 0).sort((a, b) => worth(b) - worth(a)).slice(0, BUILD_LIMIT);
}

/** A hero stands in front of a guardian, attacks as fast as possible and never dodges or steps away. */
function trade(hero, boss, nodes) {
  const a = applyEffects({ ...BASE, health: hero.health, damage: hero.damage }, nodes), passives = createPassives();
  const player = { x: 0, z: 1.8, hp: a.health, gold: 50 }, enemy = { ...boss, x: 0, z: 0, boss: true };
  const scale = enemyScale(a, true), dt = 1 / 60, state = createEnemyAttack(1), { attacks, rest } = ENEMY_ATTACKS[boss.id];
  Object.assign(enemy, { hp: boss.health * scale.health, maxHp: boss.health * scale.health });
  for (let time = 0, swing = 0; enemy.hp > 0; time += dt, swing -= dt) {
    passives.update(dt);
    if (swing <= 0) { swing = 0.4; enemy.hp -= passives.strike(a, { target: enemy, attack: state, player, moving: true }).amount; }
    if (updateEnemyAttack(state, dt, { attacks, rest, enemy, target: player, canStart: true }) === "impact" && insideArea(state.area, player)) {
      player.hp -= passives.suffer(a, player, boss.damage * scale.damage * state.attack.damage);
    }
    if (player.hp <= 0) return enemy.hp / enemy.maxHp;
  }
  return 0;
}

test("no build of permanent passives lets a hero ignore a guardian's attacks", () => {
  for (const hero of CLASSES) for (const boss of BOSSES) {
    let closest = 1;
    for (let w = 0; w <= 1.001; w += 0.1) {
      const nodes = bestCase((e) => w * (e.health ?? 0) / hero.health + (1 - w) * ((e.damage ?? 0) / hero.damage + (e.bigGame ?? 0)
        + (e.punish ?? 0) * 0.5 + (e.offTempo ?? 0) * 0.5 + (e.lastStand ?? 0) * 0.5 + (e.goldDamage ?? 0) * 25 + (e.moving ?? 0) + (e.execute ?? 0) * 0.3 + (e.momentum ?? 0)));
      for (const build of [nodes, [byId.get("last-ember"), ...nodes.slice(1)]]) closest = Math.min(closest, trade(hero, boss, build));
    }
    if (process.env.SHOW_BALANCE) console.log(hero.id, boss.id, "left without tree", trade(hero, boss, []).toFixed(2), "best build", closest.toFixed(2));
    assert.ok(closest > 0.1, `${hero.id} beats ${boss.id} without dodging`);
  }
});

test("raw strength from the whole tree stays small, and even a perfect moment is bounded", () => {
  const most = (key) => bestCase((e) => e[key] ?? 0).reduce((sum, { effects }) => sum + effects[key], 0);
  if (process.env.SHOW_BALANCE) console.log(Object.fromEntries(["health", "damage", "speed", "range", "killHeal", "zoneHeal", "startPoints"].map((key) => [key, most(key)])));
  assert.ok(most("health") <= 75);
  assert.ok(most("damage") <= 9);
  assert.ok(most("speed") <= 0.8);
  assert.ok(most("range") <= 0.5);
  // One hit that is a riposte, from behind, into a recovery, at the end of a full streak, at half health, against a guardian.
  const peak = Math.max(...["opener", "execute"].map((only) => {
    const worth = (e) => ["punish", "riposte", "flank", "lastStand", "bigGame", "moving", only].reduce((sum, key) => sum + (e[key] ?? 0), (e.momentum ?? 0) * 8 + (e.goldDamage ?? 0) * 50);
    return bestCase(worth).reduce((sum, { effects }) => sum + worth(effects), 1);
  }));
  if (process.env.SHOW_BALANCE) console.log("peak hit", peak);
  assert.ok(peak <= 5);
  const worst = applyEffects(BASE, META_TREE.filter(({ kind }) => kind === "hardship"));
  if (process.env.SHOW_BALANCE) console.log("all hardship", enemyScale(worst), enemyScale(worst, true), worst.rewardMultiplier);
  assert.ok(enemyScale(worst, true).damage <= 2.5 && worst.rewardMultiplier <= 4.5);
});

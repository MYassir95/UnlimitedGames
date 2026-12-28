import { ENEMY_ATTACKS, insideArea } from "./attacks.mjs";
import { advancePlayerAttack, cancelPlayerAttack, createEnemyAttack, startPlayerAttack, updateEnemyAttack } from "./combat.mjs";
import { createGuard, guardBlow, isBlockable, updateGuard } from "./guard.mjs";
import { BUILD_LIMIT, META_TREE } from "./meta-tree.mjs";
import { createPassives, enemyScale, heroStats } from "./passives.mjs";
import { canBuyNode, runTreeFor, takesSlot } from "./rules.mjs";

/* Balance tools for the tests, not used by the game: strong builds that can really be bought, and a fight without skill. */

const byId = new Map(META_TREE.map((node) => [node.id, node]));

/** Grows a build along links, always taking the route with the most worth per build slot. */
export function connectedBuild(worth, limit = BUILD_LIMIT) {
  const owned = new Set();
  let slots = 0;
  while (true) {
    // Fewest slots from the owned nodes, or from any start node, to every other node.
    const cost = new Map(), from = new Map(), queue = [];
    const reach = (node, before, spent) => {
      const total = spent + (owned.has(node.id) ? 0 : takesSlot(node) ? 1 : 0.01);
      if (total >= (cost.get(node.id) ?? Infinity)) return;
      cost.set(node.id, total); from.set(node.id, before); queue.push(node);
    };
    for (const node of META_TREE) if (node.start || owned.has(node.id)) reach(node, null, 0);
    while (queue.length) { const node = queue.shift(); for (const id of node.links) reach(byId.get(id), node, cost.get(node.id)); }
    let best = null, bestRate = 0;
    for (const node of META_TREE) if (!owned.has(node.id)) {
      const route = [];
      for (let at = node; at && !owned.has(at.id); at = from.get(at.id)) route.push(at);
      const used = route.filter(takesSlot).length, rate = route.reduce((sum, step) => sum + worth(step), 0) / Math.max(1, used);
      if (slots + used <= limit && rate > bestRate) { best = route; bestRate = rate; }
    }
    if (!best) return [...owned].map((id) => byId.get(id));
    for (const node of best) { owned.add(node.id); if (takesSlot(node)) slots++; }
  }
}

/** Every way to spend `points` in the tree of a run; fewer if the tree runs out. */
export function runBuilds(hero, points) {
  const tree = runTreeFor(hero.id, true), start = [];
  let builds = new Map([["", start]]);
  for (let spent = 0; spent < Math.min(points, tree.length); spent++) {
    const next = new Map();
    for (const build of builds.values()) for (const node of tree) {
      if (build.includes(node) || !canBuyNode(tree, build.map(({ id }) => id), node.id)) continue;
      const grown = tree.filter((other) => other === node || build.includes(other));
      next.set(grown.map(({ id }) => id).join(), grown);
    }
    builds = next;
  }
  return [...builds.values()];
}

/**
 * How much of a guardian's health a hero deals before dying when he stands in front of it, attacks as fast as
 * possible, and never dodges or steps away. With `shield` he also blocks every blow he can, but never times one.
 * `left` is the share of his health he has at the end. Moving and carrying 50 gold are assumed, since neither takes
 * skill. Swings land late and are lost to a raised shield, as in the game: without that he wins too easily.
 */
export function fightWithoutSkill(hero, boss, nodes, { shield = false, others = [] } = {}) {
  const a = heroStats(hero, nodes, others), passives = createPassives();
  const scale = enemyScale(a, true), maxHp = boss.health * scale.health, dt = 1 / 60;
  const player = { x: 0, z: 1.8, hp: a.health, gold: 50 }, enemy = { ...boss, x: 0, z: 0, boss: true, hp: maxHp, maxHp };
  const state = createEnemyAttack(1), guard = createGuard(a.guardPoints), swing = { cooldown: 0, pending: 0 }, { attacks, rest } = ENEMY_ATTACKS[boss.id];
  while (player.hp > 0 && enemy.hp > 0) {
    passives.update(dt);
    // The shield goes up at the first sign of a blow it can stop, much too early to be timed.
    if (shield && updateGuard(guard, dt, { held: state.windup > 0 && isBlockable(state.area.shape) }, a)) cancelPlayerAttack(swing);
    if (advancePlayerAttack(swing, dt)) enemy.hp -= passives.strike(a, { target: enemy, attack: state, player, moving: true }).amount;
    if (!guard.raised && swing.cooldown <= 0) startPlayerAttack(swing);
    if (updateEnemyAttack(state, dt, { attacks, rest, enemy, target: player, canStart: true }) === "impact" && insideArea(state.area, player)) {
      const damage = boss.damage * scale.damage * state.attack.damage;
      const blow = guardBlow(guard, { damage, from: enemy, hero: player, facing: { x: 0, z: -1 }, shape: state.area.shape }, a);
      player.hp -= passives.suffer(a, player, blow.damage, blow.result ? damage : 0);
    }
  }
  return { dealt: 1 - Math.max(0, enemy.hp) / maxHp, left: Math.max(0, player.hp) / a.health };
}

const total = (nodes, key) => nodes.reduce((sum, { effects }) => sum + (effects[key] ?? 0), 0);

/**
 * Tries many weightings of the effects that count in such a fight, and returns the strongest build found. `points` are
 * the levels gained in the run; the permanent tree may add more. `tries: 0` leaves the permanent tree out.
 */
export function strongestWithoutSkill(hero, boss, { tries = 80, shield = false, points = 0, others = [] } = {}) {
  let seed = 7, best = { score: -1, nodes: [] };
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647, trees = new Map(tries ? [] : [["", []]]), builds = new Map();
  for (let i = 0; i < tries; i++) {
    const w = { health: 2 * random() / hero.health, damage: 2 * random() / hero.damage, bigGame: 2 * random(), moving: 2 * random(), punish: 1.5 * random(),
      offTempo: random(), goldDamage: 100 * random(), execute: random(), lastStand: 1.5 * random(), momentum: 4 * random(), lastEmber: 0.3 * random(),
      startPoints: points ? (i % 3) * 0.15 : 0 };
    const nodes = connectedBuild((node) => Object.entries(node.effects).reduce((sum, [key, value]) => sum + (w[key] ?? 0) * value, node.kind === "hardship" ? -0.15 : 0));
    trees.set(nodes.map(({ id }) => id).sort().join(), nodes);
  }
  const runs = (tree) => {
    const spend = points && points + total(tree, "startPoints") + Math.round(total(tree, "xpGain") * 4);
    if (!builds.has(spend)) builds.set(spend, runBuilds(hero, spend));
    return builds.get(spend);
  };
  const attempt = (tree, run) => {
    const nodes = [...tree, ...run], fight = fightWithoutSkill(hero, boss, nodes, { shield, others }), score = fight.dealt + fight.left;
    if (score > best.score) best = { ...fight, score, nodes };
    return score;
  };
  // A few passives of the run rank the permanent trees; only the best of those meet all of them.
  const ranked = [...trees.values()].map((tree) => {
    const all = runs(tree), step = Math.ceil(all.length / 6);
    return { tree, score: Math.max(...all.filter((_, i) => i % step === 0).map((run) => attempt(tree, run))) };
  }).sort((a, b) => b.score - a.score);
  if (points) for (const { tree } of ranked.slice(0, 8)) for (const run of runs(tree)) attempt(tree, run);
  return best;
}

import { ENEMY_ATTACKS, insideArea } from "./attacks.mjs";
import { createEnemyAttack, updateEnemyAttack } from "./combat.mjs";
import { BUILD_LIMIT, META_TREE } from "./meta-tree.mjs";
import { createPassives, enemyScale } from "./passives.mjs";
import { applyEffects, takesSlot } from "./rules.mjs";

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

/**
 * How much of a guardian's health a hero deals before dying when he stands in front of it, attacks as fast as
 * possible, and never dodges or steps away. Moving and carrying 50 gold are assumed, since neither takes skill.
 */
export function fightWithoutSkill(hero, boss, nodes) {
  const a = applyEffects({ ...hero, enemyMultiplier: 1, rewardMultiplier: 1 }, nodes), passives = createPassives();
  const scale = enemyScale(a, true), maxHp = boss.health * scale.health, dt = 1 / 60;
  const player = { x: 0, z: 1.8, hp: a.health, gold: 50 }, enemy = { ...boss, x: 0, z: 0, boss: true, hp: maxHp, maxHp };
  const state = createEnemyAttack(1), { attacks, rest } = ENEMY_ATTACKS[boss.id];
  for (let swing = 0; player.hp > 0; swing -= dt) {
    passives.update(dt);
    if (swing <= 0) { swing = 0.4; enemy.hp -= passives.strike(a, { target: enemy, attack: state, player, moving: true }).amount; }
    if (updateEnemyAttack(state, dt, { attacks, rest, enemy, target: player, canStart: true }) === "impact" && insideArea(state.area, player)) {
      player.hp -= passives.suffer(a, player, boss.damage * scale.damage * state.attack.damage);
    }
  }
  return 1 - enemy.hp / maxHp;
}

/** Tries many weightings of the effects that count in such a fight, and returns the strongest build found. */
export function strongestWithoutSkill(hero, boss, tries = 200) {
  let seed = 7, best = { share: 0, nodes: [] };
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < tries; i++) {
    const w = { health: 2 * random() / hero.health, damage: 2 * random() / hero.damage, bigGame: 2 * random(), moving: 2 * random(), punish: 1.5 * random(),
      offTempo: random(), goldDamage: 100 * random(), execute: random(), lastStand: 1.5 * random(), momentum: 4 * random(), lastEmber: 0.3 * random() };
    const nodes = connectedBuild((node) => Object.entries(node.effects).reduce((sum, [key, value]) => sum + (w[key] ?? 0) * value, node.kind === "hardship" ? -0.15 : 0));
    const share = fightWithoutSkill(hero, boss, nodes);
    if (share > best.share) best = { share, nodes };
  }
  return best;
}

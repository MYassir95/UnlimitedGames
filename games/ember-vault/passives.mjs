import { GUARD, isOpen } from "./guard.mjs";
import { LEGACY_META_TREE, META_TREE } from "./meta-tree.mjs";
import { applyEffects, canBuyNode, takesSlot } from "./rules.mjs";

const PREFIX = "meta:";
const find = (id) => META_TREE.find((node) => node.id === id);

/* Buying and refunds. `meta` is the template's meta progression. */

export const ownedNodes = (meta) => META_TREE.filter(({ id }) => meta.isUnlocked(PREFIX + id)).map(({ id }) => id);
/** Everything in force, including old upgrades that a run in progress still counts on. */
export const activeNodes = (meta) => [...META_TREE, ...LEGACY_META_TREE].filter(({ id }) => meta.isUnlocked(PREFIX + id));
export const slotsUsed = (owned) => owned.filter((id) => takesSlot(find(id))).length;

export function buyNode(meta, id) {
  if (!canBuyNode(META_TREE, ownedNodes(meta), id) || !meta.spend("embers", find(id).cost, "passive")) return false;
  meta.unlock(PREFIX + id);
  return true;
}

/** A node can be returned while every other owned node still reaches an owned start node without it. */
export function canRefund(owned, id) {
  if (!owned.includes(id)) return false;
  const kept = new Set(owned.filter((other) => other !== id));
  const queue = [...kept].filter((other) => find(other).start), reached = new Set(queue);
  for (const at of queue) for (const next of find(at).links) {
    if (kept.has(next) && !reached.has(next)) { reached.add(next); queue.push(next); }
  }
  return reached.size === kept.size;
}

function giveBack(meta, entries) {
  const gone = new Set(entries.map(({ id }) => PREFIX + id)), saved = meta.serialize();
  const embers = entries.reduce((sum, { cost }) => sum + cost, 0);
  meta.restore({ ...saved, unlocks: saved.unlocks.filter((id) => !gone.has(id)) });
  if (embers) meta.grant("embers", embers, "passive-refund");
  return embers;
}

/** Refunds return the full price. Only offer them between runs. Both return the embers given back. */
export const refundNode = (meta, id) => (canRefund(ownedNodes(meta), id) ? giveBack(meta, [find(id)]) : 0);
export const refundAll = (meta) => giveBack(meta, ownedNodes(meta).map(find));
/** Exchanges upgrades from the old tree for their price. Safe to repeat. */
export const refundLegacy = (meta) => giveBack(meta, LEGACY_META_TREE.filter(({ id }) => meta.isUnlocked(PREFIX + id)));

/**
 * Hardship pays only for what comes after the first zone, so dying there on purpose earns nothing extra.
 * A descent the player ends `early` loses the fixed part, so starting and ending descents earns nothing.
 */
export function runEmbers({ floor, guardians, multiplier, early = false }) {
  return (early ? 0 : 3) + Math.floor(((floor - 1) * 3 + guardians * 3) * multiplier + 1e-9);
}

/* Effects on a run. `a` is the result of heroStats(). */

/**
 * Being hurt breaks the hero's focus: for this long no passive from either tree adds damage, though drawbacks still
 * count. Without it, enough bonuses would let a hero stand still and trade blows with a guardian.
 */
export const FOCUS_BREAK = 4;
export const FOCUS_TEXT = `Being hurt breaks your focus: passives add no damage for ${FOCUS_BREAK} seconds.`;
/** Without this, enough health would let a Warden win by holding the shield up. See `suffer`. */
export const BLOCK_TEXT = "A block without timing costs the Warden the same share of health, however much health is added.";

/** The hero's numbers with everything he has. `passives` are nodes of either tree, `others` items, relics and the like. */
export function heroStats(hero, passives, others = []) {
  const { health, damage, range, speed, shield } = hero;
  return { ...applyEffects({ health, damage, range, speed, enemyMultiplier: 1, rewardMultiplier: 1, ...(shield && GUARD) }, [...passives, ...others]),
    baseHealth: health, passiveDamage: passives.reduce((sum, { effects }) => sum + Math.max(0, effects.damage ?? 0), 0) };
}
export const RIPOSTE_WINDOW = 2, MOMENTUM_WINDOW = 4, MOMENTUM_STACKS = 5;

export function enemyScale(a, boss) {
  const guardian = boss ? a.guardianPower ?? 0 : 0;
  return { health: a.enemyMultiplier + (a.enemyHealth ?? 0) + guardian,
    damage: a.enemyMultiplier + (a.enemyDamage ?? 0) + guardian, speed: 1 + (a.enemySpeed ?? 0) };
}

export const shopPrice = (shop) => (shop?.restocked ? 20 : 5);

/** The health a heal brings the hero to. The dead stay dead. */
export function healedTo(a, hp, amount) {
  if (hp <= 0 || a.noHeal) return hp;
  return Math.max(hp, Math.min(hp + amount, a.healCap ? a.health / 3 : a.health));
}

/** Places whose surroundings are on the map from the start. */
export const scoutedPlaces = (a, floor) => (a.scout ? [floor.treasure, floor.shop, floor.arena.center] : []);

/** Whether the hero stands behind an enemy that is attacking or recovering. */
export function isBehind(attack, enemy, player) {
  return Boolean(attack?.attack && attack.area)
    && (player.x - enemy.x) * attack.area.dx + (player.z - enemy.z) * attack.area.dz < 0;
}

export function createPassives({ riposte = 0, momentum = 0, rhythm = 0, unfocused = 0 } = {}) {
  return {
    /** What to give createPassives() to go on from here. */
    state: () => ({ riposte, momentum, rhythm, unfocused }),
    update(dt) {
      riposte = Math.max(0, riposte - dt);
      unfocused = Math.max(0, unfocused - dt);
      rhythm = Math.max(0, rhythm - dt);
      if (!rhythm) momentum = 0;
    },
    evaded() { riposte = RIPOSTE_WINDOW; },
    /** Damage of a hit that lands now, and the healing it brings. Bonuses add up; they never multiply each other, nor a counter. */
    strike(a, { target, attack, player, moving, counter = false }) {
      const recovering = isOpen(attack) || (Boolean(attack?.attack) && attack.windup <= 0), large = target.boss || target.elite;
      const answering = riposte > 0;
      const parts = [
        recovering ? a.punish : a.offTempo,
        answering && a.riposte,
        Math.min(momentum, MOMENTUM_STACKS + (a.momentumStacks ?? 0)) * (a.momentum ?? 0),
        isBehind(attack, target, player) ? a.flank : a.front,
        moving ? a.moving : a.still,
        target.hp >= target.maxHp && a.opener,
        target.hp < target.maxHp * 0.3 && a.execute,
        player.hp <= a.health / 3 && a.lastStand,
        large ? a.bigGame : a.smallGame,
        Math.min(50, player.gold ?? 0) * (a.goldDamage ?? 0),
      ];
      const total = parts.reduce((sum, part) => sum + (unfocused ? Math.min(0, part || 0) : part || 0), counter ? a.counterDamage : 1);
      riposte = 0;
      momentum += 1;
      rhythm = MOMENTUM_WINDOW;
      return { amount: (a.damage - (unfocused ? a.passiveDamage ?? 0 : 0)) * Math.max(0.25, total), heal: answering ? a.riposteHeal ?? 0 : 0 };
    },
    /**
     * Damage the hero takes. Changes the player's gold and marks the last ember as used. `blocked` is the full damage
     * of a blow the shield met without timing: what gets through grows with the health added, up to that full damage.
     */
    suffer(a, player, amount, blocked = 0) {
      if (amount <= 0) return 0;
      if (blocked) amount = Math.max(amount, Math.min(blocked, amount * a.health / (a.baseHealth ?? a.health)));
      momentum = 0;
      unfocused = FOCUS_BREAK;
      if (a.goldLoss) player.gold = Math.floor((player.gold ?? 0) * (1 - a.goldLoss));
      const taken = amount * (1 + (a.damageTaken ?? 0));
      if (taken < player.hp || !a.lastEmber || player.lastEmberSpent) return taken;
      player.lastEmberSpent = true;
      return Math.max(0, player.hp - 1);
    },
  };
}

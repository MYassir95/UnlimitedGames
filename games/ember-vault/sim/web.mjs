import { applyEffects } from "../rules.mjs";
import { ROW } from "./bonuses.mjs";

/** What the web adds to damage, in the terms of `bonuses`. */
const BONUSES = {
  punish: { when: "recovering" },
  offTempo: { when: "ready" },
  flank: { when: "behind" },
  front: { when: "facing" },
  moving: { when: "moving" },
  still: { when: "still" },
  opener: { when: "fresh" },
  execute: { when: "wounded", below: 0.3 },
  lastStand: { when: "low", below: 0.33 },
  bigGame: { when: "great" },
  smallGame: { when: "lesser" },
};
const STREAK = { hits: 5, seconds: ROW };
/** Seconds in which a dodge can be answered, gold beyond which more adds nothing, and what a purse keeps at most. */
const ANSWER = 2, GOLD_MOST = 50, STASH_MOST = 30;
const FOLDED = new Set([...Object.keys(BONUSES), "momentum", "momentumStacks", "goldDamage", "riposte", "riposteHeal", "killHeal", "zoneHeal",
  "damageTaken", "goldLoss", "lastEmber", "startPoints", "startGold", "startItem", "stash", "scout", "noShop", "noHeal", "healCap"]);

/**
 * Nodes of the web as one entry in the words of loot-data.mjs. Their effects add up first, so eleven small answers to a
 * dodge make one strong one instead of the strongest of eleven. Everything that is not named here is a stat.
 */
export function webEntry(nodes) {
  const sums = applyEffects({}, nodes), bonuses = [], triggers = [];
  const streak = STREAK.hits + (sums.momentumStacks ?? 0);
  // Uses are counted by place in this list, and this is the only one with a limit. It stays first.
  if (sums.zoneHeal) triggers.push({ on: "enter", do: "heal", share: sums.zoneHeal, perZone: 1 });
  if (sums.riposte) triggers.push({ on: "evade", do: "empower", damage: sums.riposte, duration: ANSWER });
  if (sums.riposteHeal) triggers.push({ on: "answer", within: ANSWER, do: "heal", amount: sums.riposteHeal });
  if (sums.killHeal) triggers.push({ on: "kill", do: "heal", amount: sums.killHeal });
  for (const [key, rule] of Object.entries(BONUSES)) if (sums[key]) bonuses.push({ ...rule, damage: sums[key] });
  if (sums.momentum) bonuses.push({ when: "row", ...STREAK, hits: streak, damage: sums.momentum });
  if (sums.goldDamage) bonuses.push({ when: "gold", per: 1, damage: sums.goldDamage, most: sums.goldDamage * GOLD_MOST });
  const start = { ...(sums.startPoints && { points: sums.startPoints }), ...(sums.startGold && { gold: sums.startGold }), ...(sums.startItem && { item: "any" }) };
  return { id: "web",
    ...(triggers.length && { triggers }), ...(bonuses.length && { bonuses }), ...(Object.keys(start).length && { start }),
    ...(sums.momentumStacks && !sums.momentum && { streak: sums.momentumStacks }),
    ...(sums.damageTaken && { taken: sums.damageTaken }), ...(sums.goldLoss && { goldLoss: sums.goldLoss }),
    ...(sums.lastEmber && { lastStand: { health: 0.01, perRun: 1 } }), ...(sums.stash && { stash: { share: sums.stash, limit: STASH_MOST } }),
    ...(sums.healCap && { healCap: 0.33 }), ...Object.fromEntries(["scout", "noShop", "noHeal"].filter((key) => sums[key]).map((key) => [key, true])),
    effects: Object.fromEntries(Object.entries(sums).filter(([key]) => !FOLDED.has(key))) };
}

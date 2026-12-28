import { CLASSES, ITEMS, META_TREE, OATHS, RELICS, RUN_TREE } from "../data.mjs";
import { activeSynergies, applyEffects } from "../rules.mjs";
import { GUARD } from "./shield.mjs";

export const metaNodes = (meta) => META_TREE.filter((node) => meta.isUnlocked(`meta:${node.id}`));
/** What a player who asks for softer blows is spared. It is a setting, not a reward, so nothing else changes with it. */
export const SOFTENED = { id: "softened", taken: -0.5 };
const tenth = (value) => Math.round(value * 10) / 10;

/** Keep stats, triggered effects and the tree's breakdown on the same set of sources. */
export function buildFor(data, meta) {
  const hero = CLASSES.find((entry) => entry.id === data.classId);
  const items = ITEMS.filter((item) => data.player.items.includes(item.id));
  const passives = RUN_TREE.filter((node) => data.player.nodes.includes(node.id));
  const relic = RELICS.filter((item) => item.id === data.relic);
  const owned = [...items, ...passives, ...relic, hero].map(({ id }) => id);
  const sources = {
    passives,
    meta: metaNodes(meta),
    items: [...items, ...activeSynergies([...items, ...passives, ...relic], owned)],
    subclass: data.subclass ? [{ id: "subclass", effects: hero.subclassBonus }] : [],
    relic,
    // Swearing one takes both halves.
    oaths: OATHS.filter(({ id }) => data.player.oaths?.includes(id)).flatMap(({ id, boon, price }) => [{ id, ...boon }, { id: `${id}:price`, ...price }]),
    softened: data.softened ? [SOFTENED] : [],
  };
  const entries = Object.values(sources).flat();
  const stats = applyEffects({ health: hero.health, damage: hero.damage, range: hero.range, speed: hero.speed,
    enemyMultiplier: 1, rewardMultiplier: 1, choices: 3, prices: 1, healthShare: 0, damageShare: 0, ...(hero.shield && GUARD) }, entries);
  // Shares apply last and add up first, so ten small bonuses never compound.
  stats.health = Math.max(1, Math.round(stats.health * (1 + stats.healthShare)));
  stats.damage = tenth(stats.damage * (1 + stats.damageShare));
  stats.sight = entries.some((entry) => entry.sight);
  return { hero, items, sources, entries, stats };
}

import { CLASSES, ITEMS, META_TREE, RELICS, RUN_TREE } from "../data.mjs";
import { applyEffects, itemEffects } from "../rules.mjs";

export const metaNodes = (meta) => META_TREE.filter((node) => meta.isUnlocked(`meta:${node.id}`));

/** Keep stats, triggered effects and the tree's breakdown on the same set of sources. */
export function buildFor(data, meta) {
  const hero = CLASSES.find((entry) => entry.id === data.classId);
  const items = ITEMS.filter((item) => data.player.items.includes(item.id));
  const sources = {
    passives: RUN_TREE.filter((node) => data.player.nodes.includes(node.id)),
    meta: metaNodes(meta),
    items: itemEffects(items),
    subclass: data.subclass ? [{ effects: hero.subclassBonus }] : [],
    relic: RELICS.filter((item) => item.id === data.relic),
  };
  const entries = Object.values(sources).flat();
  const stats = applyEffects({ health: hero.health, damage: hero.damage, range: hero.range,
    speed: hero.speed, enemyMultiplier: 1, rewardMultiplier: 1 }, entries);
  return { hero, items, sources, entries, stats };
}

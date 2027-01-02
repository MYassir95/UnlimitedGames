import { subclassTrait } from "../subclasses.mjs";
import { expeditionDepth } from "../expeditions.mjs";
import { activeItems } from "../equipment.mjs";
import { CLASSES, ITEMS, OATHS, RELICS, RUN_TREE } from "../data.mjs";
import { legacyNodes, ownedNodes } from "../permanent.mjs";
import { activeSynergies, applyEffects } from "../rules.mjs";
import { GUARD } from "./shield.mjs";
import { webEntry } from "./web.mjs";

/** What the web holds between two purchases never changes, and cooldowns are kept by entry, so it stays the same object. */
let woven = { key: "", entries: [] };
/** Everything bought between runs, as entries of a build: the web as one, and what is left of the tree before it. */
export function metaEntries(meta) {
  const nodes = ownedNodes(meta), key = nodes.map(({ id }) => id).join();
  if (key !== woven.key) woven = { key, entries: nodes.length ? [webEntry(nodes)] : [] };
  return [...woven.entries, ...legacyNodes(meta)];
}
/** Share of full health that a fallen guardian gives back. */
const GUARDIAN_HEAL = 0.25;
/** What starts at nothing and is only ever added to. */
const PLAIN = { healthShare: 0, damageShare: 0, enemyHealth: 0, enemyDamage: 0, enemySpeed: 0, guardianPower: 0, elites: 0, xpGain: 0, luck: 0, sight: 0, restock: 0 };
/** What a player who asks for softer blows is spared. It is a setting, not a reward, so nothing else changes with it. */
export const SOFTENED = { id: "softened", taken: -0.5 };
const tenth = (value) => Math.round(value * 10) / 10;

/** Keep stats, triggered effects and the tree's breakdown on the same set of sources. */
export function buildFor(data, meta) {
  const hero = CLASSES.find((entry) => entry.id === data.classId);
  const active = activeItems(data.player);
  const items = ITEMS.filter((item) => active.includes(item.id));
  const passives = RUN_TREE.filter((node) => data.player.nodes.includes(node.id));
  const relic = RELICS.filter((item) => item.id === data.relic);
  const subclassEffects = data.subclass === "alternate" ? hero.alternate.effects
    : data.subclass === true ? hero.subclassBonus : undefined;
  const owned = [...items, ...passives, ...relic, hero].map(({ id }) => id);
  const depth = expeditionDepth(data);
  const sources = {
    ...(depth?.depth > 1 && { expedition: [{ id: "expedition", effects: depth.effects }] }),
    passives,
    meta: metaEntries(meta),
    items: [...items, ...activeSynergies([...items, ...passives, ...relic], owned)],
    subclass: subclassEffects ? [{ id: "subclass", effects: subclassEffects, triggers: subclassTrait(data.classId, data.subclass).triggers }] : [],
    relic,
    // Swearing one takes both halves.
    oaths: OATHS.filter(({ id }) => data.player.oaths?.includes(id)).flatMap(({ id, boon, price }) => [{ id, ...boon }, { id: `${id}:price`, ...price }]),
    softened: data.softened ? [SOFTENED] : [],
  };
  const entries = Object.values(sources).flat();
  const stats = applyEffects({ health: hero.health, damage: hero.damage, range: hero.range, speed: hero.speed,
    enemyMultiplier: 1, rewardMultiplier: 1, choices: 3, prices: 1, guardianHeal: GUARDIAN_HEAL, ...PLAIN, ...(hero.shield && GUARD) }, entries);
  // Shares apply last and add up first, so ten small bonuses never compound.
  stats.health = Math.max(1, Math.round(stats.health * (1 + stats.healthShare)));
  stats.damage = tenth(stats.damage * (1 + stats.damageShare));
  for (const rule of ["scout", "noShop", "noHeal"]) stats[rule] = entries.some((entry) => entry[rule]);
  stats.healCap = Math.min(1, ...entries.map(({ healCap = 1 }) => healCap));
  return { hero, items, sources, entries, stats };
}

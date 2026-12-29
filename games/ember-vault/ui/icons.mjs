import { ICON_OF, KEYWORDS, SHAPES } from "./icon-shapes.mjs";

const EFFECT_SHAPES = [["enemyMultiplier", "skull"], ["damage", "force"], ["health", "vigor"], ["range", "reach"], ["speed", "haste"]];
/** The nodes of the permanent web that share a name differ in what they do, so their first effect draws them. */
const WEB_SHAPES = {
  damage: "force", health: "vigor", range: "reach", speed: "haste", counterDamage: "greatsword", openTime: "breach", timedRefund: "shield", blockSpeed: "boots",
  punish: "dagger", riposte: "blade", momentum: "chain", flank: "knife", sight: "eye", luck: "gem", xpGain: "tome", startGold: "coin", opener: "star", execute: "axe",
  lastStand: "fang", bigGame: "crown", killHeal: "drop", zoneHeal: "portal", guardianHeal: "amulet", rewardMultiplier: "flame", enemyHealth: "skull", enemyDamage: "horned",
  enemySpeed: "wing", elites: "mask", guardianPower: "helm",
};

const named = (name) => typeof name === "string" && (Object.hasOwn(SHAPES, name) ? name : Object.hasOwn(ICON_OF, name) ? ICON_OF[name] : null);

/**
 * The shape for an id, or for an entry with any of `icon`, `id`, `name`, `family`, `skill`, `effects`, `region` and `kind`.
 * Content is still being written, so an unknown entry gets the closest thing its words or family suggest and never a gap.
 */
export function iconName(entry) {
  if (typeof entry === "string") entry = { id: entry };
  const { icon, id, name, family, skill, effects, region, kind } = entry ?? {};
  const exact = named(icon) || named(id) || (region && WEB_SHAPES[Object.keys(effects)[0]]);
  if (exact) return exact;
  const words = [icon, id, name].filter(Boolean).join(" ");
  const match = KEYWORDS.find(([pattern]) => pattern.test(words));
  if (match) return match[1];
  const effect = EFFECT_SHAPES.find(([key]) => effects?.[key] > 0);
  return named(family) || named(skill) || (effect && effect[1]) || named(kind) || "stone";
}

export const iconMarkup = (entry) => `<svg class="icon" viewBox="0 0 32 32" aria-hidden="true" focusable="false">${SHAPES[iconName(entry)]}</svg>`;

/** Always decoration: the element around it carries the name. */
export function icon(entry) {
  const holder = document.createElement("template");
  holder.innerHTML = iconMarkup(entry);
  return holder.content.firstElementChild;
}

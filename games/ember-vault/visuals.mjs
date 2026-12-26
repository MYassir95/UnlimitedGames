import { PLAYER_IMPACT_DELAY } from "./combat.mjs";

/** Shots leave from the bow or crystal and settle to chest height within a few metres. Only the drawing uses this. */
export function projectileHeight({ kind, range, remaining }) {
  const t = Math.min(1, Math.max(0, ((range ?? remaining) - remaining) / 2.6));
  return 1.05 + (kind === "ranger" ? 0.36 : 0.62) * (1 - t * t * (3 - 2 * t));
}

/** A wind-up as drawn: `progress` reaches 1 when the blow starts to fall, `fill` when it lands. */
export function windupState(state) {
  if (!(state?.windup > 0)) return { active: false, progress: 0, fill: 0 };
  const { windup, attack } = state;
  return { active: true, fill: 1 - windup / attack.windup,
    progress: Math.min(1, 1 - (windup - PLAYER_IMPACT_DELAY) / (attack.windup - PLAYER_IMPACT_DELAY)) };
}

export function actorSize(actor) {
  return actor?.boss ? 1.65 : actor?.elite ? 1.15 : 1;
}

/** Overhead anchor heights in world units, clear of the tallest silhouette in each tier. */
export function overheadHeights(actor) {
  return actor?.boss ? { bar: 3.8, warning: 4.1 }
    : actor?.elite ? { bar: 2.45, warning: 2.8 } : { bar: 2.15, warning: 2.45 };
}

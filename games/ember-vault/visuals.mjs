import { ENEMY_WINDUP, PLAYER_IMPACT_DELAY } from "./combat.mjs";

/** Shots leave from the bow or crystal and settle to chest height within a few metres. Only the drawing uses this. */
export function projectileHeight({ kind, range, remaining }) {
  const t = Math.min(1, Math.max(0, ((range ?? remaining) - remaining) / 2.6));
  return 1.05 + (kind === "ranger" ? 0.36 : 0.62) * (1 - t * t * (3 - 2 * t));
}

/** Warning state for an enemy: visible from the first moment of its wind-up, progress reaches 1 as it commits. */
export function windupState(attack) {
  const active = attack?.windup > 0;
  const progress = attack?.windup > PLAYER_IMPACT_DELAY
    ? 1 - (attack.windup - PLAYER_IMPACT_DELAY) / (ENEMY_WINDUP - PLAYER_IMPACT_DELAY) : Number(Boolean(active));
  return { active, progress };
}

export function actorSize(actor) {
  return actor?.boss ? 1.65 : actor?.elite ? 1.15 : 1;
}

/** Overhead anchor heights in world units, clear of the tallest silhouette in each tier. */
export function overheadHeights(actor) {
  return actor?.boss ? { bar: 3.8, warning: 4.1, disc: 1.6 }
    : actor?.elite ? { bar: 2.45, warning: 2.8, disc: 0.82 } : { bar: 2.15, warning: 2.45, disc: 0.82 };
}

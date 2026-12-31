import { DODGE_CUE, isCommitted, PLAYER_IMPACT_DELAY, RISE } from "./combat.mjs";

const SNAP = 0.16;

/** Shots leave from the bow or crystal and settle to chest height within a few metres. Only the drawing uses this. */
export function projectileHeight({ kind, range, remaining }) {
  const t = Math.min(1, Math.max(0, ((range ?? remaining) - remaining) / 2.6));
  return 1.05 + (kind === "ranger" ? 0.36 : 0.62) * (1 - t * t * (3 - 2 * t));
}

/** The light and the cloth of an elite, so that what it can do is seen before it is felt. */
export const AFFIX_COLORS = {
  swift: { light: "#d8efb0", cloth: "#6f7560" },
  warded: { light: "#7fcfff", cloth: "#3f5f78" },
  burning: { light: "#ff7a2c", cloth: "#a8411c" },
  leeching: { light: "#ff2f52", cloth: "#5c1220" },
  gravebound: { light: "#9db98a", cloth: "#3b4336" },
};

/**
 * A wind-up as drawn: `progress` reaches 1 when the blow starts to fall, `fill` when it lands.
 * The moment to dodge is always DODGE_CUE seconds before the blow: `cueIn` is the time left until then and `cued` is true
 * from then on. `flash` is 1 at that moment and fades, but holds while the area is still turning on its last aim.
 * When the area stops following the player is a separate moment, which differs by attack: `lock` reaches 1 then, `locked`
 * is true from then on, and `snap` falls from 1 to 0 just after.
 */
export function windupState(state) {
  if (!(state?.windup > 0)) return { active: false, progress: 0, fill: 0, lock: 0, locked: false, snap: 0, cueIn: 0, cued: false, flash: 0 };
  const { windup, attack } = state, locked = isCommitted(state), elapsed = attack.windup - windup;
  const cued = windup <= DODGE_CUE, fade = (since) => Math.min(1, Math.max(0, 1 - since / SNAP));
  const release = PLAYER_IMPACT_DELAY + (attack.projectile?.flight ?? 0);
  return { active: true, fill: 1 - windup / attack.windup,
    locked, lock: locked ? 1 : elapsed / attack.track, snap: locked ? fade(elapsed - attack.track) : 0,
    cued, cueIn: Math.max(0, windup - DODGE_CUE), flash: cued ? fade(Math.min(DODGE_CUE - windup, elapsed - attack.track)) : 0,
    progress: Math.min(1, 1 - (windup - release) / (attack.windup - release)) };
}

/** Seconds a struck figure stays lit. */
export const HIT_FLASH = 0.16;

/** How brightly a struck figure is lit: 1 at the blow, fading to 0 at `until`. */
export function hitFlash(until, time) {
  return until === undefined ? 0 : Math.min(1, Math.max(0, (until - time) / HIT_FLASH));
}

/**
 * How much light an enemy keeps this many metres from the hero. Those pressing in on him are dimmer, so he stands
 * out, until they wind up a blow (`windup` from 0 to 1).
 */
export function crowdLight(gap, windup = 0) {
  const t = Math.min(1, Math.max(0, (gap - 1.6) / 1.8)), far = t * t * (3 - 2 * t);
  return 0.45 + 0.55 * Math.max(far, Math.min(1, windup * 2.5));
}

export function actorSize(actor) {
  return actor?.boss ? 1.65 : actor?.champion ? 1.42 : actor?.elite ? 1.15 : 1;
}

/** How deep an enemy that is climbing out of the ground still stands in it, in metres. It comes up fast and then settles. */
export function sunkBy({ rise = 0 } = {}) {
  const left = Math.min(1, rise / RISE);
  return 2.3 * left * left * (3 - 2 * left);
}

/** Height of the health bar in world units, clear of the tallest silhouette in each tier. */
export function overheadHeight(actor) {
  return actor?.boss ? 3.8 : actor?.champion ? 3 : actor?.elite ? 2.45 : 2.15;
}

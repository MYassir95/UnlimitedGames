import { areaHits, DODGE_CUE } from "./combat.mjs";

/** Told later than this before the blow, a warning would only be in the way. */
const TOO_LATE = 0.2;
/** Shares of health: the warning is given below `low` and can be given again above `safe`. */
const HEALTH = { low: 0.3, safe: 0.45 };
/** Focus this far above the cheapest skill counts as recovered, and the seconds between two warnings. */
const FOCUS = { spare: 15, gap: 8 };
/** The skills that are used all the time, each with the pitch of its signal. The great skill has its own. */
const SKILL_PITCH = { secondary: 1, skill1: 1.12, skill2: 1.26 };
/** Skills that come back this close together share one signal. */
const TOGETHER = 0.25;

/**
 * What the player should know without looking, read from the rules once per drawn frame. Each is told once: `play` is
 * called with the name of the sound and how to play it.
 */
export function createFightSignals(play) {
  let known = null, told = new WeakSet(), used = new Set(), healthy = null, focused = null, drainedAt = -Infinity, primedAt = -Infinity;

  /** The blow can be dodged from now on, and it would hit: standing clear of it is silent. */
  function warn({ enemyAttacks, actors, floor, hero }) {
    for (const [id, state] of enemyAttacks) {
      if (!(state.windup > 0) || state.windup > DODGE_CUE) { told.delete(state); continue; }
      if (told.has(state) || state.windup < TOO_LATE || !areaHits(floor, state.area, hero)) continue;
      told.add(state);
      play("dodgenow", { at: actors.get(id) ?? state.area });
    }
  }

  function skills({ skills: { table, cooldowns }, hero }, time, fighting) {
    let pitch = 0, cheapest = Infinity;
    for (const [slot, { cost = 0 }] of Object.entries(table)) {
      if (slot !== "basic" && cost > 0) cheapest = Math.min(cheapest, cost);
      if (!SKILL_PITCH[slot]) continue;
      if (cooldowns[slot]) used.add(slot);
      else if (used.has(slot) && hero.focus >= cost) { used.delete(slot); pitch = Math.max(pitch, SKILL_PITCH[slot]); }
    }
    if (pitch && fighting && time - primedAt > TOGETHER) { primedAt = time; play("primed", { rate: pitch }); }
    if (hero.focus >= cheapest + FOCUS.spare) focused = true;
    else if (hero.focus < cheapest) {
      if (focused && fighting && time - drainedAt > FOCUS.gap) { drainedAt = time; play("drained"); }
      focused = false;
    }
  }

  function health(share) {
    if (share >= HEALTH.safe) healthy = true;
    else if (share < HEALTH.low) {
      if (healthy && share > 0) play("faint");
      healthy = false;
    }
  }

  return {
    /** A skill was asked for without the Focus for it, which counts as told. */
    refusedForFocus(time) { drainedAt = time; },
    update(world, { time, health: share, fighting }) {
      if (world !== known) {
        known = world;
        told = new WeakSet();
        used = new Set();
        healthy = focused = null;
      }
      if (world.hero.hp <= 0) return;
      warn(world);
      skills(world, time, fighting);
      health(share);
    },
  };
}

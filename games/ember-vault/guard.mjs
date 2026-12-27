import { DODGE } from "./combat.mjs";

/**
 * The Warden's shield. Holding it up blocks blows from the front at a cost in guard; raising it just before a blow
 * blocks it for free and opens the attacker to one heavy counter. These rules draw nothing.
 *
 * The first table is what passives, items and relics may change: `stats()` in game.mjs starts from it and adds every
 * `effects` entry with the same name. The second is fixed.
 */
export const GUARD = Object.freeze({
  /** Damage the shield can take before it breaks, and how much of that comes back each second while it is down. */
  guardPoints: 50,
  guardRegen: 14,
  /** Share of a blocked blow that still hurts. */
  blockLeak: 0.4,
  /** Share of the normal walking speed while the shield is up. */
  blockSpeed: 0.45,
  /** Seconds after raising the shield in which a blow counts as timed. As long as a dodge protects, so one rhythm serves both. */
  timedWindow: DODGE.invulnerable,
  /** Guard given back by a timed block. */
  timedRefund: 15,
  /** Seconds an enemy stays open after a timed block. */
  openTime: 1.5,
  /** The first hit on an open enemy is multiplied by this, and also strikes enemies within `counterArea` metres of it. */
  counterDamage: 3,
  counterArea: 0,
});
export const SHIELD = Object.freeze({
  /** Full angle in front of the hero that the shield covers. */
  arc: Math.PI,
  /** A press this many seconds early still counts, as for the dodge. */
  buffer: DODGE.buffer,
  /** Seconds the shield must have been down before raising it can be timed again, so tapping quickly gains nothing. */
  rearm: 0.6,
  /** Seconds without the shield after it breaks. */
  broken: 1.6,
  /** Seconds after a blow or after lowering the shield before guard comes back. */
  regenDelay: 0.8,
});

export function createGuard(points = GUARD.guardPoints) {
  return { points, raised: false, elapsed: 0, timed: false, parried: false, wanted: 0, rearm: 0, broken: 0, rest: 0 };
}

export function lowerGuard(state) {
  if (!state.raised) return;
  Object.assign(state, { raised: false, timed: false, rearm: state.parried ? 0 : SHIELD.rearm, parried: false,
    rest: Math.max(state.rest, SHIELD.regenDelay) });
}

export const inTimedWindow = (state, tuning = GUARD) => state.raised && state.timed && state.elapsed <= tuning.timedWindow;
/** While the shield waits for a blow it was raised to meet, a click must not pull it down. */
export const mayStrike = (state, tuning = GUARD) => !state.raised || state.parried || !inTimedWindow(state, tuning);

/**
 * One step of the shield, before the enemies move. `pressed` and `held` are the block key. `busy` means it cannot go
 * up at all (a dodge) and `swinging` that only a new press may cut in. A tap keeps it up for the timed window.
 * Returns true when it goes up.
 */
export function updateGuard(state, dt, { pressed = false, held = false, busy = false, swinging = false }, tuning = GUARD) {
  for (const timer of ["wanted", "rearm", "broken", "rest"]) state[timer] = Math.max(0, state[timer] - dt);
  if (pressed) state.wanted = SHIELD.buffer;
  if (state.raised && (busy || (!held && (state.parried || state.elapsed > tuning.timedWindow)))) lowerGuard(state);
  const again = state.raised && state.parried && state.wanted > 0;
  let raised = false;
  if (!busy && state.broken <= 0 && (again || (!state.raised && (state.wanted > 0 || (held && !swinging))))) {
    // Only a press can be timed: a shield that comes back up because the key is still down cannot.
    Object.assign(state, { raised: true, elapsed: 0, timed: state.wanted > 0 && (again || state.rearm <= 0), parried: false, wanted: 0 });
    raised = true;
  }
  if (state.raised) state.elapsed += dt;
  else if (state.rest <= 0) state.points = Math.min(tuning.guardPoints, state.points + tuning.guardRegen * dt);
  state.points = Math.min(state.points, tuning.guardPoints);
  return raised;
}

/**
 * Pointed warnings, cones and lines, are blows that can be met with the shield. Round ones, circles and rings, come up
 * out of the ground and have to be dodged. So the warning's shape alone tells the player, from its first moment.
 */
export const isBlockable = (shape) => !shape || shape.type === "cone" || shape.type === "line";

/**
 * A blow that would hit the hero. `from` is where it comes from, or a list of places: an attacker that charges past
 * the hero can be met facing where it started or where it ended up. `shape` is its area; a projectile has none and is always blockable. Returns the damage that gets through and `result`: "timed", "block", "break" or null when the shield did
 * nothing, with `reason` "round" or "behind" if it was up.
 */
export function guardBlow(state, { damage, from, hero, facing, shape }, tuning = GUARD) {
  if (!state.raised) return { result: null, damage };
  if (!isBlockable(shape)) return { result: null, damage, reason: "round" };
  const faced = [from].flat().some((point) => {
    const x = point.x - hero.x, z = point.z - hero.z, distance = Math.hypot(x, z);
    return distance <= 0.05 || (x * facing.x + z * facing.z) / distance >= Math.cos(SHIELD.arc / 2) - 1e-9;
  });
  if (!faced) return { result: null, damage, reason: "behind" };
  if (inTimedWindow(state, tuning)) {
    state.parried = true;
    state.points = Math.min(tuning.guardPoints, state.points + tuning.timedRefund);
    return { result: "timed", damage: 0 };
  }
  state.rest = SHIELD.regenDelay;
  const leak = Math.min(1, Math.max(0, tuning.blockLeak));
  if (damage <= state.points) {
    state.points -= damage;
    return { result: "block", damage: damage * leak };
  }
  const through = damage - state.points + state.points * leak;
  lowerGuard(state);
  Object.assign(state, { points: 0, broken: SHIELD.broken, rest: 0, wanted: 0 });
  return { result: "break", damage: through };
}

/** A timed block ends the attack, with anything chained to it, and leaves the enemy open. */
export function openEnemy(state, seconds) {
  Object.assign(state, { opened: Math.max(seconds, state.recovery), counter: true,
    attack: null, area: null, windup: 0, recovery: 0, leap: 0 });
}

export const isOpen = (state) => state?.opened > 0;

/** Spends an enemy's opening: true for the first hit only. */
export function takeCounter(state) {
  if (!isOpen(state) || !state.counter) return false;
  state.counter = false;
  return true;
}

/** Every enemy a counter on `target` strikes, the target first. */
export function counterTargets(target, enemies, area) {
  return [target, ...(area > 0 ? enemies.filter((enemy) => enemy !== target && enemy.hp > 0
    && Math.hypot(enemy.x - target.x, enemy.z - target.z) <= area) : [])];
}

/** What a meter or a drawing needs: `share` of guard left, `raised`, `broken` and `ready` for a timed block. */
export function guardState(state, tuning = GUARD) {
  return { share: state.points / tuning.guardPoints, raised: state.raised, broken: state.broken > 0,
    ready: state.broken <= 0 && !state.raised && state.rearm <= 0 };
}

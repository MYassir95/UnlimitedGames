import { aimDirection } from "../aim.mjs";
import { DODGE } from "../combat.mjs";
import { FOCUS } from "./focus.mjs";

/**
 * The Warden's shield. Holding it up stops blows from the front at a cost in guard. Raising it just before a blow stops
 * it for free and leaves the attacker open to one heavy counter. Every other class rolls.
 *
 * The first table is what passives and items may change: `buildFor` adds every `effects` entry with the same name to it.
 * The second is fixed.
 */
export const GUARD = Object.freeze({
  /** Damage the shield can take before it breaks, and how much of that comes back each second while it is down. */
  guardPoints: 50,
  guardRegen: 14,
  /** Share of a blocked blow that still hurts. */
  blockLeak: 0.4,
  /** Share of the normal walking speed behind the raised shield. */
  blockSpeed: 0.45,
  /** Seconds after raising the shield in which a blow counts as timed. As long as a dodge protects, so one rhythm serves both. */
  timedWindow: DODGE.invulnerable,
  /** Guard given back by a timed block. */
  timedRefund: 15,
  /** Seconds an enemy stays open after a timed block. */
  openTime: 1.5,
  /** The first strike on an open enemy is multiplied by this, and also reaches enemies within `counterArea` metres of it. */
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
/** Below this share the guard is about to break, and is drawn so. */
export const GUARD_LOW = 0.35;
/** Share of the hero's damage in a shot that is sent back. */
const RETURNED = 1.5;
/** Everything the hero does to a guardian that overreached counts this many times. */
export const EXPOSED = 1.4;

export function createShield(points = GUARD.guardPoints) {
  return { points, raised: false, elapsed: 0, timed: false, parried: false, wanted: 0, rearm: 0, broken: 0, rest: 0 };
}

export function lowerShield(state) {
  if (!state?.raised) return;
  Object.assign(state, { raised: false, timed: false, rearm: state.parried ? 0 : SHIELD.rearm, parried: false,
    rest: Math.max(state.rest, SHIELD.regenDelay) });
}

export const inTimedWindow = (state, tuning = GUARD) => state.raised && state.timed && state.elapsed <= tuning.timedWindow;
/** While the shield waits for the blow it was raised to meet, a strike or a skill must not pull it down. */
export const mayStrike = (state, tuning = GUARD) => !state?.raised || state.parried || !inTimedWindow(state, tuning);

/**
 * One step of the shield, before the enemies move. `pressed` and `held` are the block key. `busy` means it cannot go
 * up at all (a dodge, a skill) and `swinging` that only a new press may cut in. A tap keeps it up for the timed window.
 * Returns true when it goes up.
 */
export function updateShield(state, dt, { pressed = false, held = false, busy = false, swinging = false }, tuning = GUARD) {
  for (const timer of ["wanted", "rearm", "broken", "rest"]) state[timer] = Math.max(0, state[timer] - dt);
  if (pressed) state.wanted = SHIELD.buffer;
  if (state.raised && (busy || (!held && (state.parried || state.elapsed > tuning.timedWindow)))) lowerShield(state);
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
 * the hero can be met facing where it started or where it ended up. `shape` is its area; a shot has none and can always
 * be blocked. Returns the damage that gets through and `result`: "timed", "block", "break", or null when the shield did
 * nothing, with `reason` "round" or "behind" if it was up.
 */
export function meetBlow(state, { damage, from, hero, facing, shape }, tuning = GUARD) {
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
  lowerShield(state);
  Object.assign(state, { points: 0, broken: SHIELD.broken, rest: 0, wanted: 0 });
  return { result: "break", damage: through };
}

/** A timed block ends the attack, with anything chained to it, and leaves the enemy open. */
export function openEnemy(state, seconds) {
  Object.assign(state, { opened: Math.max(seconds, state.recovery), counter: true, exposed: false,
    attack: null, area: null, windup: 0, recovery: 0, leap: 0 });
}

/** A guardian whose blows all missed has overreached. Nothing doubles as a counter here, but every class can use it. */
export function exposeEnemy(world, enemy, state, seconds) {
  openEnemy(state, seconds);
  Object.assign(state, { counter: false, exposed: true });
  world.bus.emit("vault:enemy:open", { id: enemy.id, x: enemy.x, z: enemy.z, seconds: state.opened });
}

export const isOpen = (state) => state?.opened > 0;

/** Spends an enemy's opening: true for the first strike only. */
export function takeCounter(state) {
  if (!isOpen(state) || !state.counter) return false;
  state.counter = false;
  return true;
}

/** What a meter or a drawing needs: `share` of guard left, `raised`, `broken` and `ready` for a timed block. */
export function shieldState(state, tuning = GUARD) {
  return { share: state.points / tuning.guardPoints, raised: state.raised, broken: state.broken > 0,
    ready: state.broken <= 0 && !state.raised && state.rearm <= 0 };
}

/** A shot met in time goes back where it came from. */
function returnShot(world, { kind, x, z }, enemy) {
  const { hero, stats } = world, aim = aimDirection(hero, enemy ?? { x, z }, world.aim);
  world.shoot({ team: "hero", attackerId: "hero", attack: "returned", kind, speed: 20, range: 14,
    x: hero.x + aim.x * 0.5, z: hero.z + aim.z * 0.5, dx: aim.x, dz: aim.z, damage: stats.damage * RETURNED });
}

/**
 * The shield's answer to one blow in the world, before anything else softens it: `amount` is what gets through. Health a
 * build adds does not make holding the shield any cheaper, so what leaks grows with it, up to the whole blow.
 */
export function shieldBlow(world, { attackerId, attack, blockable: { from, shape, shot } }, amount) {
  const { shield, hero, aim: facing, stats, build, bus } = world, met = shield.parried;
  const { result, damage, reason } = meetBlow(shield, { damage: amount, from, shape, hero, facing }, stats);
  const event = { attackerId, attack, amount, x: hero.x, z: hero.z, dx: facing.x, dz: facing.z };
  if (reason) bus.emit("vault:shield:bypass", { ...event, reason });
  if (!result) return { result, amount };
  bus.emit(`vault:shield:${result}`, { ...event, left: shield.points / stats.guardPoints });
  if (result !== "timed") return { result, amount: Math.max(damage, Math.min(amount, damage * stats.health / build.hero.health)) };
  world.hitStop.impact({ heavy: true });
  // Several blows met with one raise are still one block.
  if (!met) world.addFocus(FOCUS.evade);
  const state = world.enemyAttacks.get(attackerId), enemy = world.actors.get(attackerId);
  if (shot) returnShot(world, shot, enemy);
  else if (state && enemy?.hp > 0) {
    openEnemy(state, stats.openTime);
    enemy.timer = 0;
    bus.emit("vault:enemy:open", { id: attackerId, x: enemy.x, z: enemy.z, seconds: state.opened });
  }
  // Answering a blow at the right moment is worth the same whether the hero rolls or stands.
  bus.emit("vault:dodge:evade", { attackerId, attack, blocked: true });
  return { result, amount: 0 };
}

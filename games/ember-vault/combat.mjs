import { chainedAttack, insideArea } from "./attacks.mjs";
import { floorField, insideArena, standsInTheWay } from "./zone.mjs";

/** Seconds an enemy takes to climb out of the ground. It cannot act yet, but it can be struck. */
export const RISE = 0.9;

/** Seconds from starting a swing to its blow, for the hero's attacks and for the last part of an enemy's. */
export const PLAYER_IMPACT_DELAY = 1 / 6;
/** `cooldown` runs from the start of the dodge; a press up to `buffer` seconds early still counts. */
export const DODGE = { duration: 0.32, invulnerable: 0.22, cooldown: 0.8, distance: 3.6, buffer: 0.25 };
/**
 * Every enemy attack signals "dodge now" this many seconds before it lands, whenever its area stops following the player.
 * A dodge started 0.15 to 0.35 seconds after the signal is then still protected, or already clear, at the blow.
 */
export const DODGE_CUE = 0.4;

export function advancePlayerAttack(state, dt, held = false) {
  state.cooldown = Math.max(0, state.cooldown - dt);
  if (state.pending <= 0) return false;
  if (state.draw) {
    state.elapsed += dt;
    state.charge = Math.min(1, Math.max(0, (state.elapsed - PLAYER_IMPACT_DELAY) / (state.draw - PLAYER_IMPACT_DELAY)));
    if (state.charge > 1 - 1e-9) state.charge = 1;
    if (held && state.charge < 1 && state.pending <= dt + 1e-9) {
      state.pending = dt;
      state.cooldown = 0.4 - PLAYER_IMPACT_DELAY + dt;
      return false;
    }
    if (state.pending < dt + 1e-9) state.pending = dt;
  }
  state.pending -= dt;
  if (state.pending > 0) return false;
  state.pending = 0;
  return true;
}

export function startPlayerAttack(state, draw) {
  if (state.cooldown > 0) return false;
  state.cooldown = 0.4;
  state.pending = PLAYER_IMPACT_DELAY;
  if (draw) Object.assign(state, { draw, elapsed: 0, charge: 0 });
  return true;
}

export function createHitStop() {
  let remaining = 0;
  return {
    get active() { return remaining > 0; },
    impact({ killing = false, heavy = false } = {}) {
      remaining = Math.max(remaining, killing ? 0.085 : heavy ? 0.06 : 0.035);
    },
    consume(dt) {
      if (remaining <= 0) return false;
      remaining = Math.max(0, remaining - dt);
      return true;
    },
  };
}

/** Drops a swing that has not landed yet and gives its cooldown back, so a dodge never waits for one. */
export function cancelPlayerAttack(state) {
  if (state.pending <= 0) return false;
  state.pending = 0;
  state.cooldown = 0;
  if (state.draw) state.charge = state.elapsed = 0;
  return true;
}

export function createDodge() {
  return { elapsed: Infinity, cooldown: 0, wanted: 0, dx: 0, dz: 1 };
}

export const isDodging = (state) => state.elapsed < DODGE.duration;
export const isInvulnerable = (state) => isDodging(state) && state.elapsed <= DODGE.invulnerable;

export function requestDodge(state) {
  state.wanted = DODGE.buffer;
}

/** Starts a requested dodge as soon as the cooldown allows. */
export function startDodge(state, direction) {
  if (state.wanted <= 0 || state.cooldown > 0 || isDodging(state)) return false;
  Object.assign(state, { elapsed: 0, cooldown: DODGE.cooldown, wanted: 0, rewarded: false, dx: direction.x, dz: direction.z });
  return true;
}

/** Advances the timers and returns how far the dodge travels in this step: fast at first, easing out. */
export function advanceDodge(state, dt) {
  state.cooldown = Math.max(0, state.cooldown - dt);
  state.wanted = Math.max(0, state.wanted - dt);
  if (!isDodging(state)) { state.elapsed += dt; return 0; }
  const travelled = (time) => { const t = Math.min(1, time / DODGE.duration); return DODGE.distance * t * (1.6 - 0.6 * t); };
  const before = travelled(state.elapsed);
  state.elapsed += dt;
  return travelled(state.elapsed) - before;
}

/** Moves in short steps, so even a fast actor cannot pass through a wall or out of the locked arena. */
export function moveFar(actor, direction, distance, move, arenaBound) {
  const steps = Math.ceil(distance / 0.1);
  for (let i = 0; i < steps; i++) move(actor, direction.x * distance / steps, direction.z * distance / steps, arenaBound);
}

export function createEnemyAttack(cooldown = 0) {
  return { cooldown, attack: null, area: null, windup: 0, recovery: 0, leap: 0, last: -1, animated: false, opened: 0, counter: false, exposed: false, clean: false };
}

/** True from the start of a wind-up until the enemy may move again. */
export const isAttacking = (state) => Boolean(state?.attack);
/** True once the area no longer follows the player. */
export const isCommitted = ({ attack, windup }) => Boolean(attack) && windup <= attack.windup - attack.track;

function aimArea(state, enemy, target) {
  const { attack, area } = state, atTarget = attack.at === "target";
  if (!isCommitted(state)) {
    const x = target.x - enemy.x, z = target.z - enemy.z, distance = Math.hypot(x, z);
    if (distance > 0.001) { area.dx = x / distance; area.dz = z / distance; }
    if (atTarget) { area.x = target.x; area.z = target.z; }
  }
  // Once fixed, knockback cannot slide a warned blow back over a fleeing hero.
  if (!atTarget && state.windup > PLAYER_IMPACT_DELAY && !isCommitted(state)) { area.x = enemy.x; area.z = enemy.z; }
}

function beginEnemyAttack(state, attack, enemy, target, keepFacing = false) {
  const { area } = state;
  if (!keepFacing) state.clean = true;
  Object.assign(state, { attack, windup: attack.windup, recovery: 0, leap: 0, animated: false,
    area: { x: enemy.x, z: enemy.z, dx: area?.dx ?? 0, dz: area?.dz ?? 1, shape: attack.shape } });
  const x = target.x - enemy.x, z = target.z - enemy.z, distance = Math.hypot(x, z);
  if (!keepFacing && distance > 0.001) Object.assign(state.area, { dx: x / distance, dz: z / distance });
  if (attack.at === "target") Object.assign(state.area, { x: target.x, z: target.z });
}

/**
 * Runs one enemy's attack. Returns "start" when a wind-up begins, "swing" when the blow itself starts,
 * "impact" at the instant the area is hit, "waiting" when a follow-up needs a turn, and null otherwise.
 * `state.leap` is the distance still to cover.
 * An enemy standing open (sim/shield.mjs) only waits.
 */
export function updateEnemyAttack(state, dt, { attacks, rest, enemy, target, canStart, canChain }) {
  if (state.opened > 0) {
    state.opened = Math.max(0, state.opened - dt);
    if (state.opened === 0) Object.assign(state, { counter: false, exposed: false, cooldown: rest });
    return null;
  }
  state.cooldown = Math.max(0, state.cooldown - dt);
  if (state.windup > 0) {
    state.windup = state.windup <= dt + 1e-9 ? 0 : state.windup - dt;
    if (Math.abs(state.windup - DODGE_CUE) < 1e-9) state.windup = DODGE_CUE;
    aimArea(state, enemy, target);
    if (state.windup === 0) { state.recovery = state.attack.recovery; return "impact"; }
    if (state.windup > PLAYER_IMPACT_DELAY + (state.attack.projectile?.flight ?? 0) + 1e-9 || state.animated) return null;
    state.animated = true;
    const { leap } = state.attack;
    state.leap = leap === "target" ? Math.hypot(state.area.x - enemy.x, state.area.z - enemy.z) : leap ?? 0;
    if (state.attack.crash) Object.assign(state, { fromX: enemy.x, fromZ: enemy.z });
    return "swing";
  }
  if (state.attack) {
    state.recovery = Math.max(0, state.recovery - dt);
    if (state.recovery > 0) return null;
    const next = chainedAttack(state.attack, attacks, Math.hypot(target.x - enemy.x, target.z - enemy.z));
    if (next) {
      if (canChain && !canChain(next)) return "waiting";
      beginEnemyAttack(state, next, enemy, target, true);
      return "start";
    }
    Object.assign(state, { attack: null, area: null, cooldown: rest });
    return null;
  }
  if (!canStart || state.cooldown > 0) return null;
  const index = nextAttackIndex(state, attacks, enemy, target);
  if (index < 0) return null;
  state.last = index;
  beginEnemyAttack(state, attacks[index], enemy, target);
  return "start";
}

export function nextAttackIndex(state, attacks, enemy, target) {
  const distance = Math.hypot(target.x - enemy.x, target.z - enemy.z);
  // Attacks come round in a fixed order, skipping those that do not suit the distance, so they can be learnt.
  for (let i = 1; i <= attacks.length; i++) {
    const index = (state.last + i) % attacks.length, attack = attacks[index];
    if (distance < (attack.from ?? 0) || distance > attack.reach) continue;
    return index;
  }
  return -1;
}

/** How far a leaping enemy moves in this step, so that it arrives as the blow lands. */
export function leapStep(state, dt) {
  if (state.leap <= 0) return 0;
  const step = state.windup > 0 ? Math.min(state.leap, state.leap * dt / (state.windup + dt)) : state.leap;
  state.leap = state.windup > 0 ? state.leap - step : 0;
  return step;
}

export function clearLine(zone, from, to) {
  const distance = Math.hypot(to.x - from.x, to.z - from.z);
  const steps = Math.ceil(distance / 0.1);
  for (let i = 1; i < steps; i++) {
    if (floorField(zone, from.x + (to.x - from.x) * i / steps,
      from.z + (to.z - from.z) * i / steps) < 0.5) return false;
  }
  return true;
}

/** Whether a finished wind-up reaches the player: inside the warned area, with no wall in between. */
export function areaHits(zone, area, player) {
  return insideArea(area, player) && clearLine(zone, area, player);
}

/** Gives a boss from an older save today's health, keeping the share it had left. */
export function refitBossHealth(boss, maxHp) {
  if (boss.maxHp === maxHp) return;
  boss.hp = boss.hp > 0 ? Math.min(1, boss.hp / boss.maxHp) * maxHp : 0;
  boss.maxHp = maxHp;
}

export function canStandInZone(zone, x, z, arenaBound = false) {
  for (const [dx, dz] of [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]]) {
    if (floorField(zone, x + dx, z + dz) < 0.5) return false;
  }
  return !standsInTheWay(zone, x, z) && (!arenaBound || insideArena(zone, { x, z }));
}

export function advanceProjectile(projectile, dt, zone, enemies, arenaLocked) {
  const sealed = arenaLocked && projectile.team === "hero";
  if (sealed && !insideArena(zone, projectile)) return { type: "wall" };
  const distance = Math.min(projectile.speed * dt, projectile.remaining);
  const steps = Math.max(1, Math.ceil(distance / 0.08));
  for (let i = 0; i < steps; i++) {
    const step = distance / steps;
    projectile.x += projectile.dx * step;
    projectile.z += projectile.dz * step;
    projectile.remaining -= step;
    if (floorField(zone, projectile.x, projectile.z) < 0.5) return { type: "wall" };
    const target = enemies.find((enemy) => enemy.hp > 0 && (!enemy.boss || arenaLocked) && !projectile.contacts?.includes(enemy.id)
      && Math.hypot(enemy.x - projectile.x, enemy.z - projectile.z) <= (enemy.boss ? 1.1 : enemy.elite ? 0.8 : 0.7)
      && (!sealed || insideArena(zone, enemy)) && clearLine(zone, projectile, enemy));
    if (target) return { type: "hit", target };
    // Only now, or a guardian pressed against the edge could not be hit from the edge itself.
    if (sealed && !insideArena(zone, projectile)) return { type: "wall" };
  }
  return projectile.remaining <= 1e-8 ? { type: "expired" } : null;
}

export function knockback(actor, direction, move) {
  const distance = actor.boss ? 0.2 : actor.elite ? 0.55 : 0.85;
  moveFar(actor, direction, distance, move, Boolean(actor.boss));
}

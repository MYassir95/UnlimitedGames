import { floorField, insideArena } from "./zone.mjs";

export const PLAYER_IMPACT_DELAY = 1 / 6;
export const ENEMY_WINDUP = 0.35;
export const ENEMY_RANGE = 1.2;

export function advancePlayerAttack(state, dt) {
  state.cooldown = Math.max(0, state.cooldown - dt);
  if (state.pending <= 0) return false;
  state.pending -= dt;
  if (state.pending > 0) return false;
  state.pending = 0;
  return true;
}

export function startPlayerAttack(state) {
  if (state.cooldown > 0) return false;
  state.cooldown = 0.4;
  state.pending = PLAYER_IMPACT_DELAY;
  return true;
}

export function createHitStop() {
  let remaining = 0;
  return {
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

export function updateEnemyAttack(state, dt, inRange) {
  state.cooldown = Math.max(0, state.cooldown - dt);
  if (state.windup > 0) {
    state.windup = Math.max(0, state.windup - dt);
    return state.windup === 0 ? "impact" : null;
  }
  if (inRange && state.cooldown <= 0) {
    state.cooldown = 1;
    state.windup = ENEMY_WINDUP;
    return "start";
  }
  return null;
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

export function enemyCanHit(zone, enemy, player) {
  return Math.hypot(player.x - enemy.x, player.z - enemy.z) <= ENEMY_RANGE && clearLine(zone, enemy, player);
}

export function canStandInZone(zone, x, z, arenaBound = false) {
  for (const [dx, dz] of [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]]) {
    if (floorField(zone, x + dx, z + dz) < 0.5) return false;
  }
  return !arenaBound || insideArena(zone, { x, z });
}

export function advanceProjectile(projectile, dt, zone, enemies, arenaLocked) {
  const distance = Math.min(projectile.speed * dt, projectile.remaining);
  const steps = Math.max(1, Math.ceil(distance / 0.08));
  for (let i = 0; i < steps; i++) {
    const step = distance / steps;
    projectile.x += projectile.dx * step;
    projectile.z += projectile.dz * step;
    projectile.remaining -= step;
    if (floorField(zone, projectile.x, projectile.z) < 0.5) return { type: "wall" };
    const target = enemies.find((enemy) => enemy.hp > 0 && (!enemy.boss || arenaLocked)
      && Math.hypot(enemy.x - projectile.x, enemy.z - projectile.z) <= (enemy.boss ? 1.1 : enemy.elite ? 0.8 : 0.7));
    if (target) return { type: "hit", target };
  }
  return projectile.remaining <= 1e-8 ? { type: "expired" } : null;
}

export function knockback(actor, direction, move) {
  const distance = actor.boss ? 0.2 : actor.elite ? 0.55 : 0.85;
  const steps = Math.ceil(distance / 0.1);
  for (let i = 0; i < steps; i++) move(actor, direction.x * distance / steps, direction.z * distance / steps, Boolean(actor.boss));
}

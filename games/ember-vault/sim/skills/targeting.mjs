import { canStandInZone, moveFar } from "../../combat.mjs";
import { insideArena } from "../../zone.mjs";
import { aimDirection } from "../../aim.mjs";

export function sealArena({ zone, floor, hero, controls, bus }) {
  if (zone.bossDefeated || zone.arenaLocked || !insideArena(floor, hero)) return;
  zone.arenaLocked = true;
  controls.path = [];
  controls.routeTimer = 0;
  bus.emit("vault:arena:sealed", { floor: floor.floor });
}

// Trace the whole route, including the near edge of a pit and BOTH sides of the seal.
// Only an actor entering the arena closes it. A ground target cannot seal it remotely.
export function trace(world, from, aim, distance, travel = false) {
  let x = from.x, z = from.z, bound = world.zone.arenaLocked;
  const steps = Math.ceil(distance / 0.08);
  for (let i = 1; i <= steps; i++) {
    const next = { x: from.x + aim.x * distance * i / steps, z: from.z + aim.z * distance * i / steps };
    if (!canStandInZone(world.floor, next.x, next.z, bound)) break;
    if (travel && !world.zone.bossDefeated && insideArena(world.floor, next)) bound = true;
    ({ x, z } = next);
  }
  return { x, z };
}

export function travelHero(world, aim, distance) {
  const { hero, controls, velocity } = world;
  Object.assign(hero, trace(world, hero, aim, distance, true));
  velocity.x = velocity.z = 0;
  controls.path = [];
  controls.targetId = null;
  sealArena(world);
}

/**
 * Pushes an enemy along a line until something solid stops it, and pins it there. A guardian is not moved, but is
 * pinned against whatever is as close behind it. Returns whether it was pinned.
 */
export function drive(world, foe, { dx, dz, drive: distance, root, refund = 0, damage, attackerId, attack }) {
  if (foe.hp <= 0) return false;
  const aim = { x: dx, z: dz }, far = distance * (foe.elite ? 0.6 : 1), end = trace(world, foe, aim, far);
  const gone = Math.hypot(end.x - foe.x, end.z - foe.z);
  if (!foe.boss) moveFar(foe, aim, gone, world.move, world.zone.arenaLocked);
  if (gone > far - 0.05) return false;
  world.refundFocus(refund);
  world.bus.emit("vault:pinned", { id: foe.id, x: foe.x, z: foe.z, dx, dz });
  world.hit({ targetId: foe.id, attackerId, attack, amount: damage, statuses: foe.boss ? [] : [{ kind: "root", duration: root }] });
  return true;
}

export function reach(hero, { cursor }, range) {
  return cursor ? Math.min(range, Math.hypot(cursor.x - hero.x, cursor.z - hero.z)) : range;
}

// Ground casts hold the selected point even if the hero strafes during the wind-up.
export function ground(world, cast, range) {
  const { hero } = world;
  const aim = cast.cursor ? aimDirection(hero, cast.cursor, cast.aim) : cast.aim;
  return trace(world, hero, aim, reach(hero, cast, range));
}

export function heroArea(world, kind, shape, multiplier, extra = {}) {
  return world.area({ team: "hero", attackerId: "hero", kind, x: world.hero.x, z: world.hero.z,
    duration: 0, shape, damage: world.stats.damage * multiplier, ...extra });
}

export const stagger = (power, duration = 0.85) => ({ kind: "stagger", power, duration });

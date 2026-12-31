import { areaHits, clearLine, moveFar } from "../combat.mjs";
import { insideArena } from "../zone.mjs";
import { aimDirection } from "../aim.mjs";
import { advanceTimer, startTimer } from "./timers.mjs";

export function createArea(world, spec) {
  if (!["hero", "enemy"].includes(spec.team)) throw new RangeError("Expected an area team");
  const area = { dx: 0, dz: 1, ...spec, ...startTimer(spec) };
  world.areas.push(area);
  world.bus.emit("vault:area:created", { ...area });
  return area;
}

function affect(world, area) {
  const hostile = area.team === "enemy";
  const sealed = !hostile && world.zone.arenaLocked;
  if (sealed && !insideArena(world.floor, area)) return;
  let rewarded = false, caught = 0;
  for (const actor of hostile ? [world.hero] : world.enemies) {
    if ((sealed && !insideArena(world.floor, actor)) || area.contacts?.includes(actor.id) || (area.except && area.except === actor.id)) continue;
    if (actor.hp <= 0 || !areaHits(world.floor, area, actor)) continue;
    const hit = world.hit({ targetId: hostile ? "hero" : actor.id, attackerId: area.attackerId, attack: area.kind,
      amount: area.damage ?? 0, statuses: actor.boss ? area.bossStatuses ?? area.statuses : area.statuses,
      overTime: Boolean(area.interval), basic: area.basic, rewarded, depth: area.depth, from: { x: area.x, z: area.z } });
    if (!hit && hostile) continue;
    if (hit) caught += actor.boss ? 2 : 1;
    if (hit) rewarded = true; // One Focus reward per attack, even for a cleave.
    // A raised shield takes the wound out of a blow, but it was still struck.
    area.contacts?.push(actor.id);
    if (actor.boss && area.contacts) world.skills.dash.remaining = 0;
    if (area.shove && !actor.boss && actor.hp > 0) {
      const side = (actor.x - area.x) * area.dz - (actor.z - area.z) * area.dx < 0 ? -1 : 1;
      moveFar(actor, { x: side * area.dz, z: -side * area.dx }, area.shove * (actor.elite ? 0.6 : 1), world.move, sealed);
    }
  }
  if (area.refund && caught > 1) world.addFocus(area.refund);
}

function advanceField(world, area, dt) {
  const { destination, pull } = area;
  if (destination) {
    const distance = Math.hypot(destination.x - area.x, destination.z - area.z);
    const part = distance ? Math.min(1, area.speed * dt / distance) : 0;
    area.previous = { x: area.x, z: area.z };
    area.x += (destination.x - area.x) * part;
    area.z += (destination.z - area.z) * part;
  }
  if (!pull) return;
  const sealed = world.zone.arenaLocked;
  if (sealed && !insideArena(world.floor, area)) return;
  for (const foe of world.enemies) {
    if (foe.boss || foe.asleep || foe.rise > 0 || foe.hp <= 0 || (sealed && !insideArena(world.floor, foe)) || !areaHits(world.floor, area, foe)) continue;
    const distance = Math.hypot(area.x - foe.x, area.z - foe.z);
    if (distance > 0.45) moveFar(foe, aimDirection(foe, area), Math.min(distance - 0.45, pull * (foe.elite ? 0.6 : 1) * dt), world.move, sealed);
  }
}

/** How near an orb a bolt has to pass. */
const ORB = 0.7;

const armed = ({ charged, remaining, duration }) => charged && remaining > 0 && duration - remaining >= charged.arm;

/** The orb a player points at. It goes before any enemy nearby, or the pull toward enemies would spoil the shot. */
export function aimedOrb({ areas, hero, stats, floor }, aim) {
  return areas.find((area) => {
    const x = area.x - hero.x, z = area.z - hero.z, along = x * aim.x + z * aim.z;
    return armed(area) && along > 0 && along <= stats.range && Math.abs(x * aim.z - z * aim.x) <= ORB * 1.5 && clearLine(floor, hero, area);
  });
}

/** A hero's bolt that meets an orb is spent on it, and the orb goes up with its full strength in the same step. */
export function setOff(world, { x, z, dx, dz, remaining }, distance) {
  const orb = world.areas.find((area) => {
    if (!armed(area)) return false;
    const along = Math.max(0, Math.min(distance, remaining, (area.x - x) * dx + (area.z - z) * dz));
    return Math.hypot(area.x - x - dx * along, area.z - z - dz * along) <= ORB && clearLine(world.floor, { x, z }, area);
  });
  if (!orb) return false;
  Object.assign(orb, { damage: orb.charged.damage, statuses: orb.charged.statuses, refund: orb.charged.refund, lit: true, remaining: 0 });
  return true;
}

function burst(world, area) {
  // A finishing blow replaces the last tick, so it gets one impact and one set of triggers.
  if (area.finale && area.remaining <= 1e-9) area = { ...area, ...area.finale, interval: undefined };
  world.bus.emit(area.interval ? "vault:area:tick" : "vault:area:burst", { ...area });
  affect(world, area);
}

export function updateAreas(world, dt) {
  if (!world.areas.length) return;
  const areas = world.areas;
  world.areas = [];
  for (const area of areas) {
    if (area.destination || area.pull) advanceField(world, area, Math.min(dt, area.remaining));
    if (area.contacts) {
      if (!world.skills.dash) area.remaining = 0;
      area.x = world.hero.x;
      area.z = world.hero.z;
      if (world.skills.dash) {
        affect(world, area);
        if (!world.skills.dash.remaining) { world.skills.dash = null; area.remaining = 0; }
      }
    }
    if (advanceTimer(area, dt, () => burst(world, area))) {
      if (!area.interval && !area.contacts) burst(world, area);
      world.bus.emit("vault:area:ended", { ...area });
    } else world.areas.push(area);
  }
}

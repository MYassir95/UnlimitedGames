import { areaHits, moveFar } from "../combat.mjs";
import { insideArena } from "../zone.mjs";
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
  let basic = area.basic;
  for (const actor of hostile ? [world.hero] : world.enemies) {
    if ((sealed && !insideArena(world.floor, actor)) || area.contacts?.includes(actor.id)) continue;
    if (actor.hp <= 0 || !areaHits(world.floor, area, actor)) continue;
    const hit = world.hit({ targetId: hostile ? "hero" : actor.id, attackerId: area.attackerId, attack: area.kind,
      amount: area.damage ?? 0, statuses: area.statuses, overTime: Boolean(area.interval), basic, depth: area.depth });
    if (!hit) continue;
    basic = false; // One Focus reward per attack, even for a cleave.
    area.contacts?.push(actor.id);
    if (actor.boss && area.contacts) world.skills.dash.remaining = 0;
    if (area.shove && !actor.boss && actor.hp > 0) {
      const side = (actor.x - area.x) * area.dz - (actor.z - area.z) * area.dx < 0 ? -1 : 1;
      moveFar(actor, { x: side * area.dz, z: -side * area.dx }, area.shove * (actor.elite ? 0.6 : 1), world.move, sealed);
    }
  }
}

function burst(world, area) {
  world.bus.emit(area.interval ? "vault:area:tick" : "vault:area:burst", { ...area });
  affect(world, area);
}

export function updateAreas(world, dt) {
  if (!world.areas.length) return;
  const areas = world.areas;
  world.areas = [];
  for (const area of areas) {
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

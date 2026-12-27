import { areaHits } from "../combat.mjs";
import { advanceTimer, startTimer } from "./timers.mjs";

export function createArea(world, spec) {
  if (!["hero", "enemy"].includes(spec.team)) throw new RangeError("Expected an area team");
  const area = { dx: 0, dz: 1, ...spec, ...startTimer(spec) };
  world.areas.push(area);
  world.bus.emit("vault:area:created", { ...area });
  return area;
}

function burst(world, area) {
  const hostile = area.team === "enemy";
  world.bus.emit(area.interval ? "vault:area:tick" : "vault:area:burst", { ...area });
  for (const actor of hostile ? [world.hero] : world.enemies) {
    if (actor.hp <= 0 || !areaHits(world.floor, area, actor)) continue;
    world.hit({ targetId: hostile ? "hero" : actor.id, attackerId: area.attackerId, attack: area.kind,
      amount: area.damage ?? 0, statuses: area.statuses, overTime: Boolean(area.interval), depth: area.depth });
  }
}

export function updateAreas(world, dt) {
  if (!world.areas.length) return;
  const areas = world.areas;
  world.areas = [];
  for (const area of areas) {
    if (advanceTimer(area, dt, () => burst(world, area))) {
      if (!area.interval) burst(world, area);
      world.bus.emit("vault:area:ended", { ...area });
    } else world.areas.push(area);
  }
}

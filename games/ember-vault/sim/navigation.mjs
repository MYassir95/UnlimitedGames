import { findPath, createFlowField } from "../../../template/src/ai/index.js";
import { canStandInZone } from "../combat.mjs";
import { blocked, cellAt, standsAt, worldAt } from "../zone.mjs";

/** Cells around the hero that go on the map, before anything adds to it. */
const SIGHT = 4;
const exploration = new WeakMap();

export function revealMap(world) {
  const { floor, hero, zone, stats } = world, reach = SIGHT + stats.sight, cell = cellAt(hero.x, hero.z);
  const explored = zone.explored;
  let map = exploration.get(world);
  if (!map || map.floor !== floor || map.explored !== explored || map.found.size !== explored?.length) {
    map = { floor, explored, found: new Set(explored) };
    exploration.set(world, map);
  }
  // Nothing new can be seen from the same cell.
  const from = `${cell.x},${cell.y},${reach}`;
  if (map.from === from) return;
  const { found } = map, before = found.size;
  for (let y = Math.max(0, cell.y - reach); y <= Math.min(floor.height - 1, cell.y + reach); y++) {
    for (let x = Math.max(0, cell.x - reach); x <= Math.min(floor.width - 1, cell.x + reach); x++) {
      if (Math.hypot(x - cell.x, y - cell.y) <= reach) found.add(y * floor.width + x);
    }
  }
  if (found.size !== before || explored?.length !== before) zone.explored = map.explored = [...found];
  map.from = from;
}

export function createNavigation(floor, hero, zone) {
  let flow = null, flowKey = "";
  const isBlocked = (x, y) => blocked(floor, x, y) || standsAt(floor, x, y);
  /** The cell an actor counts as being in. Someone leaning against a shrine is on whichever side of it they stand. */
  function cellOf({ x, z }) {
    const cell = cellAt(x, z);
    if (!standsAt(floor, cell.x, cell.y)) return cell;
    const middle = worldAt(cell), dx = x - middle.x, dz = z - middle.z;
    return Math.abs(dx) > Math.abs(dz) ? { x: cell.x + (dx < 0 ? -1 : 1), y: cell.y } : { x: cell.x, y: cell.y + (dz < 0 ? -1 : 1) };
  }
  const canStand = (point) => canStandInZone(floor, point.x, point.z, zone.arenaLocked);

  function move(actor, dx, dz, arenaBound = false) {
    if (canStandInZone(floor, actor.x + dx, actor.z, arenaBound)) actor.x += dx;
    if (canStandInZone(floor, actor.x, actor.z + dz, arenaBound)) actor.z += dz;
  }

  function routeTo(point) {
    const result = findPath(floor, cellOf(hero), cellOf(point), { isBlocked, smooth: false });
    const path = result ? result.slice(1).map(worldAt) : [];
    if (result && canStand(point)) path.push({ x: point.x, z: point.z });
    return path;
  }

  /** Go straight when possible, otherwise as close to the click as open ground allows. */
  function walkToward(point) {
    const steps = Math.max(1, Math.ceil(Math.hypot(point.x - hero.x, point.z - hero.z) / 0.1));
    const open = Array.from({ length: steps }, (_, i) => ({
      x: hero.x + (point.x - hero.x) * (i + 1) / steps, z: hero.z + (point.z - hero.z) * (i + 1) / steps,
    })).map((near) => canStand(near) ? near : null);
    if (open.every(Boolean)) return [open.at(-1)];
    for (const near of open.reverse()) {
      if (!near) continue;
      const path = routeTo(near);
      if (path.length) return path;
    }
    return [];
  }

  function field() {
    const cell = cellOf(hero);
    const key = `${cell.x},${cell.y}`;
    if (key !== flowKey) {
      flowKey = key;
      flow = createFlowField(floor, cell, { isBlocked });
    }
    return flow;
  }
  return { move, routeTo, walkToward, field, cellOf };
}

import { createRng } from "../../../template/src/procgen/index.js";
import { TILE_SIZE, blocked, floorField, worldAt } from "../zone.mjs";
import { createSight } from "./sight.mjs";

/** Loose stone lying on walkable ground stays below this height, so nothing there looks solid. */
export const FLAT_DEBRIS_HEIGHT = 0.12;
export const TORCH_HEIGHT = 1.45;
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const LIGHT_SPACING = 7.5;
const PROP_SPACING = 4;

/** True when a disc touches no ground an actor can stand on. */
export function clearOfFloor(zone, x, z, radius) {
  if (floorField(zone, x, z) >= 0.5) return false;
  for (let i = 0; i < 16; i++) {
    const angle = i * Math.PI / 8;
    if (floorField(zone, x + Math.cos(angle) * radius, z + Math.sin(angle) * radius) >= 0.5) return false;
  }
  return true;
}

function findAlcoves(zone) {
  const found = [];
  for (let y = 1; y < zone.height - 1; y++) for (let x = 1; x < zone.width - 1; x++) {
    if (!blocked(zone, x, y)) continue;
    for (const [dx, dy] of SIDES) {
      if (blocked(zone, x + dx, y + dy)) continue;
      const cx = x * TILE_SIZE, cz = y * TILE_SIZE;
      let reach = 0;
      while (reach < TILE_SIZE && floorField(zone, cx + dx * reach, cz + dy * reach) < 0.36) reach += 0.05;
      const point = { x: cx + dx * (reach - 0.5), z: cz + dy * (reach - 0.5), facing: Math.atan2(dx, dy), radius: 0.9 };
      if (!clearOfFloor(zone, point.x, point.z, 0.42)) continue;
      const enclosed = Array.from({ length: 9 }, (_, i) => point.facing + Math.PI / 2 + i * Math.PI / 8)
        .every((angle) => floorField(zone, point.x + Math.sin(angle) * 1.5, point.z + Math.cos(angle) * 1.5) < 0.42);
      if (enclosed) found.push(point);
    }
  }
  return found;
}

/**
 * Chooses alcoves cut into the rock for everything solid. The result depends only on the zone and
 * its seed, never on the camera or the player.
 */
export function planAlcoves(zone, seed) {
  const rng = createRng(`${seed}:alcoves`);
  const chosen = [];
  const near = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const ledges = zone.hazards?.filter((h) => h.kind === "ledge").flatMap((h) => h.cells.map(worldAt)) ?? [];
  const open = rng.shuffle(findAlcoves(zone)).filter((point) => ledges.every((p) => near(point, p) > 4));
  const take = (index, kind) => chosen.push({ ...open.splice(index, 1)[0], kind });
  const center = worldAt(zone.arena.center);
  for (const cell of [zone.entrance, zone.treasure, zone.shop]) {
    const point = worldAt(cell);
    let best = -1;
    open.forEach((spot, i) => {
      if (chosen.some((other) => near(other, spot) < 3)) return;
      if (near(spot, point) < 9 && (best < 0 || near(spot, point) < near(open[best], point))) best = i;
    });
    if (best >= 0) take(best, "brazier");
  }
  const spread = (spacing, kindOf, condition = () => true) => {
    for (let i = 0; i < open.length;) {
      if (condition(open[i]) && chosen.every((other) => near(other, open[i]) >= spacing)) take(i, kindOf());
      else i++;
    }
  };
  spread(5, () => "brazier", (spot) => near(spot, center) < 15);
  const spacing = zone.theme === "vault" ? 11 : LIGHT_SPACING;
  // Give the through route first pick of the available niches. From a fork
  // the next light on the worn stone is visible beyond the current one.
  for (const way of zone.metadata.ways ?? []) {
    let ahead = spacing;
    for (let i = 1; i < way.length; i++) {
      const a = worldAt(way[i - 1]), b = worldAt(way[i]), length = near(a, b);
      for (; ahead < length; ahead += spacing) {
        const point = { x: a.x + (b.x - a.x) * ahead / length, z: a.z + (b.z - a.z) * ahead / length };
        let best = -1, reach = 6;
        open.forEach((spot, j) => {
          const d = near(spot, point);
          if (d >= reach || chosen.some((other) => near(spot, other) < spacing)) return;
          best = j;
          reach = d;
        });
        if (best >= 0) take(best, "brazier");
      }
      ahead -= length;
    }
  }
  spread(spacing, () => "brazier");
  if (zone.theme === "court") spread(6, () => rng.pick(["statue", "column"]));
  else if (zone.theme !== "vault") spread(PROP_SPACING, () => rng.pick(["statue", "column", "column", "rubble", "rubble"]));
  return chosen;
}

/** Places every rock, column and loose stone for a zone from its terrain contour. */
export function layoutScenery(zone, terrain, alcoves, seed) {
  const rng = createRng(`${seed}:scenery`);
  const vault = zone.theme === "vault", paved = vault || zone.theme === "court";
  const items = [];
  const add = (kind, x, z, scale, extra = {}) => items.push({ kind, x, y: 0, z, scale, yaw: rng.next() * Math.PI * 2,
    tilt: 0, variant: rng.int(0, 6), ...extra });
  for (const alcove of alcoves) {
    const { x, z, facing: yaw } = alcove;
    if (alcove.kind === "brazier") add("brazier", x, z, 1, { yaw });
    else if (alcove.kind === "statue") add("statue", x, z, 1, { yaw, radius: 0.42 });
    else if (alcove.kind === "column") add("column", x, z, 0.38, { height: 0.7 + rng.next() * 1.5 });
    const heap = alcove.kind === "rubble" ? 9 : 3;
    for (let i = 0; i < heap; i++) {
      const angle = rng.next() * Math.PI * 2, reach = rng.next() * 0.75;
      const scale = alcove.kind === "rubble" ? 0.2 + rng.next() * 0.34 : 0.1 + rng.next() * 0.12;
      const px = x + Math.sin(angle) * reach, pz = z + Math.cos(angle) * reach;
      if (clearOfFloor(zone, px, pz, scale * 0.8)) {
        add("rock", px, pz, scale, { y: alcove.kind === "rubble" ? (0.75 - reach) * 0.3 : 0, tilt: rng.next() * 0.8 });
      }
    }
  }
  for (const island of terrain.islands) {
    if (zone.metadata.pillars?.some((p) => Math.hypot(island.x - p.x * TILE_SIZE, island.z - p.y * TILE_SIZE) < 1)) continue;
    const radius = Math.min(0.75, Math.sqrt(island.area / Math.PI) * 0.5);
    if (!clearOfFloor(zone, island.x, island.z, radius)) continue;
    add("column", island.x, island.z, radius, { height: 0.95 + rng.next() * 0.35, y: 0.1 });
    for (let i = 0; i < 7; i++) {
      const angle = rng.next() * Math.PI * 2, scale = 0.14 + rng.next() * 0.2;
      const px = island.x + Math.sin(angle) * (radius + 0.25), pz = island.z + Math.cos(angle) * (radius + 0.25);
      if (clearOfFloor(zone, px, pz, scale * 0.8)) add("rock", px, pz, scale, { y: 0.1 });
    }
  }
  for (const { points, length } of terrain.loops) {
    let next = rng.next();
    for (const point of points) {
      if (point.s < next || length < 6) continue;
      next = point.s + (paved ? 1.55 : 0.3) + rng.next() * 1.3;
      const scale = 0.1 + rng.next() ** 2 * 0.36;
      const inset = 0.05 + scale * 0.35;
      const x = point.x - point.nx * inset, z = point.z - point.nz * inset;
      if (clearOfFloor(zone, x, z, scale * 0.8)) add("rock", x, z, scale, { tilt: rng.next() * 0.6 });
    }
  }
  const { limit } = createSight(zone);
  for (const item of items) if (item.kind === "column") item.height = Math.min(item.height, limit(item.x, item.z));
  // Stumps of a fallen colonnade stand half inside the walls, clear of every walkable point.
  const stumps = items.filter((item) => item.kind !== "rock").map(({ x, z }) => ({ x, z }));
  for (const { points, length } of vault ? [] : terrain.loops) {
    let next = 2 + rng.next() * 4;
    for (const point of points) {
      if (point.s < next || length < 14) continue;
      const radius = 0.3 + rng.next() * 0.1, inset = radius * 1.28 + 0.12, x = point.x - point.nx * inset, z = point.z - point.nz * inset;
      if (!clearOfFloor(zone, x, z, radius * 1.28) || stumps.some((other) => Math.hypot(other.x - x, other.z - z) < 2.6)) continue;
      next = point.s + 5 + rng.next() * 5;
      stumps.push({ x, z });
      add("column", x, z, radius, { height: Math.min(0.55 + rng.next() * 1.05, limit(x, z)) });
    }
  }
  const center = worldAt(zone.arena.center);
  const clear = new Set([...(zone.events ?? []).map((e) => e.cell), ...(zone.hazards ?? []).flatMap((h) => h.cells)]
    .map(({ x, y }) => y * zone.width + x));
  for (let y = 0; y < zone.height; y++) for (let x = 0; x < zone.width; x++) {
    if (blocked(zone, x, y) || clear.has(y * zone.width + x) || (paved && rng.chance(0.65))) continue;
    const walls = SIDES.filter(([dx, dy]) => blocked(zone, x + dx, y + dy)).length;
    const inArena = Math.hypot(x * TILE_SIZE - center.x, y * TILE_SIZE - center.z) < 9;
    const count = rng.chance(walls ? 0.75 : inArena ? 0.12 : 0.3) ? rng.int(1, walls ? 6 : 3) : 0;
    const px = x * TILE_SIZE + (rng.next() - 0.5) * 1.6, pz = y * TILE_SIZE + (rng.next() - 0.5) * 1.6;
    for (let i = 0; i < count; i++) {
      const height = 0.025 + rng.next() ** 2 * 0.085;
      add("pebble", px + (rng.next() - 0.5) * 1.3, pz + (rng.next() - 0.5) * 1.3, height * (0.8 + rng.next() * 0.6), { height });
    }
    // Broken paving: wide enough to read as rubble, flat enough to walk over.
    if (rng.chance(walls ? 0.4 : inArena ? 0.06 : 0.12)) for (let i = rng.int(2, 4); i > 0; i--) {
      const scale = 0.13 + rng.next() * 0.2;
      add("slab", px + (rng.next() - 0.5) * 1.5, pz + (rng.next() - 0.5) * 1.5, scale, { height: 0.05 + rng.next() * 0.06 });
    }
  }
  return items;
}

/**
 * Bakes torchlight into a floor-plan grid: x and z hold the light direction weighted by intensity,
 * intensity is the light reaching the point past the walls, openness darkens corners.
 */
export function bakeTorchlight(terrain, lights, { range = 11 } = {}) {
  const { x0, z0, nx, nz, field } = terrain.grid, { distance } = terrain.solid, step = 0.5;
  const data = new Float32Array(nx * nz * 4);
  const open = (x, z) => {
    const i = Math.round((x - x0) / step), j = Math.round((z - z0) / step);
    return i >= 0 && j >= 0 && i < nx && j < nz && (field[j * nx + i] > -0.02 || distance[j * nx + i] === 0);
  };
  const reachesPoint = (light, x, z, length) => {
    const steps = Math.ceil(length / 0.3);
    let hit = 0;
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      if (t * length > length - 0.8) break;
      if (!open(light.x + (x - light.x) * t, light.z + (z - light.z) * t)) hit++;
    }
    // A few grazing samples only soften the light, which rounds off shadow edges at corners.
    return Math.max(0, 1 - hit / 3);
  };
  for (const light of lights) {
    const i0 = Math.max(0, Math.floor((light.x - range - x0) / step)), i1 = Math.min(nx - 1, Math.ceil((light.x + range - x0) / step));
    const j0 = Math.max(0, Math.floor((light.z - range - z0) / step)), j1 = Math.min(nz - 1, Math.ceil((light.z + range - z0) / step));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const k = j * nx + i;
      if (distance[k] > 2) continue;
      const x = x0 + i * step, z = z0 + j * step, dx = light.x - x, dz = light.z - z, flat = Math.hypot(dx, dz);
      if (flat >= range) continue;
      const window = (1 - (flat / range) ** 4) ** 2;
      const intensity = window * light.strength / (1 + 0.32 * flat * flat) * reachesPoint(light, x, z, flat);
      if (intensity <= 0) continue;
      const size = Math.hypot(dx, 2.4, dz);
      data[k * 4] += dx / size * intensity;
      data[k * 4 + 1] += dz / size * intensity;
      data[k * 4 + 2] += intensity;
    }
  }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    let sum = 0, total = 0;
    for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++) {
      const p = i + a, q = j + b;
      if (p < 0 || q < 0 || p >= nx || q >= nz) continue;
      total++;
      if (field[q * nx + p] > 0) sum++;
    }
    data[(j * nx + i) * 4 + 3] = Math.min(1, sum / total * 1.15);
  }
  return { data, width: nx, height: nz, x0, z0, step };
}

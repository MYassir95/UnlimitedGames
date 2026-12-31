import * as THREE from "../vendor/three/three.module.js";
import { createRng } from "../../../template/src/procgen/index.js";
import { TILE_SIZE, blocked, floorField, worldAt } from "../zone.mjs";
import { buildBay, buildColumn, buildLintel, buildRib, buildRing, buildThrone, buildTower, buildViaduct, createMasonry, lancet, local, placed } from "./masonry.mjs";
import { clearOfFloor } from "./scenery.mjs";
import { LOW, createSight } from "./sight.mjs";
import { createNoise } from "./terrain.mjs";

export { lancet };

const TAU = Math.PI * 2;
/** Each guardian's hall is built differently, so the arena can be told apart at a glance. */
const HALLS = { 1: "nave", 2: "throne", 3: "dome" };
const COLUMN_HEIGHT = 7.8, DOME = 13;

/** The way from the entrance to the guardian, as cells from the arena outwards. */
export const pathToArena = (zone) => pathFrom(zone, zone.arena.center);

function pathFrom(zone, goal) {
  const key = (x, y) => y * zone.width + x, from = new Map([[key(goal.x, goal.y), null]]), queue = [goal];
  const danger = new Set(zone.hazards?.flatMap(({ cells }) => cells.map(({ x, y }) => key(x, y))));
  for (let i = 0; i < queue.length; i++) {
    const cell = queue[i];
    if (cell.x === zone.entrance.x && cell.y === zone.entrance.y) {
      const path = [];
      for (let at = cell; at; at = from.get(key(at.x, at.y))) path.push(at);
      return path.reverse();
    }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cell.x + dx, y = cell.y + dy;
      if (blocked(zone, x, y) || danger.has(key(x, y)) || from.has(key(x, y))) continue;
      from.set(key(x, y), cell);
      queue.push({ x, y });
    }
  }
  return [];
}

const wallClear = (zone, x, z, yaw, width, reach = 0.75) => {
  const tx = Math.cos(yaw), tz = -Math.sin(yaw);
  for (let along = -width / 2; along <= width / 2 + 0.01; along += width / 8) if (!clearOfFloor(zone, x + tx * along, z + tz * along, reach)) return false;
  return true;
};

/** Which ends of a wall have room behind them for a buttress, as another path may run close by. */
const roomBehind = (zone, { x, z, yaw, width }) => [-1, 1].map((side) => {
  const tx = Math.cos(yaw), tz = -Math.sin(yaw), along = side * (width / 2 - 0.5);
  for (let back = 0.5; back <= 2.3; back += 0.3) if (!clearOfFloor(zone, x + tx * along - Math.sin(yaw) * back, z + tz * along - Math.cos(yaw) * back, 0.5)) return false;
  return true;
});

/**
 * Chooses where the great ruins stand. Everything solid keeps clear of walkable ground, and the plan depends
 * only on the zone and its seed.
 */
export function planRuins(zone, seed) {
  const rng = createRng(`${seed}:ruins`), noise = createNoise(`${seed}:ruins`), center = worldAt(zone.arena.center);
  const rim = (zone.arena.radius ?? 4) * TILE_SIZE, bays = [], statues = [], towers = [], trees = [], count = Math.round(TAU * (rim + 2.4) / 5.4);
  const path = pathToArena(zone), outside = path.findIndex((cell) => Math.hypot(cell.x * TILE_SIZE - center.x, cell.y * TILE_SIZE - center.z) > rim + 2.2);
  let gate = null;
  // The narrowest stretch just outside the arena, so the arch spans as little as it can.
  for (let step = outside; outside > 0 && step < Math.min(path.length - 2, outside + 8); step++) {
    const cell = path[step], before = path[Math.max(0, step - 2)], after = path[Math.min(path.length - 1, step + 2)];
    const alongX = Math.abs(after.x - before.x) > Math.abs(after.y - before.y), dx = alongX ? Math.sign(after.x - before.x) : 0, dz = alongX ? 0 : Math.sign(after.y - before.y) || 1;
    const reach = (side) => {
      for (let d = 0; d < 9; d += 0.1) if (floorField(zone, cell.x * TILE_SIZE + dz * side * d, cell.y * TILE_SIZE + dx * side * d) < 0.36) return d;
      return null;
    };
    const right = reach(1), left = reach(-1);
    if (right === null || left === null) continue;
    const shift = (right - left) / 2, x = cell.x * TILE_SIZE + dz * shift, z = cell.y * TILE_SIZE + dx * shift;
    // Both piers stand wholly on solid ground, whatever the walls do on either side of the narrowest point.
    const solid = (half) => {
      for (let across = half; across <= half + 2.4; across += 0.4) for (let along = -2; along <= 1.4; along += 0.4) for (const side of [-1, 1]) {
        if (!clearOfFloor(zone, x + dz * across * side - dx * along, z + dx * across * side - dz * along, 0.12)) return false;
      }
      return true;
    };
    let half = (right + left) / 2 + 0.55;
    while (half < 7.5 && !solid(half)) half += 0.25;
    if (half < (gate?.half ?? 7.5)) gate = { x, z, yaw: Math.atan2(-dx, -dz), half, radius: half + 2.3 };
  }
  const nearGate = (x, z, room) => gate && Math.hypot(x - gate.x, z - gate.z) < room;
  const hall = HALLS[zone.floor] ?? "nave", nave = hall === "nave";
  const site = nave ? null : planHall(zone, { hall, center, rim, nearGate, gate, entry: path[Math.max(outside, 0)], seed });
  for (let i = 0; nave && i < count; i++) {
    const angle = i / count * TAU + 0.12, yaw = Math.atan2(-Math.sin(angle), -Math.cos(angle)), width = TAU * (rim + 2.4) / count + 0.1;
    let spot = null;
    for (let r = rim + 1.2; r < rim + 4.6 && !spot; r += 0.2) {
      const x = center.x + Math.sin(angle) * r, z = center.z + Math.cos(angle) * r;
      if (wallClear(zone, x, z, yaw, width)) spot = { x, z };
    }
    if (!spot || nearGate(spot.x, spot.z, (gate?.radius ?? 0) + 1.2)) continue;
    // Whole stretches stand tall and others are down to the footings, so the ring reads as one collapsed hall.
    const standing = noise(Math.sin(angle) * 1.5 + 5, Math.cos(angle) * 1.5 + 5), height = 1.2 + 8.6 * THREE.MathUtils.smoothstep(standing, 0.24, 0.66);
    bays.push({ ...spot, yaw, width, height, piers: roomBehind(zone, { ...spot, yaw, width }), opening: height > 3 && rng.chance(0.86), seed: rng.int(0, 1e6) });
  }
  const free = (x, z, room) => [...statues, ...towers, ...(site?.throne ? [site.throne] : []), ...(site?.shards ?? [])].every((other) => Math.hypot(other.x - x, other.z - z) > room + (other.radius ?? 1));
  // Two colossi watch the arena from the drop outside, one has fallen.
  for (let i = 0; nave && i < 48 && statues.length < 3; i++) {
    const angle = rng.next() * TAU, r = rim + 6.5 + rng.next() * 5, x = center.x + Math.sin(angle) * r, z = center.z + Math.cos(angle) * r;
    if (!clearOfFloor(zone, x, z, 3.2) || !free(x, z, 9)) continue;
    const fallen = statues.length === 2, height = fallen ? 15 : 13;
    statues.push({ x, z, y: fallen ? -9 : -4.6, yaw: Math.atan2(center.x - x, center.z - z), height, tilt: fallen ? -0.95 : (rng.next() - 0.5) * 0.12, radius: 3.2 });
  }
  for (let i = 0; i < 90 && towers.length < 9; i++) {
    const angle = rng.next() * TAU, r = rim + 13 + rng.next() * 34, x = center.x + Math.sin(angle) * r, z = center.z + Math.cos(angle) * r;
    if (!clearOfFloor(zone, x, z, 6.5) || !free(x, z, 9)) continue;
    towers.push({ x, z, yaw: rng.next() * TAU, half: 2.1 + rng.next() * 1.5, height: -0.5 - rng.next() * 5 - (r - rim) * 0.07, broken: 2 + rng.next() * 4, radius: 5, seed: rng.int(0, 1e6) });
  }
  // The viaduct takes the longest straight run over the drop that passes near the arena.
  let viaduct = null;
  for (let i = 0; i < 64; i++) {
    const angle = rng.next() * TAU, r = rim + 9 + rng.next() * 9, x = center.x + Math.sin(angle) * r, z = center.z + Math.cos(angle) * r, yaw = angle + (rng.next() - 0.5) * 0.7;
    const open = (step) => clearOfFloor(zone, x + Math.cos(yaw) * step, z - Math.sin(yaw) * step, 4) && free(x + Math.cos(yaw) * step, z - Math.sin(yaw) * step, 3.5);
    let from = 0, to = 0;
    while (from > -42 && open(from - 3.5)) from -= 3.5;
    while (to < 42 && open(to + 3.5)) to += 3.5;
    const spans = Math.floor((to - from) / 7);
    if (!open(0) || spans < 3 || spans <= (viaduct?.spans.length ?? 0)) continue;
    const middle = (from + to) / 2, gap = rng.int(1, spans - 2);
    viaduct = { x: x + Math.cos(yaw) * middle, z: z - Math.sin(yaw) * middle, yaw, deck: -4.5 - rng.next() * 2, spans: Array.from({ length: spans }, (_, k) => k !== gap) };
  }
  const line = path.map((cell) => worldAt(cell)).filter((point) => Math.hypot(point.x - center.x, point.z - center.z) < rim + 30);
  const wooded = !zone.theme || zone.theme === "gate";
  const ledges = zone.hazards?.filter((h) => h.kind === "ledge").flatMap((h) => h.cells.map(worldAt)) ?? [];
  for (let i = 0; wooded && i < 260 && trees.length < 15; i++) {
    const near = rng.chance(0.6) && line.length ? rng.pick(line) : { x: center.x + Math.sin(i) * rim, z: center.z + Math.cos(i) * rim };
    const angle = rng.next() * TAU, r = 1.6 + rng.next() * 3.6, x = near.x + Math.sin(angle) * r, z = near.z + Math.cos(angle) * r;
    if (!clearOfFloor(zone, x, z, 0.55) || nearGate(x, z, 4) || trees.some((other) => Math.hypot(other.x - x, other.z - z) < 5.5)) continue;
    if (ledges.some((p) => Math.hypot(p.x - x, p.z - z) < 4)) continue;
    if ([...bays, ...(site?.columns ?? []), ...(site?.ribs ?? [])].some((other) => Math.hypot(other.x - x, other.z - z) < 2.8)) continue;
    if (site?.throne && Math.hypot(site.throne.x - x, site.throne.z - z) < 10) continue;
    trees.push({ x, z, yaw: rng.next() * TAU, scale: 0.75 + rng.next() * 0.65, variant: rng.int(0, 2) });
  }
  const plan = { hall, bays, gate, statues, towers, viaduct, trees, columns: [], lintels: [], ribs: [], rings: [], shards: [], throne: null, ...site, stacks: [], center, rim, path: line, route: [] };
  for (const point of zone.metadata.pillars ?? []) {
    plan.columns.push({ ...worldAt(point), yaw: 0, whole: true, height: 5.7, radius: 0.48 });
  }
  planRoutes(zone, plan, { nearGate, noise, seed });
  clearView(zone, plan);
  planDrop(zone, plan, seed);
  return plan;
}

const facing = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);
const apart = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** The halls of the later guardians: a king's colonnade before his throne, or the ribs of a fallen dome. */
function planHall(zone, { hall, center, rim, nearGate, gate, entry, seed }) {
  const rng = createRng(`${seed}:hall`), noise = createNoise(`${seed}:hall`), door = facing(center, { x: entry.x * TILE_SIZE, z: entry.y * TILE_SIZE });
  const around = (angle, r) => ({ x: center.x + Math.sin(angle) * r, z: center.z + Math.cos(angle) * r });
  const seatAt = (angle, from, to, room) => {
    for (let r = from; r < to; r += 0.2) {
      const spot = around(angle, r);
      if (clearOfFloor(zone, spot.x, spot.z, room)) return nearGate(spot.x, spot.z, (gate?.radius ?? 0) + 1.6) ? null : { ...spot, yaw: facing(spot, center) };
    }
    return null;
  };
  // Ground that has kept its stones comes in stretches, and at least a few always stand.
  const standing = (angle) => THREE.MathUtils.smoothstep(noise(Math.sin(angle) * 1.6 + 5, Math.cos(angle) * 1.6 + 5), 0.28, 0.62);
  if (hall === "throne") {
    // Opposite the door, unless it would tower between the camera and the fight.
    const { limit } = createSight(zone), seats = [];
    for (let turn = 0; turn < 2.7; turn += 0.12) for (const side of [1, -1]) seats.push(seatAt(door + Math.PI + turn * side, rim + 3.6, rim + 9, 4.4));
    const found = seats.filter(Boolean), throne = found.find(({ x, z }) => [-4, -2, 0, 2, 4].every((aside) => [-3, 0, 3].every((back) => limit(x + aside, z + back) > 13))) ?? found[0] ?? null;
    if (throne) throne.radius = 5;
    const slots = Math.round(TAU * (rim + 2) / 3.8), columns = Array.from({ length: slots }, (_, i) => {
      const angle = (i + 0.5) / slots * TAU, spot = seatAt(angle, rim + 0.9, rim + 4.4, 1.15);
      if (!spot || (throne && apart(spot, throne) < 5.4)) return null;
      const whole = standing(angle) > 0.42 || (throne && apart(spot, throne) < 9.5);
      return { ...spot, whole, height: whole ? COLUMN_HEIGHT : 0.9 + rng.next() * 5 };
    });
    const lintels = [];
    columns.forEach((a, i) => {
      const b = columns[(i + 1) % slots];
      if (a?.whole && b?.whole && apart(a, b) < 5.4) lintels.push({ ...between(a, b), y: COLUMN_HEIGHT, snapped: rng.chance(0.3) });
    });
    return { throne, columns: columns.filter(Boolean), lintels };
  }
  const slots = Math.round(TAU * (rim + 2.4) / 6), ribs = Array.from({ length: slots }, (_, i) => {
    const angle = (i + 0.5) / slots * TAU, spot = seatAt(angle, rim + 1.2, rim + 5, 1.75);
    return spot && { ...spot, reach: 0.2 + 0.58 * standing(angle) };
  });
  const rings = [];
  ribs.forEach((a, i) => {
    const b = ribs[(i + 1) % slots];
    if (!a || !b) return;
    for (const angle of [0.3, 0.6]) if (Math.min(a.reach, b.reach) > angle + 0.08) {
      const lean = DOME - Math.cos(angle) * DOME, inward = (rib) => ({ x: rib.x + Math.sin(rib.yaw) * lean, z: rib.z + Math.cos(rib.yaw) * lean });
      const beam = between(inward(a), inward(b));
      if (beam.length < 8.5) rings.push({ ...beam, y: 1.25 + Math.sin(angle) * DOME });
    }
  });
  const shards = [];
  for (let i = 0; i < 80 && shards.length < 10; i++) {
    const spot = around(rng.next() * TAU, rim + 6.5 + rng.next() * 7);
    if (!clearOfFloor(zone, spot.x, spot.z, 3.4) || shards.some((other) => apart(other, spot) < 5)) continue;
    const scale = 4.4 + rng.next() * 2.6;
    shards.push({ ...spot, y: -1.5 + rng.next() * 2.5, yaw: facing(center, spot), tilt: 0.12 + rng.next() * 0.3, roll: Math.PI / 2, scale, variant: 0, radius: 2 });
  }
  return { ribs: ribs.filter(Boolean), rings, shards };
}

/** A beam's place and heading, with x running from `a` to `b`. */
const between = (a, b) => ({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, yaw: Math.atan2(a.z - b.z, b.x - a.x), length: apart(a, b) });

/** Ruins, trees and landmarks along every path, in the manner of the floor's own hall. */
function planRoutes(zone, plan, { nearGate, noise, seed }) {
  const rng = createRng(`${seed}:routes`), { bays, columns, lintels, ribs, trees, center, rim, hall } = plan, edges = [];
  for (let y = 0; y < zone.height; y++) for (let x = 0; x < zone.width; x++) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    if (!blocked(zone, x, y) && blocked(zone, x + dx, y + dy)) edges.push({ x: x * TILE_SIZE, z: y * TILE_SIZE, dx, dz: dy, yaw: Math.atan2(-dx, -dy) });
  }
  const seat = (edge, width, reach) => {
    for (let out = 0.8; out < 4; out += 0.2) {
      const x = edge.x + edge.dx * out, z = edge.z + edge.dz * out;
      if (wallClear(zone, x, z, edge.yaw, width, reach)) return { x, z, yaw: edge.yaw };
    }
    return null;
  };
  const ledges = zone.hazards?.filter((h) => h.kind === "ledge").flatMap((h) => h.cells.map(worldAt)) ?? [];
  const taken = [], open = (spot, room) => spot && apart(spot, center) > rim + 7 && !nearGate(spot.x, spot.z, (plan.gate?.radius ?? 0) + 3)
    && taken.every((other) => apart(other, spot) > room) && trees.every((tree) => apart(tree, spot) > 3) && ledges.every((p) => apart(p, spot) > 5);
  const raise = (spot, kind, height) => {
    taken.push(spot);
    const along = (d) => ({ x: spot.x + Math.cos(spot.yaw) * d, z: spot.z - Math.sin(spot.yaw) * d, yaw: spot.yaw });
    if (kind === "bay") bays.push({ ...spot, width: 5.4, height, piers: roomBehind(zone, { ...spot, width: 5.4 }), opening: height > 3, seed: rng.int(0, 1e6) });
    else if (kind === "rib") ribs.push({ ...spot, reach: Math.min(0.62, height * 0.085) });
    else {
      const whole = height > 4.2;
      for (const side of [-1, 1]) columns.push({ ...along(side * 1.8), whole, height: whole ? COLUMN_HEIGHT * 0.72 : Math.max(0.8, height * (0.5 + rng.next() * 0.6)) });
      if (whole) lintels.push({ ...spot, length: 3.6, y: COLUMN_HEIGHT * 0.72, snapped: rng.chance(0.4) });
    }
  };
  // Something to steer by at the entrance, the treasure and the shop: the hall's own stonework.
  const own = { nave: "bay", throne: "columns", dome: "rib" }[hall];
  for (const cell of [zone.entrance, zone.treasure, zone.shop, ...(zone.events ?? []).map((e) => e.cell)]) {
    const point = worldAt(cell), close = edges.filter((edge) => apart(edge, point) < 11).sort((a, b) => apart(a, point) - apart(b, point));
    let left = cell === zone.entrance ? 2 : 1;
    for (const edge of close) {
      const spot = left && seat(edge, 5.4, 1.45);
      if (left && open(spot, 6.4)) { raise(spot, own, 5.4 + rng.next()); left--; }
    }
  }
  const mix = { nave: ["bay", "bay", "columns"], throne: ["columns", "columns", "bay"], dome: ["rib", "bay", "columns"] }[hall];
  for (const edge of rng.shuffle([...edges])) {
    const spot = seat(edge, 5.4, 1.45);
    if (open(spot, zone.theme === "vault" ? 15 : 10)) raise(spot, zone.theme ? own : rng.pick(mix), 1 + 5.6 * THREE.MathUtils.smoothstep(noise(spot.x * 0.12 + 30, spot.z * 0.12), 0.25, 0.72));
  }
  if (!zone.theme || zone.theme === "gate") for (const edge of rng.shuffle([...edges])) {
    const out = 1.4 + rng.next() * 2.2, x = edge.x + edge.dx * out, z = edge.z + edge.dz * out;
    if (!clearOfFloor(zone, x, z, 0.55) || nearGate(x, z, 4) || apart({ x, z }, center) < rim + 3) continue;
    if (ledges.some((p) => Math.hypot(p.x - x, p.z - z) < 4)) continue;
    if (taken.some((other) => apart(other, { x, z }) < 3.6) || trees.some((other) => apart(other, { x, z }) < 10.5)) continue;
    trees.push({ x, z, yaw: rng.next() * TAU, scale: 0.7 + rng.next() * 0.65, variant: rng.int(0, 2) });
  }
  plan.route = edges.map(({ x, z }) => ({ x, z })).filter((point) => apart(point, center) > rim + 3);
}

/** Takes down whatever would stand between the camera and the ground a guardian is fought on. The far side stays tall. */
function clearView(zone, plan) {
  const { hides, limit } = createSight(zone);
  const along = ({ x, z, yaw }, at) => [x + Math.cos(yaw) * at, z - Math.sin(yaw) * at];
  const across = (spot, half) => Math.min(...[-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1].flatMap((side) => {
    const [x, z] = along(spot, side * half);
    return [-2.4, -1.5, -0.6, 0, 0.6].map((out) => limit(x + Math.sin(spot.yaw) * out, z + Math.cos(spot.yaw) * out));
  }));
  for (const bay of plan.bays) {
    const most = across(bay, bay.width / 2 + 0.4);
    // Its broken top reaches up to a quarter above its height.
    if (bay.height * 1.24 + 0.5 > most) Object.assign(bay, { height: Math.max(0.6, (most - 0.5) / 1.24), opening: false });
  }
  if (plan.gate) plan.gate.limits = Array.from({ length: Math.ceil(plan.gate.radius * 4) + 1 }, (_, i) => {
    const [x, z] = along(plan.gate, i / 2 - plan.gate.radius);
    return across({ x, z, yaw: plan.gate.yaw }, 0.8) - 0.5;
  });
  for (const column of plan.columns) {
    const most = across(column, 0.6);
    if (column.height > most) Object.assign(column, { height: Math.max(0.8, most - 0.5), whole: false });
  }
  const covers = (beam) => [-0.5, -0.25, 0, 0.25, 0.5].some((part) => {
    const [x, z] = along(beam, part * beam.length);
    return hides(x, beam.y + 0.6, z) || plan.columns.some((column) => !column.whole && Math.hypot(column.x - x, column.z - z) < 0.8);
  });
  plan.lintels = plan.lintels.filter((beam) => !covers(beam));
  for (const rib of plan.ribs) {
    rib.pier = across(rib, 0.8) - 0.4;
    for (let angle = 0.04; angle < rib.reach; angle += 0.04) {
      const lean = DOME - Math.cos(angle) * DOME, y = 1.25 + Math.sin(angle) * DOME;
      const covers = [-0.7, 0, 0.7].some((side) => [-0.8, 0, 0.8].some((deep) => {
        const out = lean + deep * Math.cos(angle), [x, z] = along({ x: rib.x + Math.sin(rib.yaw) * out, z: rib.z + Math.cos(rib.yaw) * out, yaw: rib.yaw }, side);
        return hides(x, y + 0.7, z) || hides(x, y, z);
      }));
      if (y > LOW + 0.8 && covers) rib.reach = angle - 0.04;
    }
    rib.reach = Math.max(0.05, rib.reach);
  }
  // A ring beam goes with either of the ribs that carried it.
  plan.rings = plan.rings.filter((beam) => !covers(beam) && [-0.5, 0.5].every((part) => {
    const [x, z] = along(beam, part * beam.length);
    return plan.ribs.some((rib) => {
      const lean = DOME - Math.cos(rib.reach) * DOME;
      return 1.25 + Math.sin(rib.reach) * DOME > beam.y && Math.hypot(rib.x - x, rib.z - z) < lean + 0.3;
    });
  }));
  plan.trees = plan.trees.filter((tree) => limit(tree.x, tree.z) > 4);
}

/** What lies below: rock stacks and drowned towers, all lower than the floor, so they never hide it. */
function planDrop(zone, { stacks, towers, statues, viaduct, throne, shards, center, rim }, seed) {
  const rng = createRng(`${seed}:drop`), wide = (zone.width + 8) * TILE_SIZE, deep = (zone.height + 8) * TILE_SIZE, solid = [...towers, ...statues, ...shards, ...(throne ? [throne] : [])];
  const crossed = (spot) => {
    if (!viaduct) return false;
    const dx = spot.x - viaduct.x, dz = spot.z - viaduct.z, along = dx * Math.cos(viaduct.yaw) - dz * Math.sin(viaduct.yaw);
    return Math.abs(along) < viaduct.spans.length * 3.5 + 4 && Math.abs(dx * Math.sin(viaduct.yaw) + dz * Math.cos(viaduct.yaw)) < 6;
  };
  let sunken = 0;
  for (let i = 0; i < 700 && (stacks.length < 130 || sunken < 9); i++) {
    const spot = { x: rng.next() * wide - 5 * TILE_SIZE, z: rng.next() * deep - 5 * TILE_SIZE }, tower = sunken < 9 && i % 4 === 0;
    if (!clearOfFloor(zone, spot.x, spot.z, tower ? 6.5 : 4.6) || crossed(spot) || solid.some((other) => apart(other, spot) < (tower ? 11 : 5.2))) continue;
    if (tower && apart(spot, center) > rim + 8) {
      towers.push({ ...spot, yaw: rng.next() * TAU, half: 1.7 + rng.next() * 1.3, foot: -13.6, height: -1.6 - rng.next() * 4, broken: 2 + rng.next() * 3, radius: 5, seed: rng.int(0, 1e6) });
      sunken++;
    } else {
      const crown = -2.4 - rng.next() * 4.5, turn = rng.next() * TAU;
      for (let part = 0; part < 2 + (i % 2); part++) {
        const scale = (3.4 + rng.next() * 1.8) * (1 - part * 0.12), angle = turn + part * 2.3, gap = part ? 1.5 : 0;
        stacks.push({ x: spot.x + Math.sin(angle) * gap, z: spot.z + Math.cos(angle) * gap, y: crown - part * 1.3 - scale, yaw: angle, tilt: (rng.next() - 0.5) * 0.22, roll: Math.PI / 2, scale, variant: 0 });
      }
    }
    solid.push(spot);
  }
}

/** Faces the zone's own walls with coursed stone, one mesh for each 16 m of map. */
export function wallGeometries(zone, terrain, seed) {
  const areas = new Map();
  for (const { points, length } of terrain.loops) {
    if (points[0].island || length < 5) continue;
    for (let row = 0, y = -0.06; row < 7; row++) {
      const { rng } = createMasonry(`${seed}:course:${row}`), height = 0.42;
      let next = (row % 2) * 0.45;
      for (const point of points) {
        if (point.s < next) continue;
        const width = 0.46 + rng.next() * 0.56, x = point.x - point.nx * 0.2, z = point.z - point.nz * 0.2;
        next = point.s + width * 0.94;
        // The last stones on a wall lie loose, and gaps have opened between them.
        const left = point.top[1] + 0.25 - y;
        if (left < 0.22 || (left < 0.7 && rng.chance(0.4)) || !clearOfFloor(zone, x, z, 0.24)) continue;
        const key = `${Math.floor(x / 16)}:${Math.floor(z / 16)}`, loose = left < 0.7 ? 1 : 0.25;
        if (!areas.has(key)) areas.set(key, createMasonry(`${seed}:wall:${key}`));
        areas.get(key).block(local(placed(x, y + height / 2, z, Math.atan2(point.nx, point.nz)), 0, 0, (rng.next() - 0.5) * 0.1, (rng.next() - 0.5) * 0.1 * loose, (rng.next() - 0.5) * 0.18 * loose, (rng.next() - 0.5) * 0.08 * loose),
          [width, height - 0.015, 0.5 + rng.next() * 0.1], { wear: loose === 1 ? 0.08 : 0.055, tone: row === 0 ? 0.82 : 1 });
      }
      y += height;
    }
  }
  return [...areas.values()].map((masonry) => masonry.geometry());
}

/** Scanned rock faces along the drop, turned away from the floor they fall from. */
export function planCliffs({ grid: { x0, z0, nx, nz }, solid: { distance, dx, dz } }, seed) {
  const rng = createRng(`${seed}:cliffs`), cliffs = [], step = TILE_SIZE / 4;
  for (let j = 0; j < nz; j += 2) for (let i = 0; i < nx; i += 2) {
    const k = j * nx + i;
    if (distance[k] < 3.1 || distance[k] > 4.1) continue;
    const x = x0 + i * step, z = z0 + j * step, scale = 2.7 + rng.next() * 1.8;
    if (cliffs.some((other) => Math.hypot(other.x - x, other.z - z) < 3.6)) continue;
    cliffs.push({ x, z, y: -2.6 - rng.next() * 1.3, yaw: Math.atan2(-dx[k], -dz[k]) + (rng.next() - 0.5) * 0.5, tilt: (rng.next() - 0.5) * 0.16, scale, variant: 0 });
    // A second, larger face stands lower and further out, so the drop steps down into the mist.
    if (rng.chance(0.6)) cliffs.push({ x: x - dx[k] * 2.2, z: z - dz[k] * 2.2, y: -6.8 - rng.next() * 1.6, yaw: Math.atan2(-dx[k], -dz[k]) + (rng.next() - 0.5) * 0.7, tilt: 0, scale: scale * 1.35, variant: 0 });
  }
  return cliffs;
}

/** Where sunlight falls through gaps in the masonry, given as the spot each shaft meets the ground. */
export function planShafts({ center, rim, gate, path, route }, seed) {
  const rng = createRng(`${seed}:shafts`), shafts = [];
  for (let i = 0; i < 9; i++) {
    const angle = rng.next() * TAU, r = rim * (0.2 + rng.next() * 0.75);
    shafts.push({ x: center.x + Math.sin(angle) * r, z: center.z + Math.cos(angle) * r, width: 0.7 + rng.next() * 1.5, strength: 0.16 + rng.next() * 0.2 });
  }
  const line = gate ? path.filter((point) => Math.hypot(point.x - gate.x, point.z - gate.z) < 9) : [];
  for (let i = 0; i < Math.min(4, line.length); i++) {
    const { x, z } = rng.pick(line);
    shafts.push({ x: x + rng.next() * 3 - 1.5, z: z + rng.next() * 3 - 1.5, width: 0.7 + rng.next() * 1.2, strength: 0.16 + rng.next() * 0.2 });
  }
  for (let i = 0; i < 260 && shafts.length < 26; i++) {
    const { x, z } = rng.pick(route);
    if (shafts.some((other) => Math.hypot(other.x - x, other.z - z) < 7)) continue;
    shafts.push({ x: x + rng.next() * 2 - 1, z: z + rng.next() * 2 - 1, width: 0.7 + rng.next() * 1.2, strength: 0.14 + rng.next() * 0.18 });
  }
  return shafts;
}

/** Builds the planned masonry as separate meshes' geometry, so what is off screen can be skipped. */
export function ruinGeometries(plan, seed) {
  const near = [], far = [], noise = createNoise(`${seed}:breaks`);
  for (const bay of plan.bays) {
    const masonry = createMasonry(`${seed}:bay:${bay.seed}`), offset = bay.seed % 40;
    const top = (x) => bay.height * (0.62 + 0.62 * noise(x * 0.55 + offset, offset)) + 0.5 * noise(x * 2.3, offset + 9);
    const spring = Math.min(3.5, 2.2 + bay.height * 0.16);
    buildBay(masonry, placed(bay.x, 0, bay.z, bay.yaw), { width: bay.width, top, piers: bay.piers, opening: bay.opening ? { half: 1.25, spring, sill: 1.05 } : null });
    near.push(masonry.geometry());
  }
  if (plan.gate) {
    const { x, z, yaw, half, radius, limits } = plan.gate, masonry = createMasonry(`${seed}:gate`), spring = half > 3 ? 2.6 : 3.4, tip = Math.min(4.2, spring + half * 1.75);
    // A wide arch has lost its crown and leans on what is left of its shoulders.
    const top = (at) => {
      const crown = half > 3 ? 1 - THREE.MathUtils.smoothstep(Math.abs(at + half * 0.14), half * 0.12, half * 0.55) : 0;
      return Math.min(tip + 1.2 + 1.5 * noise(at * 0.7 + 3, 1) - Math.max(0, at) * 0.4 - crown * tip, limits[Math.round((at + radius) * 2)] * (0.8 + 0.3 * noise(at * 1.1, 7)));
    };
    buildBay(masonry, placed(x, 0, z, yaw), { width: radius * 2, depth: 1.7, piers: [half <= 3, half <= 3], top, opening: { half, spring, sill: -9 } });
    near.push(masonry.geometry());
  }
  // Smaller pieces share a mesh with their neighbours.
  const areas = new Map(), area = ({ x, z }) => {
    const key = `${Math.floor(x / 16)}:${Math.floor(z / 16)}`;
    if (!areas.has(key)) areas.set(key, createMasonry(`${seed}:pieces:${key}`));
    return areas.get(key);
  };
  for (const { x, z, yaw, height, whole, radius } of plan.columns) buildColumn(area({ x, z }), placed(x, 0, z, yaw), { height, whole, radius });
  for (const { x, y, z, yaw, length, snapped } of plan.lintels) buildLintel(area({ x, z }), placed(x, y, z, yaw), { length, snapped });
  for (const { x, z, yaw, reach, pier } of plan.ribs) buildRib(area({ x, z }), placed(x, 0, z, yaw), { reach, radius: DOME, pier });
  for (const { x, y, z, yaw, length } of plan.rings) buildRing(area({ x, z }), placed(x, y, z, yaw), { length });
  if (plan.throne) buildThrone(area(plan.throne), placed(plan.throne.x, 0.7, plan.throne.z, plan.throne.yaw));
  near.push(...[...areas.values()].map((masonry) => masonry.geometry()));
  for (const tower of plan.towers) {
    const masonry = createMasonry(`${seed}:tower:${tower.seed}`);
    buildTower(masonry, placed(tower.x, 0, tower.z, tower.yaw), { half: tower.half, foot: tower.foot ?? -24, height: tower.height, broken: tower.broken });
    far.push(masonry.geometry());
  }
  if (plan.viaduct) {
    const masonry = createMasonry(`${seed}:viaduct`), { x, z, yaw, deck, spans } = plan.viaduct;
    buildViaduct(masonry, placed(x, 0, z, yaw), { spans, deck, foot: -24 });
    far.push(masonry.geometry());
  }
  return { near, far };
}

/** Bare, wind-bent trees. Branches split and thin until they are twigs. */
export function treeGeometries() {
  return [11, 23, 37].map((seed) => {
    const rng = createRng(`tree:${seed}`), position = [], normal = [], uv = [], index = [];
    const up = new THREE.Vector3(), side = new THREE.Vector3(), other = new THREE.Vector3();
    const grow = (start, heading, length, radius, level) => {
      const sides = level === 0 ? 9 : level === 1 ? 6 : level === 2 ? 4 : 3, rings = level === 0 ? 8 : level < 3 ? 5 : 3, at = start.clone(), dir = heading.clone();
      const first = position.length / 3, forks = [];
      for (let ring = 0; ring <= rings; ring++) {
        const t = ring / rings, flare = level === 0 ? 1 + 1.3 * Math.max(0, 0.2 - t) / 0.2 : 1, r = Math.max(0.016, radius * (1 - t * 0.62) * flare); // Thinner twigs break into dots on screen.
        up.copy(dir).normalize();
        side.set(up.y, -up.x, 0.13).cross(up).normalize();
        other.crossVectors(up, side);
        for (let i = 0; i <= sides; i++) {
          const angle = i / sides * TAU, knot = 1 + (level < 2 ? 0.2 * Math.sin(angle * 3 + t * 7 + seed) : 0), c = Math.cos(angle), s = Math.sin(angle);
          normal.push(side.x * c + other.x * s, side.y * c + other.y * s, side.z * c + other.z * s);
          position.push(at.x + (side.x * c + other.x * s) * r * knot, at.y + (side.y * c + other.y * s) * r * knot, at.z + (side.z * c + other.z * s) * r * knot);
          uv.push(i / sides * Math.max(1, Math.round(radius * 5)), t * length * 0.4);
        }
        if (ring > (level === 0 ? 3 : 1)) forks.push({ at: at.clone(), dir: dir.clone(), r });
        at.addScaledVector(up, length / rings);
        // Growth twists upwards, but the prevailing wind drags every branch one way.
        dir.add(new THREE.Vector3((rng.next() - 0.5) * 0.55 + 0.06, (rng.next() - 0.42) * 0.4, (rng.next() - 0.5) * 0.55)).normalize();
      }
      for (let ring = 0; ring < rings; ring++) for (let i = 0; i < sides; i++) {
        const a = first + ring * (sides + 1) + i, b = a + sides + 1;
        index.push(a, a + 1, b, a + 1, b + 1, b);
      }
      if (level >= 4) return;
      const wanted = level === 0 ? 5 : level === 1 ? 4 : 3;
      for (let i = 0; i < wanted; i++) {
        const fork = forks[Math.min(forks.length - 1, Math.floor((i + rng.next()) / wanted * forks.length))], turn = rng.next() * TAU;
        const spread = 0.75 + rng.next() * 0.5, next = fork.dir.clone().multiplyScalar(1 - spread * 0.35).add(new THREE.Vector3(Math.cos(turn) * spread, 0.18 + rng.next() * 0.25, Math.sin(turn) * spread)).normalize();
        grow(fork.at, next, length * (0.5 + rng.next() * 0.22), fork.r * (level === 0 ? 0.66 : 0.72), level + 1);
      }
    };
    grow(new THREE.Vector3(0, -0.6, 0), new THREE.Vector3(0.1, 1, 0.04), 4.2, 0.3, 0);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
    geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    geometry.setIndex(index);
    return geometry;
  });
}

/** A tuft of withered grass: thin bent blades, each two quads and a tip. */
export function grassGeometries() {
  return [5, 6, 7].map((seed) => {
    const rng = createRng(`grass:${seed}`), position = [], normal = [], tone = [], index = [];
    for (let blade = 0; blade < 11; blade++) {
      const turn = rng.next() * TAU, reach = Math.sqrt(rng.next()) * 0.26, x = Math.sin(turn) * reach, z = Math.cos(turn) * reach;
      const height = 0.2 + rng.next() * 0.3, bend = 0.08 + rng.next() * 0.2, facing = rng.next() * TAU, lean = turn + (rng.next() - 0.5) * 1.6, shade = 0.7 + rng.next() * 0.6;
      const first = position.length / 3;
      for (const [t, wide] of [[0, 0.013], [0.5, 0.01], [1, 0]]) for (const s of wide ? [-1, 1] : [0]) {
        position.push(x + Math.sin(lean) * bend * t * t + Math.cos(facing) * wide * s, height * t * (1 - 0.18 * t), z + Math.cos(lean) * bend * t * t - Math.sin(facing) * wide * s);
        normal.push(Math.sin(lean) * 0.35, 0.9, Math.cos(lean) * 0.35);
        tone.push(shade * (0.35 + 0.65 * t), t);
      }
      index.push(first, first + 1, first + 2, first + 1, first + 3, first + 2, first + 2, first + 3, first + 4);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
    geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
    geometry.setAttribute("tone", new THREE.Float32BufferAttribute(tone, 2));
    geometry.setIndex(index);
    return geometry;
  });
}

/** Grass keeps to the edges, the joints of old paving and the verges of the path; open fighting ground stays bare. */
export function planGrass(zone, seed, { density = 1 } = {}) {
  const rng = createRng(`${seed}:grass`), noise = createNoise(`${seed}:meadow`), tufts = [];
  if (zone.theme === "vault") return tufts;
  if (zone.theme === "court") density *= 0.18;
  for (let y = 0; y < zone.height; y++) for (let x = 0; x < zone.width; x++) {
    if (blocked(zone, x, y)) continue;
    for (let i = 0; i < Math.round(22 * density); i++) {
      const px = (x + rng.next() - 0.5) * TILE_SIZE, pz = (y + rng.next() - 0.5) * TILE_SIZE, field = floorField(zone, px, pz);
      const edge = 1 - THREE.MathUtils.smoothstep(field, 0.45, 0.95), patch = THREE.MathUtils.smoothstep(noise(px * 0.23, pz * 0.23), 0.5, 0.78);
      if (field < 0.38 || rng.next() > edge * 0.75 + patch * 0.4 + 0.012) continue;
      tufts.push({ x: px, z: pz, y: 0, yaw: rng.next() * TAU, scale: 0.7 + rng.next() * 0.9, variant: rng.int(0, 2) });
    }
  }
  return tufts;
}

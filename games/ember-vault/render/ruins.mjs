import * as THREE from "../vendor/three/three.module.js";
import { createRng } from "../../../template/src/procgen/index.js";
import { TILE_SIZE, blocked, floorField, worldAt } from "../zone.mjs";
import { clearOfFloor } from "./scenery.mjs";
import { createNoise } from "./terrain.mjs";

const TAU = Math.PI * 2;
const COURSE = 0.56;
const STONE_REPEAT = 1.7;

/** A box with worn edges: three vertices at each corner, one for each face meeting there. */
const BLOCK = (() => {
  const corners = [], index = [];
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) for (let axis = 0; axis < 3; axis++) corners.push({ sign: [x, y, z], axis });
  const at = (sign, axis) => corners.findIndex((c) => c.axis === axis && c.sign.every((s, i) => s === sign[i]));
  const point = (i) => corners[i].sign.map((s, k) => s * (k === corners[i].axis ? 1 : 0.8));
  const push = (a, b, c) => {
    const [p, q, r] = [a, b, c].map(point), u = q.map((v, i) => v - p[i]), v = r.map((w, i) => w - p[i]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    index.push(...(n[0] * p[0] + n[1] * p[1] + n[2] * p[2] > 0 ? [a, b, c] : [a, c, b]));
  };
  const quad = (a, b, c, d) => { push(a, b, c); push(a, c, d); };
  const signs = [-1, 1];
  for (let axis = 0; axis < 3; axis++) {
    const [u, v] = [(axis + 1) % 3, (axis + 2) % 3];
    const corner = (s, a, b) => { const sign = [0, 0, 0]; sign[axis] = s; sign[u] = a; sign[v] = b; return sign; };
    for (const s of signs) quad(at(corner(s, -1, -1), axis), at(corner(s, 1, -1), axis), at(corner(s, 1, 1), axis), at(corner(s, -1, 1), axis));
    // The bevel shared by faces u and v runs along this axis.
    for (const a of signs) for (const b of signs) quad(at(corner(-1, a, b), u), at(corner(1, a, b), u), at(corner(1, a, b), v), at(corner(-1, a, b), v));
  }
  for (const x of signs) for (const y of signs) for (const z of signs) push(at([x, y, z], 0), at([x, y, z], 1), at([x, y, z], 2));
  return { corners, index };
})();

/** Collects loose blocks into one mesh. */
export function createMasonry(seed) {
  const rng = createRng(seed), position = [], normal = [], uv = [], color = [], seat = [], index = [];
  const p = new THREE.Vector3(), n = new THREE.Vector3();
  return {
    rng,
    get blocks() { return position.length / 72; },
    /** `size` is the full width, height and depth; `matrix` places the block. */
    block(matrix, [width, height, depth], { tone = 1, wear = 0.045 } = {}) {
      const half = [width / 2, height / 2, depth / 2], bevel = Math.min(wear * (0.7 + rng.next() * 0.9), Math.min(...half) * 0.6);
      const first = position.length / 3, shade = tone * (0.78 + rng.next() * 0.36), warm = (rng.next() - 0.5) * 0.07, u0 = rng.next(), v0 = rng.next();
      const chip = Array.from({ length: 8 }, () => [0, 1, 2].map(() => (rng.next() - 0.5) * bevel * 1.7));
      BLOCK.corners.forEach(({ sign, axis }, i) => {
        const local = sign.map((s, k) => s * (half[k] - (k === axis ? 0 : bevel)) + chip[Math.floor(i / 3)][k]);
        p.fromArray(local).applyMatrix4(matrix);
        n.set(0, 0, 0).setComponent(axis, sign[axis]).transformDirection(matrix);
        position.push(p.x, p.y, p.z);
        seat.push(matrix.elements[12], matrix.elements[13], matrix.elements[14]);
        normal.push(n.x, n.y, n.z);
        const [a, b] = axis === 0 ? [local[2], local[1]] : axis === 1 ? [local[0], local[2]] : [local[0], local[1]];
        uv.push(a / STONE_REPEAT + u0, b / STONE_REPEAT + v0);
        color.push(shade * (1 + warm), shade, shade * (1 - warm));
      });
      for (const i of BLOCK.index) index.push(first + i);
    },
    geometry() {
      const geometry = new THREE.BufferGeometry();
      for (const [name, array, size] of [["position", position, 3], ["normal", normal, 3], ["uv", uv, 2], ["color", color, 3], ["seat", seat, 3]]) {
        geometry.setAttribute(name, new THREE.Float32BufferAttribute(array, size));
      }
      geometry.setIndex(index);
      geometry.computeBoundingSphere();
      return geometry;
    },
  };
}

const placed = (x, y, z, yaw = 0) => new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z);
const wobble = new THREE.Matrix4(), turnBy = new THREE.Euler();
const local = (base, x, y, z, rx = 0, ry = 0, rz = 0) => base.clone().multiply(wobble.makeRotationFromEuler(turnBy.set(rx, ry, rz)).setPosition(x, y, z));

/** Half the width of a pointed opening at a height, or 0 above its tip. */
export function lancet(half, spring, y) {
  if (y <= spring) return half;
  const radius = half * 2, rise = y - spring;
  return rise >= radius ? 0 : Math.max(0, Math.sqrt(radius * radius - rise * rise) - half);
}

/**
 * One bay of a ruined wall: coursed stone around a pointed opening, a buttress outside and a shaft inside.
 * Local x runs along the wall and +z faces the room. `top(x)` is where the wall has broken off.
 */
export function buildBay(masonry, base, { width, depth = 0.95, foot = -6, top, opening = null, buttress = true }) {
  const { rng } = masonry, half = width / 2, thick = 0.46;
  for (let y = foot, row = 0; ; row++) {
    const deep = y < -0.3, height = deep ? 0.86 : COURSE * (0.92 + rng.next() * 0.16), middle = y + height / 2;
    let any = false;
    const clear = opening && middle > opening.sill ? lancet(opening.half, opening.spring, middle) : 0;
    const gap = clear > 0 ? clear + (middle > opening.spring - 0.1 ? thick * 0.8 : 0) : 0;
    for (const [from, to] of gap ? [[-half, -gap], [gap, half]] : [[-half, half]]) {
      let x = from - (row % 2 ? 0 : (deep ? 0.6 : 0.36)) * (gap && from === gap ? 0 : 1);
      while (x < to - 0.05) {
        const length = (deep ? 1.15 : 0.74) * (0.8 + rng.next() * 0.62), a = Math.max(from, x), b = to - (x + length) < 0.22 ? to : Math.min(to, x + length);
        x = b === to ? to : x + length;
        if (b - a < 0.08) continue;
        const cx = (a + b) / 2, limit = top(cx);
        if (middle > limit) continue;
        any = true;
        const loose = middle > limit - 0.7 ? 1 : 0.16, band = Math.abs(middle - 0.85) < 0.3 || (opening && Math.abs(middle - opening.spring) < 0.29);
        const out = band ? 0.16 : (rng.next() - 0.5) * 0.05;
        masonry.block(local(base, cx + (rng.next() - 0.5) * 0.05 * loose, middle, (rng.next() - 0.5) * 0.16 * loose, 0, (rng.next() - 0.5) * 0.14 * loose, (rng.next() - 0.5) * 0.07 * loose),
          [b - a - 0.012, height - 0.012, depth + out], { tone: band ? 1.1 : deep ? 0.8 : 1, wear: loose === 1 ? 0.075 : 0.045 });
      }
    }
    y += height;
    if ((!any && y > 0.5) || y > 40) break;
  }
  if (opening) {
    const radius = opening.half * 2 + thick / 2, tip = Math.acos(opening.half / (opening.half * 2)), steps = Math.max(4, Math.round(tip * radius / 0.44));
    for (const side of [-1, 1]) for (let i = 0; i < steps; i++) {
      const angle = (i + 0.5) / steps * tip, x = side * (Math.cos(angle) * radius - opening.half), y = opening.spring + Math.sin(angle) * radius;
      if (y > top(x) - 0.1) continue;
      masonry.block(local(base, x, y, 0, 0, 0, side * angle), [thick, tip * radius / steps - 0.014, depth + 0.14], { tone: 1.12 });
    }
  }
  if (!buttress) return;
  for (const side of [-1, 1]) {
    const x = side * (half - 0.5), limit = top(x) - 0.4;
    let course = 0;
    for (let y = foot; y < limit;) {
      const deep = y < -0.3, height = deep ? 0.86 : 0.62, out = Math.max(0.55, 1.6 - Math.floor(Math.max(0, y) / 1.8) * 0.38);
      // Long and short stones alternate, as a mason would bond them.
      const parts = (course++ % 2 ? [0.62, 0.38] : [0.36, 0.64]), reach = out + (rng.next() - 0.5) * 0.05;
      let from = -depth / 2 + 0.06;
      for (const part of deep ? [1] : parts) {
        const long = reach * part;
        masonry.block(local(base, x + (rng.next() - 0.5) * 0.05, y + height / 2, from - long / 2, 0, (rng.next() - 0.5) * 0.04, 0), [0.92 + (rng.next() - 0.5) * 0.08, height - 0.01, long - 0.01], { tone: 0.92, wear: 0.022 });
        from -= long;
      }
      y += height;
    }
    for (let y = 0; y < Math.min(limit, 5.4); y += 0.74) {
      const wide = y === 0 || y > 4.4 ? 0.62 : 0.42;
      masonry.block(local(base, x, y + 0.37, depth / 2 + wide / 2 - 0.06), [wide, 0.726, wide], { tone: 1.06, wear: wide * 0.24 });
    }
  }
}

/** A square tower with tall slits and a shattered crown, drawn with fewer, larger stones because mist always stands before it. */
export function buildTower(masonry, base, { half = 2.6, foot, height, broken = 3 }) {
  const { rng } = masonry, lean = rng.next() * TAU;
  for (let y = foot, row = 0; y < height; y += 1.15, row++) {
    for (let side = 0; side < 4; side++) {
      const angle = side * Math.PI / 2, face = base.clone().multiply(new THREE.Matrix4().makeRotationY(angle));
      for (let i = 0; i < 4; i++) {
        const span = half * 2 / 4, x = -half + (i + 0.5) * span + (row % 2 ? 0.16 : -0.16);
        const world = angle + Math.atan2(x, half), limit = height - broken * (0.5 + 0.5 * Math.cos(world - lean)) - rng.next() * 1.3;
        if (y > limit || (Math.abs(x) < span * 0.7 && row % 9 > 4 && i === 1)) continue;
        masonry.block(local(face, x, y + 0.575, half - 0.45, 0, (rng.next() - 0.5) * 0.02), [span - 0.03, 1.13, 0.95], { tone: 0.92, wear: 0.07 });
      }
      if (y < height - broken * 1.2) masonry.block(local(face, half, y + 0.575, half), [1.25 - (y - foot) / (height - foot) * 0.4, 1.14, 1.25], { tone: 0.95, wear: 0.08 });
    }
  }
}

/** A viaduct on tall piers. `spans` says which arches still stand. */
export function buildViaduct(masonry, base, { span = 7, spans, deck, foot }) {
  const { rng } = masonry, count = spans.length, spring = deck - span * 0.62;
  const pier = (x, top) => {
    for (let y = foot; y < top; y += 1.3) {
      const wide = 2.1 + (spring - Math.min(y, spring)) * 0.035;
      for (const side of [-1, 1]) masonry.block(local(base, x + side * wide / 4, y + 0.65, 0, 0, (rng.next() - 0.5) * 0.03), [wide / 2 - 0.02, 1.28, 2.6], { tone: 0.92, wear: 0.08 });
    }
  };
  for (let i = 0; i <= count; i++) {
    const x = (i - count / 2) * span, left = spans[i - 1], right = spans[i];
    pier(x, left || right ? spring + 0.4 : spring - 1.5 - rng.next() * 5);
    if (!right) continue;
    const half = (span - 2) / 2, middle = x + span / 2, steps = 9;
    for (let k = 0; k < steps; k++) {
      const angle = (k + 0.5) / steps * Math.PI, r = half + 0.35;
      masonry.block(local(base, middle + Math.cos(angle) * r, spring + Math.sin(angle) * r, 0, 0, 0, angle), [0.75, Math.PI * r / steps - 0.03, 2.4], { tone: 1.02, wear: 0.07 });
    }
    for (let k = 0; k < 6; k++) {
      const at = middle + (k - 2.5) * span / 6;
      for (let y = spring + 0.7; y < deck; y += 0.95) {
        if (Math.hypot(at - middle, y - spring) < half + 0.75) continue;
        masonry.block(local(base, at, y + 0.4, 0, 0, (rng.next() - 0.5) * 0.02), [span / 6 - 0.02, 0.93, 2.3], { tone: 0.94, wear: 0.07 });
      }
      masonry.block(local(base, at, deck + 0.25, 0, 0, 0, (rng.next() - 0.5) * 0.02), [span / 6 - 0.02, 0.5, 3], { tone: 1.05, wear: 0.07 });
      for (const side of [-1, 1]) if (rng.chance(0.62)) masonry.block(local(base, at, deck + 0.85, side * 1.3), [span / 6 - 0.1, 0.75, 0.4], { tone: 1 });
    }
  }
}

/** The way from the entrance to the guardian, as cells from the arena outwards. */
export function pathToArena(zone) {
  const key = (x, y) => y * zone.width + x, goal = zone.arena.center, from = new Map([[key(goal.x, goal.y), null]]), queue = [goal];
  for (let i = 0; i < queue.length; i++) {
    const cell = queue[i];
    if (cell.x === zone.entrance.x && cell.y === zone.entrance.y) {
      const path = [];
      for (let at = cell; at; at = from.get(key(at.x, at.y))) path.push(at);
      return path.reverse();
    }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cell.x + dx, y = cell.y + dy;
      if (blocked(zone, x, y) || from.has(key(x, y))) continue;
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
  for (let i = 0; i < count; i++) {
    const angle = i / count * TAU + 0.12, yaw = Math.atan2(-Math.sin(angle), -Math.cos(angle)), width = TAU * (rim + 2.4) / count + 0.1;
    let spot = null;
    for (let r = rim + 1.2; r < rim + 4.6 && !spot; r += 0.2) {
      const x = center.x + Math.sin(angle) * r, z = center.z + Math.cos(angle) * r;
      if (wallClear(zone, x, z, yaw, width)) spot = { x, z };
    }
    if (!spot || nearGate(spot.x, spot.z, (gate?.radius ?? 0) + 1.2)) continue;
    // Whole stretches stand tall and others are down to the footings, so the ring reads as one collapsed hall.
    const standing = noise(Math.sin(angle) * 1.5 + 5, Math.cos(angle) * 1.5 + 5), height = 1.2 + 8.6 * THREE.MathUtils.smoothstep(standing, 0.24, 0.66);
    bays.push({ ...spot, yaw, width, height, opening: height > 3 && rng.chance(0.86), seed: rng.int(0, 1e6) });
  }
  const free = (x, z, room) => [...statues, ...towers].every((other) => Math.hypot(other.x - x, other.z - z) > room + (other.radius ?? 1));
  // Two colossi watch the arena from the drop outside, one has fallen.
  for (let i = 0; i < 48 && statues.length < 3; i++) {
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
  for (let i = 0; i < 260 && trees.length < 15; i++) {
    const near = rng.chance(0.6) && line.length ? rng.pick(line) : { x: center.x + Math.sin(i) * rim, z: center.z + Math.cos(i) * rim };
    const angle = rng.next() * TAU, r = 1.6 + rng.next() * 3.6, x = near.x + Math.sin(angle) * r, z = near.z + Math.cos(angle) * r;
    if (!clearOfFloor(zone, x, z, 0.55) || nearGate(x, z, 4) || trees.some((other) => Math.hypot(other.x - x, other.z - z) < 5.5)) continue;
    if (bays.some((bay) => Math.hypot(bay.x - x, bay.z - z) < 2.8)) continue;
    trees.push({ x, z, yaw: rng.next() * TAU, scale: 0.75 + rng.next() * 0.65, variant: rng.int(0, 2) });
  }
  return { bays, gate, statues, towers, viaduct, trees, center, rim, path: line };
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
export function planShafts({ center, rim, gate, path }, seed) {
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
  return shafts;
}

/** Builds the planned masonry as separate meshes' geometry, so what is off screen can be skipped. */
export function ruinGeometries(plan, seed) {
  const near = [], far = [], noise = createNoise(`${seed}:breaks`);
  for (const bay of plan.bays) {
    const masonry = createMasonry(`${seed}:bay:${bay.seed}`), offset = bay.seed % 40;
    const top = (x) => bay.height * (0.62 + 0.62 * noise(x * 0.55 + offset, offset)) + 0.5 * noise(x * 2.3, offset + 9);
    const spring = Math.min(3.5, 2.2 + bay.height * 0.16);
    buildBay(masonry, placed(bay.x, 0, bay.z, bay.yaw), { width: bay.width, top, opening: bay.opening ? { half: 1.25, spring, sill: 1.05 } : null });
    near.push(masonry.geometry());
  }
  if (plan.gate) {
    const { x, z, yaw, half, radius } = plan.gate, masonry = createMasonry(`${seed}:gate`), spring = half > 3 ? 2.6 : 3.4, tip = Math.min(4.2, spring + half * 1.75);
    // A wide arch has lost its crown and leans on what is left of its shoulders.
    const top = (at) => {
      const crown = half > 3 ? 1 - THREE.MathUtils.smoothstep(Math.abs(at + half * 0.14), half * 0.12, half * 0.55) : 0;
      return tip + 1.2 + 1.5 * noise(at * 0.7 + 3, 1) - Math.max(0, at) * 0.4 - crown * tip;
    };
    buildBay(masonry, placed(x, 0, z, yaw), { width: radius * 2, depth: 1.7, buttress: half <= 3, top, opening: { half, spring, sill: -9 } });
    near.push(masonry.geometry());
  }
  for (const tower of plan.towers) {
    const masonry = createMasonry(`${seed}:tower:${tower.seed}`);
    buildTower(masonry, placed(tower.x, 0, tower.z, tower.yaw), { half: tower.half, foot: -24, height: tower.height, broken: tower.broken });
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
        const t = ring / rings, flare = level === 0 ? 1 + 1.3 * Math.max(0, 0.2 - t) / 0.2 : 1, r = radius * (1 - t * 0.62) * flare;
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

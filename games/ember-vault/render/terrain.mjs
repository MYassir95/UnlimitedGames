import { createRng } from "../../../template/src/procgen/index.js";
import { TILE_SIZE, floorField, worldAt } from "../zone.mjs";
import { createSight } from "./sight.mjs";

export const WALL_HEIGHT = 2.3;
const SUBDIVISIONS = 4;
const STEP = TILE_SIZE / SUBDIVISIONS;
const MARGIN = 5;
const ROCK_REACH = 8;
/** How far the ground falls away beyond the walls. Mist hides everything below. */
export const DROP = 13;
const ISLAND_AREA = 15;
const CHUNK = 16;

const smooth = (t) => t * t * (3 - 2 * t);

export function createNoise(seed) {
  const table = new Float32Array(4096);
  const rng = createRng(seed);
  for (let i = 0; i < table.length; i++) table[i] = rng.next();
  const at = (x, y) => table[((x & 63) + (y & 63) * 64)];
  return (x, y) => {
    const ix = Math.floor(x), iy = Math.floor(y), u = smooth(x - ix), v = smooth(y - iy);
    const top = at(ix, iy) + (at(ix + 1, iy) - at(ix, iy)) * u;
    const bottom = at(ix, iy + 1) + (at(ix + 1, iy + 1) - at(ix, iy + 1)) * u;
    return top + (bottom - top) * v;
  };
}

// The visual floor always reaches slightly past the walkable edge, so walls never stand where an actor can.
function edgeLevel(noise, x, z) {
  return 0.36 - 0.1 * noise(x * 0.45, z * 0.45);
}

function createGrid(zone, noise, niches) {
  const x0 = -MARGIN * TILE_SIZE, z0 = -MARGIN * TILE_SIZE;
  const nx = (zone.width - 1 + 2 * MARGIN) * SUBDIVISIONS + 1, nz = (zone.height - 1 + 2 * MARGIN) * SUBDIVISIONS + 1;
  const field = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = x0 + i * STEP, z = z0 + j * STEP;
    field[j * nx + i] = floorField(zone, x, z) - edgeLevel(noise, x, z);
  }
  for (const niche of niches) {
    const reach = niche.radius + STEP * 3;
    for (let j = Math.max(0, Math.floor((niche.z - reach - z0) / STEP)); j <= Math.min(nz - 1, Math.ceil((niche.z + reach - z0) / STEP)); j++) {
      for (let i = Math.max(0, Math.floor((niche.x - reach - x0) / STEP)); i <= Math.min(nx - 1, Math.ceil((niche.x + reach - x0) / STEP)); i++) {
        const value = (niche.radius - Math.hypot(x0 + i * STEP - niche.x, z0 + j * STEP - niche.z)) * 0.6;
        field[j * nx + i] = Math.max(field[j * nx + i], value);
      }
    }
  }
  // Exact zeros would create degenerate contour vertices.
  for (let k = 0; k < field.length; k++) if (Math.abs(field[k]) < 1e-4) field[k] = 1e-4;
  return { x0, z0, nx, nz, field };
}

// Bake distance to the travelled line once. At a fork the worn stone continues
// towards the guardian, while the path to the side room is overgrown or ashy.
function measureWay(ways, { x0, z0, nx, nz }) {
  const range = 4;
  const field = new Float32Array(nx * nz).fill(range);
  for (const way of ways ?? []) for (let k = 1; k < way.length; k++) {
    const a = worldAt(way[k - 1]), b = worldAt(way[k]);
    const dx = b.x - a.x, dz = b.z - a.z, length2 = dx * dx + dz * dz;
    const left = Math.max(0, Math.ceil((Math.min(a.x, b.x) - range - x0) / STEP));
    const top = Math.max(0, Math.ceil((Math.min(a.z, b.z) - range - z0) / STEP));
    const right = Math.min(nx - 1, (Math.max(a.x, b.x) + range - x0) / STEP);
    const bottom = Math.min(nz - 1, (Math.max(a.z, b.z) + range - z0) / STEP);
    for (let j = top; j <= bottom; j++) for (let i = left; i <= right; i++) {
      const x = x0 + i * STEP - a.x, z = z0 + j * STEP - a.z;
      const t = Math.max(0, Math.min(1, (x * dx + z * dz) / length2));
      field[j * nx + i] = Math.min(field[j * nx + i], Math.hypot(x - dx * t, z - dz * t));
    }
  }
  return field;
}

// Marks solid regions small enough to be a lone pillar instead of a wall.
function findIslands({ nx, nz, x0, z0, field }) {
  const label = new Int32Array(nx * nz).fill(-1);
  const islands = [];
  for (let start = 0; start < field.length; start++) {
    if (field[start] > 0 || label[start] !== -1) continue;
    const stack = [start], nodes = [];
    label[start] = -2;
    while (stack.length) {
      const node = stack.pop();
      nodes.push(node);
      const i = node % nx, j = (node - i) / nx;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const a = i + di, b = j + dj, next = b * nx + a;
        if (a < 0 || b < 0 || a >= nx || b >= nz || field[next] > 0 || label[next] !== -1) continue;
        label[next] = -2;
        stack.push(next);
      }
    }
    if (nodes.length * STEP * STEP > ISLAND_AREA) continue;
    let x = 0, z = 0;
    for (const node of nodes) { x += x0 + (node % nx) * STEP; z += z0 + Math.floor(node / nx) * STEP; label[node] = islands.length; }
    islands.push({ x: x / nodes.length, z: z / nodes.length, area: nodes.length * STEP * STEP });
  }
  return { label, islands };
}

// Per-node distance and smoothed direction to the nearest visible floor.
function measureSolid({ nx, nz, field }) {
  const ox = new Float32Array(nx * nz), oz = new Float32Array(nx * nz), distance = new Float32Array(nx * nz).fill(1e6);
  for (let k = 0; k < field.length; k++) if (field[k] > 0) distance[k] = 0;
  const relax = (k, i, j, di, dj) => {
    const a = i + di, b = j + dj;
    if (a < 0 || b < 0 || a >= nx || b >= nz) return;
    const n = b * nx + a;
    if (distance[n] >= 1e6) return;
    // Compare squared distances during propagation. Only the final vector
    // at a node needs a square root.
    const vx = ox[n] + di, vz = oz[n] + dj, d = vx * vx + vz * vz;
    if (d < distance[k]) { distance[k] = d; ox[k] = vx; oz[k] = vz; }
  };
  const sweep = (u, v) => {
    for (let j = v > 0 ? 0 : nz - 1; j >= 0 && j < nz; j += v) {
      for (let i = u > 0 ? 0 : nx - 1; i >= 0 && i < nx; i += u) {
        const k = j * nx + i;
        if (!distance[k]) continue;
        relax(k, i, j, -u, 0);
        relax(k, i, j, 0, -v);
        relax(k, i, j, -u, -v);
        relax(k, i, j, u, -v);
      }
    }
  };
  sweep(1, 1); sweep(-1, -1); sweep(-1, 1); sweep(1, -1);
  let dx = new Float32Array(nx * nz), dz = new Float32Array(nx * nz);
  for (let k = 0; k < field.length; k++) if (distance[k] > 0) {
    distance[k] = Math.sqrt(distance[k]);
    dx[k] = ox[k] / distance[k]; dz[k] = oz[k] / distance[k];
  }
  const blur = (source) => {
    const half = new Float32Array(source.length), result = new Float32Array(source.length), r = 2;
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      let sum = 0;
      for (let d = -r; d <= r; d++) sum += source[j * nx + Math.max(0, Math.min(nx - 1, i + d))];
      half[j * nx + i] = sum;
    }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      let sum = 0;
      for (let d = -r; d <= r; d++) sum += half[Math.max(0, Math.min(nz - 1, j + d)) * nx + i];
      result[j * nx + i] = sum;
    }
    return result;
  };
  for (let pass = 0; pass < 2; pass++) { dx = blur(dx); dz = blur(dz); }
  for (let k = 0; k < field.length; k++) {
    const length = Math.hypot(dx[k], dz[k]) || 1;
    dx[k] /= length; dz[k] /= length;
    distance[k] *= STEP;
  }
  return { distance, dx, dz };
}

function traceLoops(segments) {
  const next = new Map();
  for (const segment of segments) next.set(segment[0].key, segment);
  const loops = [];
  while (next.size) {
    const [first] = next.values();
    const loop = [];
    let segment = first;
    while (segment) {
      next.delete(segment[0].key);
      loop.push(segment[0]);
      segment = next.get(segment[1].key);
    }
    if (loop.length > 2) loops.push(loop);
  }
  return loops;
}

function dressLoop(points) {
  const count = points.length;
  let length = 0;
  for (let i = 0; i < count; i++) {
    const before = points[(i + count - 2) % count], after = points[(i + 2) % count];
    const tx = after.x - before.x, tz = after.z - before.z, size = Math.hypot(tx, tz) || 1;
    // Floor lies on the left of the direction of travel, so this normal points into the room.
    points[i].nx = tz / size; points[i].nz = -tx / size;
    points[i].s = length;
    const next = points[(i + 1) % count];
    length += Math.hypot(next.x - points[i].x, next.z - points[i].z);
  }
  return { points, length };
}

/**
 * Turns collision data into renderable surfaces. Floor, wall and rock vertices share one contour,
 * and every wall vertex stores a tall and a cut-away height so the shader can lower walls that
 * stand between the camera and the room.
 */
export function buildTerrain(zone, { seed = "terrain", niches = [] } = {}) {
  const noise = createNoise(seed);
  const vault = zone.theme === "vault", court = zone.theme === "court";
  const ledges = zone.hazards?.filter((h) => h.kind === "ledge").flatMap((h) => h.cells.map(worldAt)) ?? [];
  const grid = createGrid(zone, noise, niches);
  const { nx, nz, x0, z0, field } = grid;
  const way = measureWay(zone.metadata.ways, grid);
  const { label, islands } = findIslands(grid);
  const solid = measureSolid(grid);
  const chunks = new Map(), sight = createSight(zone);
  const chunkAt = (x, z) => {
    const key = `${Math.floor(x / CHUNK)},${Math.floor(z / CHUNK)}`;
    if (!chunks.has(key)) chunks.set(key, { floor: { position: [], way: [] },
      rock: { position: [], normal: [], top: [], toward: [], depth: [] },
      wall: { position: [], normal: [], along: [], rise: [], top: [], toward: [] } });
    return chunks.get(key);
  };
  // The bridges have a narrow coping and a sheer drop. Leave gaps in the ravine wall at loose ledges.
  const lip = (x, z) => ledges.length && ledges.some((p) => (x - p.x) ** 2 + (z - p.z) ** 2 < 11);
  const fall = (x, z, distance) => {
    const sheer = vault || lip(x, z);
    const crest = sheer ? 0.32 : 1.5 + 1.3 * noise(x * 0.31 + 50, z * 0.31);
    const t = Math.max(0, Math.min(1, (distance - crest) / (sheer ? 2.4 : 4.6))), steep = smooth(t);
    // Ledges break the slope, so it reads as rock and not as a ramp.
    return DROP * (steep * 0.72 + Math.round(steep * 6 + noise(x * 0.7, z * 0.7 + 30) - 0.5) / 6 * 0.28 * Math.min(1, t * 4));
  };
  // Slope samples used to search every alcove for every point on a cliff.
  // Limit each search to the few niches intersecting this metre-wide strip.
  const strips = new Map();
  for (const n of niches) {
    const r = n.radius + 1.3;
    for (let j = Math.floor(n.z - r); j <= n.z + r; j++) {
      if (!strips.has(j)) strips.set(j, []);
      strips.get(j).push({ x: n.x, z: n.z, radius2: r * r });
    }
  }
  const heights = (x, z, distance, island) => {
    if (island) return [0.06 + 0.2 * noise(x * 1.3, z * 1.3), 0.06 + 0.2 * noise(x * 1.3, z * 1.3)];
    const broken = Math.round(noise(x * 0.35 + 9, z * 0.35) * 5) / 5;
    const rise = Math.min(distance * 0.5, 1.4) * noise(x * 0.5, z * 0.5 + 20);
    // Open to the sky, long stretches of wall have come down to a parapet. Those holding a niche still stand.
    const held = strips.get(Math.floor(z))?.some((n) => (n.x - x) ** 2 + (n.z - z) ** 2 < n.radius2);
    const down = distance ? fall(x, z, distance) : 0;
    if (!held && (vault || lip(x, z))) return [0.09 - down, 0.12 + broken * 0.18 - down];
    const standing = held || court ? 1 : smooth(Math.max(0, Math.min(1, (noise(x * 0.17 + 40, z * 0.17) - 0.34) / 0.3)));
    const low = 0.16 + 0.14 * noise(x * 0.8, z * 0.8) + rise * 0.25, tall = 0.5 + (WALL_HEIGHT - 0.85) * standing + broken * (0.35 + 0.35 * standing) + rise * (0.4 + 0.6 * standing);
    // The course on top adds a quarter of a metre.
    return [low - down, Math.max(low, Math.min(tall, ...[-0.6, 0, 0.6].map((aside) => sight.limit(x + aside, z) - 0.35))) - down];
  };
  const nodes = new Array(nx * nz);
  const node = (i, j) => {
    const k = j * nx + i;
    if (!nodes[k]) {
      const x = x0 + i * STEP, z = z0 + j * STEP;
      nodes[k] = { key: k, x, z, value: field[k], island: label[k] >= 0, distance: solid.distance[k], dx: solid.dx[k], dz: solid.dz[k] };
      if (field[k] < 0) nodes[k].top = heights(x, z, nodes[k].distance, nodes[k].island);
    }
    return nodes[k];
  };
  const crossings = new Map();
  const cross = (a, b) => {
    const key = a.key < b.key ? `${a.key}:${b.key}` : `${b.key}:${a.key}`;
    if (!crossings.has(key)) {
      const t = a.value / (a.value - b.value), rock = a.value < 0 ? a : b;
      const x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t;
      const road = way[a.key] + t * (way[b.key] - way[a.key]);
      crossings.set(key, { key, x, z, road, value: 0, island: rock.island, distance: 0, dx: rock.dx, dz: rock.dz, top: heights(x, z, 0, rock.island) });
    }
    return crossings.get(key);
  };
  const segments = [];
  // Up to six triangles share the same vertex. Only sample its slope once.
  const normalAt = (p) => {
    const e = 0.3, gx = heights(p.x + e, p.z, p.distance, p.island)[1] - heights(p.x - e, p.z, p.distance, p.island)[1];
    const gz = heights(p.x, p.z + e, p.distance, p.island)[1] - heights(p.x, p.z - e, p.distance, p.island)[1];
    const slope = p.distance ? fall(p.x, p.z, p.distance + e) - fall(p.x, p.z, p.distance - e) : 0;
    const sx = gx * 0.5 + p.dx * slope, sz = gz * 0.5 + p.dz * slope, size = Math.hypot(sx, e * 2, sz);
    return [-sx / size, e * 2 / size, -sz / size];
  };
  const emit = (polygon, isFloor) => {
    for (let i = 1; i + 1 < polygon.length; i++) {
      const triangle = [polygon[0], polygon[i], polygon[i + 1]];
      const chunk = chunkAt((triangle[0].x + triangle[1].x + triangle[2].x) / 3, (triangle[0].z + triangle[1].z + triangle[2].z) / 3);
      for (const p of triangle) {
        if (isFloor) {
          chunk.floor.position.push(p.x, 0, p.z);
          chunk.floor.way.push(p.road ?? way[p.key]);
          continue;
        }
        chunk.rock.position.push(p.x, 0, p.z);
        p.normal ??= normalAt(p);
        chunk.rock.normal.push(...p.normal);
        chunk.rock.top.push(p.top[0], p.top[1]);
        chunk.rock.toward.push(p.dx, p.dz);
        chunk.rock.depth.push(p.distance);
      }
    }
  };
  for (let j = 0; j + 1 < nz; j++) for (let i = 0; i + 1 < nx; i++) {
    const k = j * nx + i, dist = solid.distance;
    if (dist[k] > ROCK_REACH && dist[k + 1] > ROCK_REACH && dist[k + nx] > ROCK_REACH && dist[k + nx + 1] > ROCK_REACH) continue;
    const a = node(i, j), b = node(i + 1, j), c = node(i + 1, j + 1), d = node(i, j + 1);
    // Only cells touching a contour need the polygon clipper.
    if (a.value > 0 && b.value > 0 && c.value > 0 && d.value > 0) { emit([a, d, c, b], true); continue; }
    if (a.value < 0 && b.value < 0 && c.value < 0 && d.value < 0) { emit([a, d, c, b], false); continue; }
    // Wound counter-clockwise seen from above.
    for (const triangle of [[a, c, b], [a, d, c]]) {
      const floor = [], rock = [], cut = [];
      for (let k = 0; k < 3; k++) {
        const p = triangle[k], q = triangle[(k + 1) % 3];
        (p.value > 0 ? floor : rock).push(p);
        if ((p.value > 0) !== (q.value > 0)) {
          const point = cross(p, q);
          floor.push(point); rock.push(point);
          cut.push({ point, leaving: p.value > 0 });
        }
      }
      if (floor.length > 2) emit(floor, true);
      if (rock.length > 2) emit(rock, false);
      if (cut.length === 2) {
        const from = cut.find((entry) => entry.leaving), to = cut.find((entry) => !entry.leaving);
        if (from.point !== to.point) segments.push([from.point, to.point]);
      }
    }
  }
  const loops = traceLoops(segments).map(dressLoop);
  for (const loop of loops) addWall(loop, chunkAt);
  return { chunks, loops, islands, grid, solid };
}

const COURSE = 3.4;

function addWall({ points, length }, chunkAt) {
  const repeats = Math.max(1, Math.round(length / COURSE));
  const scale = repeats / Math.max(length, 1e-6);
  const island = points[0].island;
  const push = (wall, x, z, normal, along, rise, top, toward) => {
    wall.position.push(x, 0, z);
    wall.normal.push(normal[0], normal[1], normal[2]);
    wall.along.push(along);
    wall.rise.push(rise);
    wall.top.push(top[0], top[1]);
    wall.toward.push(toward[0], toward[1]);
  };
  const quad = (wall, p, q, rises, lift = 0) => {
    const [low, high] = rises;
    for (const [v, r] of [[p, low], [q, low], [q, high], [p, low], [q, high], [p, high]]) {
      push(wall, v.x, v.z, v.normal, v.along, r, [v.top[0] + lift, v.top[1] + lift], v.toward);
    }
  };
  for (let i = 0; i < points.length; i++) {
    const p = points[i], q = points[(i + 1) % points.length];
    const a = { x: p.x, z: p.z, normal: [p.nx, 0, p.nz], along: p.s * scale, top: p.top, toward: [p.dx, p.dz] };
    const b = { x: q.x, z: q.z, normal: [q.nx, 0, q.nz], along: (i + 1 === points.length ? length : q.s) * scale, top: q.top, toward: [q.dx, q.dz] };
    const wall = chunkAt((p.x + q.x) / 2, (p.z + q.z) / 2).wall;
    // The room is on the left when walking p to q, so q to p faces it.
    quad(wall, b, a, [0, 0.5]);
    quad(wall, b, a, [0.5, 1]);
  }
  if (island || length < 9) return;
  const count = Math.floor(length / 5.2);
  for (let k = 0; k < count; k++) {
    const target = (k + 0.5) * length / count;
    const p = points.find((point) => point.s >= target);
    if (!p || p.blocked) continue;
    const tx = -p.nz, tz = p.nx, half = 0.38, out = 0.17, back = -0.3, lift = 0.16;
    const corner = (side, depth, normal, along) => ({ x: p.x + tx * side * half + p.nx * depth, z: p.z + tz * side * half + p.nz * depth,
      normal, along, top: p.top, toward: [p.dx, p.dz] });
    const u = p.s * scale, w = half * scale;
    const wall = chunkAt(p.x, p.z).wall;
    const face = [p.nx, 0, p.nz], right = [tx, 0, tz], left = [-tx, 0, -tz];
    const quadOut = (from, to) => quad(wall, from, to, [0, 1], lift);
    quadOut(corner(1, out, face, u + w), corner(-1, out, face, u - w));
    quadOut(corner(1, back, right, u + w + 0.15), corner(1, out, right, u + w));
    quadOut(corner(-1, out, left, u - w), corner(-1, back, left, u - w - 0.15));
    const up = [0, 1, 0], cap = [corner(1, out, up, u + w), corner(1, back, up, u + w), corner(-1, back, up, u - w), corner(-1, out, up, u - w)];
    for (const index of [0, 2, 1, 0, 3, 2]) {
      const v = cap[index];
      push(wall, v.x, v.z, up, v.along, 1, [v.top[0] + lift, v.top[1] + lift], v.toward);
    }
  }
}

function mesh(positions, normals) {
  return Object.freeze({ positions: Float32Array.from(positions), normals: Float32Array.from(normals),
    indices: null, vertexCount: positions.length / 3 });
}

export function sampleSmoothGrid(x, z, isOpen) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const smooth = (t) => t * t * (3 - 2 * t);
  const u = smooth(x - ix), v = smooth(z - iz);
  const a = Number(isOpen(ix, iz)), b = Number(isOpen(ix + 1, iz));
  const c = Number(isOpen(ix, iz + 1)), d = Number(isOpen(ix + 1, iz + 1));
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}

export function createContourMeshes({ width, height, cellSize = 1, isOpen, wallHeight = 1,
  subdivisions = 4, heightAt = () => wallHeight } = {}) {
  if (!Number.isInteger(width) || width < 1 || !Number.isInteger(height) || height < 1
      || !(cellSize > 0) || !(wallHeight > 0) || typeof isOpen !== "function"
      || !Number.isInteger(subdivisions) || subdivisions < 1 || typeof heightAt !== "function") {
    throw new TypeError("Contour meshes require positive dimensions, cell size, wall height and an isOpen callback");
  }
  const floor = [], floorNormals = [], walls = [], wallNormals = [], edges = [];
  const open = (x, z) => x >= 0 && z >= 0 && x < width && z < height && isOpen(x, z);
  const point = (x, z) => ({ x: x * cellSize / subdivisions, z: z * cellSize / subdivisions,
    value: sampleSmoothGrid(x / subdivisions, z / subdivisions, open) });
  const add = (output, normals, p, normal) => { output.push(p.x, p.y, p.z); normals.push(...normal); };
  const interpolate = (a, b) => {
    const t = (0.5 - a.value) / (b.value - a.value);
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, value: 0.5 };
  };
  function triangle(vertices) {
    const clipped = [], intersections = [];
    for (let i = 0; i < 3; i++) {
      const a = vertices[i], b = vertices[(i + 1) % 3];
      if (a.value >= 0.5) clipped.push(a);
      if ((a.value >= 0.5) !== (b.value >= 0.5)) {
        const edge = interpolate(a, b);
        clipped.push(edge);
        intersections.push(edge);
      }
    }
    for (let i = 1; i < clipped.length - 1; i++) {
      for (const p of [clipped[0], clipped[i], clipped[i + 1]]) add(floor, floorNormals, { ...p, y: 0 }, [0, 1, 0]);
    }
    if (intersections.length !== 2) return;
    const [a, b] = intersections;
    const outside = vertices.find((p) => p.value < 0.5);
    const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2;
    let nx = b.z - a.z, nz = a.x - b.x;
    if (nx * (outside.x - mx) + nz * (outside.z - mz) < 0) { nx = -nx; nz = -nz; }
    const length = Math.hypot(nx, nz);
    if (length < 1e-8) return;
    nx /= length; nz /= length;
    edges.push({ a, b, nx, nz });
  }
  for (let z = -subdivisions; z < height * subdivisions; z++) for (let x = -subdivisions; x < width * subdivisions; x++) {
    const a = point(x, z), b = point(x + 1, z), c = point(x, z + 1), d = point(x + 1, z + 1);
    triangle([a, b, c]);
    triangle([d, c, b]);
  }
  const sums = new Map();
  const key = (p) => `${p.x.toFixed(5)},${p.z.toFixed(5)}`;
  for (const { a, b, nx, nz } of edges) for (const p of [a, b]) {
    const sum = sums.get(key(p)) ?? { x: 0, z: 0 };
    sum.x += nx; sum.z += nz;
    sums.set(key(p), sum);
  }
  const outward = (p, fallback) => {
    const sum = sums.get(key(p));
    const length = Math.hypot(sum.x, sum.z);
    return length > 1e-8 ? { x: sum.x / length, z: sum.z / length } : fallback;
  };
  for (const edge of edges) {
    const { a, b, nx, nz } = edge;
    const na = outward(a, { x: nx, z: nz }), nb = outward(b, { x: nx, z: nz });
    const vertex = (p, n, y, offset) => ({ x: p.x + n.x * offset, y, z: p.z + n.z * offset });
    const heightA = heightAt(a.x, a.z), heightB = heightAt(b.x, b.z);
    if (!(heightA > 0 && heightB > 0) || !Number.isFinite(heightA + heightB)) throw new TypeError("Contour heightAt must return positive finite values");
    const bands = [[0, 0], [0.55, cellSize * 0.1], [1, cellSize * 0.34]];
    for (let i = 0; i < bands.length - 1; i++) {
      const [y0, o0] = bands[i], [y1, o1] = bands[i + 1];
      for (const [p, n, y, offset] of [[a, na, y0, o0], [b, nb, y0, o0], [a, na, y1, o1],
        [b, nb, y0, o0], [b, nb, y1, o1], [a, na, y1, o1]]) {
        add(walls, wallNormals, vertex(p, n, y * (p === a ? heightA : heightB), offset), [-n.x * 0.9, 0.435, -n.z * 0.9]);
      }
    }
  }
  return { floor: mesh(floor, floorNormals), walls: mesh(walls, wallNormals) };
}

export function mergeScaledMeshes(meshSource, instances) {
  if (!meshSource || !(meshSource.positions instanceof Float32Array) || !(meshSource.normals instanceof Float32Array)
      || !Array.isArray(instances)) throw new TypeError("A mesh and instance array are required");
  const positions = [], normals = [];
  const indices = meshSource.indices ?? Array.from({ length: meshSource.vertexCount }, (_, i) => i);
  for (const { x, y, z, sx, sy, sz } of instances) {
    if (![x, y, z, sx, sy, sz].every(Number.isFinite) || !(sx > 0 && sy > 0 && sz > 0)) {
      throw new TypeError("Mesh instances require finite positions and positive scales");
    }
    for (const index of indices) {
      const i = index * 3;
      positions.push(x + meshSource.positions[i] * sx, y + meshSource.positions[i + 1] * sy, z + meshSource.positions[i + 2] * sz);
      const nx = meshSource.normals[i] / sx, ny = meshSource.normals[i + 1] / sy, nz = meshSource.normals[i + 2] / sz;
      const length = Math.hypot(nx, ny, nz);
      normals.push(nx / length, ny / length, nz / length);
    }
  }
  return mesh(positions, normals);
}

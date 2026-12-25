function geometry(positions, normals, indices = null) {
  const vertices = Float32Array.from(positions);
  const vertexNormals = Float32Array.from(normals);
  if (vertices.length === 0 || vertices.length % 3 !== 0 || vertexNormals.length !== vertices.length) {
    throw new TypeError("Mesh positions and normals must contain matching xyz vertices");
  }
  if (indices && (vertices.length / 3 > 65535 || indices.length % 3 !== 0
      || [...indices].some((index) => !Number.isInteger(index) || index < 0 || index >= vertices.length / 3))) {
    throw new TypeError("Mesh indices must reference valid triangles");
  }
  return Object.freeze({
    positions: vertices,
    normals: vertexNormals,
    indices: indices ? Uint16Array.from(indices) : null,
    vertexCount: vertices.length / 3,
  });
}

export function createBoxMesh() {
  const faces = [
    { normal: [0, 0, 1], corners: [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]] },
    { normal: [0, 0, -1], corners: [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]] },
    { normal: [1, 0, 0], corners: [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]] },
    { normal: [-1, 0, 0], corners: [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]] },
    { normal: [0, 1, 0], corners: [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]] },
    { normal: [0, -1, 0], corners: [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]] },
  ];
  const positions = [];
  const normals = [];
  for (const { normal, corners } of faces) {
    for (const index of [0, 1, 2, 0, 2, 3]) {
      positions.push(...corners[index]);
      normals.push(...normal);
    }
  }
  return geometry(positions, normals);
}

export function createPlaneMesh({ width = 2, depth = 2 } = {}) {
  if (!(width > 0) || !(depth > 0)) throw new RangeError("Plane dimensions must be positive");
  return geometry(
    [-width / 2, 0, -depth / 2, width / 2, 0, -depth / 2, width / 2, 0, depth / 2, -width / 2, 0, depth / 2],
    [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0],
    [0, 2, 1, 0, 3, 2],
  );
}

export function createSphereMesh({ radius = 1, segments = 20, rings = 12 } = {}) {
  if (!(radius > 0) || !Number.isInteger(segments) || segments < 3 || !Number.isInteger(rings) || rings < 2) {
    throw new RangeError("Sphere radius must be positive, with at least 3 segments and 2 rings");
  }
  const positions = [];
  const normals = [];
  const indices = [];
  for (let ring = 0; ring <= rings; ring += 1) {
    const phi = ring / rings * Math.PI;
    for (let segment = 0; segment <= segments; segment += 1) {
      const theta = segment / segments * Math.PI * 2;
      const normal = [
        Math.sin(phi) * Math.cos(theta),
        Math.cos(phi),
        Math.sin(phi) * Math.sin(theta),
      ];
      positions.push(...normal.map((component) => component * radius));
      normals.push(...normal);
    }
  }
  for (let ring = 0; ring < rings; ring += 1) {
    for (let segment = 0; segment < segments; segment += 1) {
      const current = ring * (segments + 1) + segment;
      const next = current + segments + 1;
      indices.push(current, current + 1, next, current + 1, next + 1, next);
    }
  }
  return geometry(positions, normals, indices);
}

export function createOrganicRockMesh({ segments = 16, rings = 10, seed = 0 } = {}) {
  if (!Number.isFinite(seed)) throw new TypeError("Rock seed must be finite");
  const base = createSphereMesh({ segments, rings });
  const positions = [], normals = [];
  function surface(theta, phi) {
    const sin = Math.sin(phi);
    const radius = 1 + 0.13 * Math.sin(3 * theta + seed) * Math.sin(2 * phi)
      + 0.1 * Math.sin(5 * theta - seed) * sin * sin + 0.06 * Math.sin(6 * phi + seed);
    return [radius * sin * Math.cos(theta), radius * Math.cos(phi), radius * sin * Math.sin(theta)];
  }
  for (let ring = 0; ring <= rings; ring++) for (let segment = 0; segment <= segments; segment++) {
    const phi = ring / rings * Math.PI, theta = segment / segments * Math.PI * 2;
    const point = surface(theta, phi);
    const a = surface(theta + 0.001, phi), b = surface(theta - 0.001, phi);
    const c = surface(theta, phi + 0.001), d = surface(theta, phi - 0.001);
    const u = a.map((v, i) => v - b[i]), v = c.map((value, i) => value - d[i]);
    let normal = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    let length = Math.hypot(...normal);
    if (length < 1e-8) { normal = point; length = Math.hypot(...normal); }
    positions.push(...point);
    normals.push(...normal.map((value) => value / length));
  }
  return geometry(positions, normals, base.indices);
}

export function createCylinderMesh({ radius = 1, height = 2, segments = 16 } = {}) {
  if (!(radius > 0) || !(height > 0) || !Number.isInteger(segments) || segments < 3) {
    throw new RangeError("Cylinder radius and height must be positive, with at least 3 segments");
  }
  const positions = [];
  const normals = [];
  const indices = [];
  for (let segment = 0; segment <= segments; segment += 1) {
    const angle = segment / segments * Math.PI * 2;
    const x = Math.cos(angle);
    const z = Math.sin(angle);
    positions.push(x * radius, -height / 2, z * radius, x * radius, height / 2, z * radius);
    normals.push(x, 0, z, x, 0, z);
  }
  for (let segment = 0; segment < segments; segment += 1) {
    const base = segment * 2;
    indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
  }
  for (const [y, normalY, reverse] of [[height / 2, 1, true], [-height / 2, -1, false]]) {
    const center = positions.length / 3;
    positions.push(0, y, 0);
    normals.push(0, normalY, 0);
    for (let segment = 0; segment <= segments; segment += 1) {
      const angle = segment / segments * Math.PI * 2;
      positions.push(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
      normals.push(0, normalY, 0);
    }
    for (let segment = 0; segment < segments; segment += 1) {
      const first = center + 1 + segment;
      const second = first + 1;
      indices.push(...(reverse ? [center, second, first] : [center, first, second]));
    }
  }
  return geometry(positions, normals, indices);
}

export function createTerrainMesh({ width = 16, depth = 16, segmentsX = 32, segmentsZ = 32, heightAt = () => 0 } = {}) {
  if (!(width > 0) || !(depth > 0) || !Number.isInteger(segmentsX) || segmentsX < 1
      || !Number.isInteger(segmentsZ) || segmentsZ < 1 || typeof heightAt !== "function") {
    throw new RangeError("Terrain dimensions, segments, and heightAt callback are invalid");
  }
  const positions = [];
  const normals = [];
  const indices = [];
  const dx = width / segmentsX;
  const dz = depth / segmentsZ;
  const height = (x, z) => {
    const value = heightAt(x, z);
    if (!Number.isFinite(value)) throw new TypeError("Terrain heightAt must return a finite number");
    return value;
  };
  for (let row = 0; row <= segmentsZ; row += 1) {
    const z = -depth / 2 + row * dz;
    for (let column = 0; column <= segmentsX; column += 1) {
      const x = -width / 2 + column * dx;
      const y = height(x, z);
      const left = height(x - dx, z);
      const right = height(x + dx, z);
      const back = height(x, z - dz);
      const front = height(x, z + dz);
      const normal = [
        -(right - left) / (2 * dx),
        1,
        -(front - back) / (2 * dz),
      ];
      const length = Math.hypot(...normal);
      positions.push(x, y, z);
      normals.push(...normal.map((component) => component / length));
    }
  }
  for (let row = 0; row < segmentsZ; row += 1) {
    for (let column = 0; column < segmentsX; column += 1) {
      const current = row * (segmentsX + 1) + column;
      const next = current + segmentsX + 1;
      indices.push(current, next, current + 1, current + 1, next, next + 1);
    }
  }
  return geometry(positions, normals, indices);
}

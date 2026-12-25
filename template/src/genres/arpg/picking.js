function inverse(matrix) {
  const rows = Array.from({ length: 4 }, (_, row) => [
    ...Array.from({ length: 4 }, (_, column) => matrix[column * 4 + row]),
    ...Array.from({ length: 4 }, (_, column) => Number(row === column)),
  ]);
  for (let column = 0; column < 4; column += 1) {
    let pivot = column;
    for (let row = column + 1; row < 4; row += 1) {
      if (Math.abs(rows[row][column]) > Math.abs(rows[pivot][column])) pivot = row;
    }
    if (Math.abs(rows[pivot][column]) < 1e-12) throw new RangeError("Camera matrix is singular");
    [rows[column], rows[pivot]] = [rows[pivot], rows[column]];
    const divisor = rows[column][column];
    rows[column] = rows[column].map((value) => value / divisor);
    for (let row = 0; row < 4; row += 1) {
      if (row === column) continue;
      const factor = rows[row][column];
      rows[row] = rows[row].map((value, index) => value - factor * rows[column][index]);
    }
  }
  return rows.map((row) => row.slice(4));
}

function unproject(matrix, x, y, z) {
  const point = [x, y, z, 1];
  const result = matrix.map((row) => row.reduce((sum, value, index) => sum + value * point[index], 0));
  if (Math.abs(result[3]) < 1e-12) throw new RangeError("Cannot unproject point at infinity");
  return { x: result[0] / result[3], y: result[1] / result[3], z: result[2] / result[3] };
}

// Coordinates are logical canvas pixels, as exposed by core input's pointer.screen.
export function createPointerRay({ x, y, width, height, camera }) {
  if (![x, y, width, height].every(Number.isFinite) || !(width > 0) || !(height > 0)
      || !camera || typeof camera.getViewProjection !== "function") {
    throw new TypeError("Picking requires finite screen coordinates, a positive viewport, and a camera");
  }
  const matrix = camera.getViewProjection(width / height);
  if (!matrix || matrix.length !== 16 || !Array.from(matrix).every(Number.isFinite)) {
    throw new TypeError("Camera must return a finite 4x4 view-projection matrix");
  }
  const inverted = inverse(matrix);
  const nx = 2 * x / width - 1;
  const ny = 1 - 2 * y / height;
  const origin = unproject(inverted, nx, ny, -1);
  const far = unproject(inverted, nx, ny, 1);
  const delta = { x: far.x - origin.x, y: far.y - origin.y, z: far.z - origin.z };
  const length = Math.hypot(delta.x, delta.y, delta.z);
  if (!(length > 0)) throw new RangeError("Camera ray has zero length");
  return {
    origin,
    direction: { x: delta.x / length, y: delta.y / length, z: delta.z / length },
    length,
  };
}

export function pickGround(ray, height = 0) {
  if (!Number.isFinite(height)) throw new TypeError("Ground height must be finite");
  if (Math.abs(ray.direction.y) < 1e-10) return null;
  const distance = (height - ray.origin.y) / ray.direction.y;
  if (distance < 0 || distance > ray.length) return null;
  return {
    x: ray.origin.x + distance * ray.direction.x,
    y: height,
    z: ray.origin.z + distance * ray.direction.z,
  };
}

// Entities supply world-space axis-aligned bounds; return the nearest visible hit.
export function pickEntity(ray, entities) {
  let closest = null;
  for (const entity of entities) {
    const { min, max } = entity.bounds ?? {};
    if (!min || !max || !["x", "y", "z"].every((axis) =>
      Number.isFinite(min[axis]) && Number.isFinite(max[axis]) && min[axis] <= max[axis])) {
      throw new TypeError("Entity bounds require finite min and max coordinates");
    }
    let near = 0;
    let far = ray.length;
    for (const axis of ["x", "y", "z"]) {
      const direction = ray.direction[axis];
      if (Math.abs(direction) < 1e-10) {
        if (ray.origin[axis] < min[axis] || ray.origin[axis] > max[axis]) far = -1;
      } else {
        const a = (min[axis] - ray.origin[axis]) / direction;
        const b = (max[axis] - ray.origin[axis]) / direction;
        near = Math.max(near, Math.min(a, b));
        far = Math.min(far, Math.max(a, b));
      }
      if (near > far) break;
    }
    if (near <= far && (!closest || near < closest.distance)) closest = { entity, distance: near };
  }
  return closest;
}

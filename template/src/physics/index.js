export function intersectsAABB(a, b) {
  return a.x < b.x + b.width
    && a.x + a.width > b.x
    && a.y < b.y + b.height
    && a.y + a.height > b.y;
}

export function intersectsAABB3D(a, b) {
  return a.x < b.x + b.width
    && a.x + a.width > b.x
    && a.y < b.y + b.height
    && a.y + a.height > b.y
    && a.z < b.z + b.depth
    && a.z + a.depth > b.z;
}

export function clampAABB3D(box, bounds) {
  const x = Math.min(Math.max(box.x, bounds.x), bounds.x + bounds.width - box.width);
  const y = Math.min(Math.max(box.y, bounds.y), bounds.y + bounds.height - box.height);
  const z = Math.min(Math.max(box.z, bounds.z), bounds.z + bounds.depth - box.depth);
  return {
    box: { ...box, x, y, z },
    hitX: x !== box.x,
    hitY: y !== box.y,
    hitZ: z !== box.z,
  };
}

export function clampAABB(box, bounds) {
  const x = Math.min(Math.max(box.x, bounds.x), bounds.x + bounds.width - box.width);
  const y = Math.min(Math.max(box.y, bounds.y), bounds.y + bounds.height - box.height);
  return {
    box: { ...box, x, y },
    hitX: x !== box.x,
    hitY: y !== box.y,
  };
}

export function intersectsCircle(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const radius = a.radius + b.radius;
  return dx * dx + dy * dy < radius * radius;
}

function assertFiniteNumber(value, name) {
  if (!Number.isFinite(value)) throw new TypeError(`${name} must be a finite number`);
}

function assertVector3(vector, name) {
  if (!vector || typeof vector !== "object") throw new TypeError(`${name} must be a 3D vector`);
  assertFiniteNumber(vector.x, `${name}.x`);
  assertFiniteNumber(vector.y, `${name}.y`);
  assertFiniteNumber(vector.z, `${name}.z`);
}

function assertAABB3D(box, name = "box") {
  if (!box || typeof box !== "object") throw new TypeError(`${name} must be a 3D AABB`);
  for (const axis of ["x", "y", "z", "width", "height", "depth"]) {
    assertFiniteNumber(box[axis], `${name}.${axis}`);
  }
  if (box.width < 0 || box.height < 0 || box.depth < 0) {
    throw new RangeError(`${name} dimensions must be non-negative`);
  }
}

function assertDelta(deltaSeconds) {
  assertFiniteNumber(deltaSeconds, "deltaSeconds");
  if (deltaSeconds < 0) throw new RangeError("deltaSeconds must be non-negative");
}

function assertId(id, name = "id") {
  if (typeof id !== "string" && typeof id !== "number") {
    throw new TypeError(`${name} must be a string or number`);
  }
}

export function intersectsSphere3D(a, b) {
  assertVector3(a, "a");
  assertVector3(b, "b");
  assertFiniteNumber(a.radius, "a.radius");
  assertFiniteNumber(b.radius, "b.radius");
  if (a.radius < 0 || b.radius < 0) throw new RangeError("Sphere radii must be non-negative");
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const dz = a.z - b.z;
  const radius = a.radius + b.radius;
  return dx * dx + dy * dy + dz * dz < radius * radius;
}

export function intersectsSphereAABB3D(sphere, box) {
  assertVector3(sphere, "sphere");
  assertFiniteNumber(sphere.radius, "sphere.radius");
  if (sphere.radius < 0) throw new RangeError("sphere.radius must be non-negative");
  assertAABB3D(box);
  const x = Math.max(box.x, Math.min(sphere.x, box.x + box.width));
  const y = Math.max(box.y, Math.min(sphere.y, box.y + box.height));
  const z = Math.max(box.z, Math.min(sphere.z, box.z + box.depth));
  const dx = sphere.x - x;
  const dy = sphere.y - y;
  const dz = sphere.z - z;
  return dx * dx + dy * dy + dz * dz < sphere.radius * sphere.radius;
}

function normalizedRay(ray) {
  if (!ray || typeof ray !== "object") throw new TypeError("ray must contain origin and direction vectors");
  assertVector3(ray.origin, "ray.origin");
  assertVector3(ray.direction, "ray.direction");
  const length = Math.hypot(ray.direction.x, ray.direction.y, ray.direction.z);
  if (length === 0) throw new RangeError("ray.direction must be non-zero");
  return {
    origin: ray.origin,
    direction: {
      x: ray.direction.x / length,
      y: ray.direction.y / length,
      z: ray.direction.z / length,
    },
  };
}

function rayResult(ray, direction, distance, normal) {
  return {
    distance,
    point: {
      x: ray.origin.x + direction.x * distance,
      y: ray.origin.y + direction.y * distance,
      z: ray.origin.z + direction.z * distance,
    },
    normal,
  };
}

export function raycastAABB3D(ray, box, { maxDistance = Infinity } = {}) {
  assertAABB3D(box);
  if (maxDistance !== Infinity) {
    assertFiniteNumber(maxDistance, "maxDistance");
    if (maxDistance < 0) throw new RangeError("maxDistance must be non-negative");
  }
  const normalized = normalizedRay(ray);
  let near = -Infinity;
  let far = Infinity;
  let nearNormal = { x: 0, y: 0, z: 0 };
  let farNormal = { x: 0, y: 0, z: 0 };

  for (const [axis, size] of [["x", "width"], ["y", "height"], ["z", "depth"]]) {
    const origin = normalized.origin[axis];
    const direction = normalized.direction[axis];
    const minimum = box[axis];
    const maximum = minimum + box[size];
    if (direction === 0) {
      if (origin < minimum || origin > maximum) return null;
      continue;
    }
    let first = (minimum - origin) / direction;
    let second = (maximum - origin) / direction;
    let firstNormal = { x: 0, y: 0, z: 0 };
    let secondNormal = { x: 0, y: 0, z: 0 };
    firstNormal[axis] = -Math.sign(direction);
    secondNormal[axis] = Math.sign(direction);
    if (first > second) {
      [first, second] = [second, first];
      [firstNormal, secondNormal] = [secondNormal, firstNormal];
    }
    if (first > near) {
      near = first;
      nearNormal = firstNormal;
    }
    if (second < far) {
      far = second;
      farNormal = secondNormal;
    }
    if (near > far) return null;
  }

  const inside = near < 0;
  const distance = inside ? far : near;
  if (distance < 0 || distance > maxDistance) return null;
  return rayResult(normalized, normalized.direction, distance, inside ? farNormal : nearNormal);
}

export function raycastSphere3D(ray, sphere, { maxDistance = Infinity } = {}) {
  assertVector3(sphere, "sphere");
  assertFiniteNumber(sphere.radius, "sphere.radius");
  if (sphere.radius < 0) throw new RangeError("sphere.radius must be non-negative");
  if (maxDistance !== Infinity) {
    assertFiniteNumber(maxDistance, "maxDistance");
    if (maxDistance < 0) throw new RangeError("maxDistance must be non-negative");
  }
  const normalized = normalizedRay(ray);
  const offset = {
    x: normalized.origin.x - sphere.x,
    y: normalized.origin.y - sphere.y,
    z: normalized.origin.z - sphere.z,
  };
  const projection = offset.x * normalized.direction.x
    + offset.y * normalized.direction.y
    + offset.z * normalized.direction.z;
  const discriminant = projection * projection
    - (offset.x * offset.x + offset.y * offset.y + offset.z * offset.z - sphere.radius * sphere.radius);
  if (discriminant < 0) return null;
  const root = Math.sqrt(discriminant);
  const near = -projection - root;
  const far = -projection + root;
  const distance = near >= 0 ? near : far;
  if (distance < 0 || distance > maxDistance) return null;
  const result = rayResult(normalized, normalized.direction, distance, { x: 0, y: 0, z: 0 });
  const normalLength = Math.hypot(
    result.point.x - sphere.x,
    result.point.y - sphere.y,
    result.point.z - sphere.z,
  );
  if (normalLength > 0) {
    result.normal = {
      x: (result.point.x - sphere.x) / normalLength,
      y: (result.point.y - sphere.y) / normalLength,
      z: (result.point.z - sphere.z) / normalLength,
    };
  }
  return result;
}

function cellRange(box, cellSize) {
  assertAABB3D(box);
  return {
    minX: Math.floor(box.x / cellSize),
    maxX: Math.floor((box.x + box.width) / cellSize),
    minY: Math.floor(box.y / cellSize),
    maxY: Math.floor((box.y + box.height) / cellSize),
    minZ: Math.floor(box.z / cellSize),
    maxZ: Math.floor((box.z + box.depth) / cellSize),
  };
}

function cellKey(x, y, z) {
  return `${x},${y},${z}`;
}

export function createSpatialGrid({ cellSize = 4 } = {}) {
  assertFiniteNumber(cellSize, "cellSize");
  if (cellSize <= 0) throw new RangeError("cellSize must be positive");
  const cells = new Map();
  const entries = new Map();

  function visitCells(box, callback) {
    const range = cellRange(box, cellSize);
    for (let x = range.minX; x <= range.maxX; x += 1) {
      for (let y = range.minY; y <= range.maxY; y += 1) {
        for (let z = range.minZ; z <= range.maxZ; z += 1) callback(cellKey(x, y, z));
      }
    }
  }

  function remove(id) {
    const entry = entries.get(id);
    if (!entry) return false;
    for (const key of entry.cells) {
      const contents = cells.get(key);
      contents.delete(id);
      if (contents.size === 0) cells.delete(key);
    }
    entries.delete(id);
    return true;
  }

  function query(bounds) {
    assertAABB3D(bounds, "bounds");
    const found = new Set();
    visitCells(bounds, (key) => {
      for (const id of cells.get(key) ?? []) found.add(id);
    });
    return [...entries.keys()].filter((id) => found.has(id));
  }

  return {
    insert(id, bounds) {
      assertId(id);
      assertAABB3D(bounds, "bounds");
      remove(id);
      const occupied = [];
      visitCells(bounds, (key) => {
        let contents = cells.get(key);
        if (!contents) {
          contents = new Set();
          cells.set(key, contents);
        }
        contents.add(id);
        occupied.push(key);
      });
      entries.set(id, { bounds: { ...bounds }, cells: occupied });
      return this;
    },
    remove,
    clear() {
      cells.clear();
      entries.clear();
    },
    rebuild(items) {
      if (!Array.isArray(items)) throw new TypeError("items must be an array");
      this.clear();
      for (const { id, bounds } of items) this.insert(id, bounds);
      return this;
    },
    query,
    pairs() {
      const ids = [...entries.keys()];
      const positions = new Map(ids.map((id, index) => [id, index]));
      const pairs = [];
      for (const a of ids) {
        for (const b of query(entries.get(a).bounds)) {
          if (positions.get(b) > positions.get(a)) pairs.push({ a, b });
        }
      }
      return pairs;
    },
    get size() {
      return entries.size;
    },
  };
}

export function resolveAABB3D(a, b, { velocity = { x: 0, y: 0, z: 0 }, restitution = 0 } = {}) {
  assertAABB3D(a, "a");
  assertAABB3D(b, "b");
  assertVector3(velocity, "velocity");
  assertFiniteNumber(restitution, "restitution");
  if (restitution < 0 || restitution > 1) throw new RangeError("restitution must be between 0 and 1");
  const unchanged = {
    box: { ...a },
    velocity: { ...velocity },
    normal: { x: 0, y: 0, z: 0 },
    depth: 0,
    collided: false,
  };
  if (!intersectsAABB3D(a, b)) return unchanged;

  const overlaps = [
    { axis: "x", depth: Math.min(a.x + a.width - b.x, b.x + b.width - a.x) },
    { axis: "y", depth: Math.min(a.y + a.height - b.y, b.y + b.height - a.y) },
    { axis: "z", depth: Math.min(a.z + a.depth - b.z, b.z + b.depth - a.z) },
  ];
  const { axis, depth } = overlaps.reduce((smallest, overlap) => (
    overlap.depth < smallest.depth ? overlap : smallest
  ));
  const size = { x: "width", y: "height", z: "depth" }[axis];
  const aCenter = a[axis] + a[size] / 2;
  const bCenter = b[axis] + b[size] / 2;
  const direction = aCenter < bCenter ? -1 : 1;
  const normal = { x: 0, y: 0, z: 0 };
  normal[axis] = direction;
  const box = { ...a, [axis]: a[axis] + depth * direction };
  const resolvedVelocity = { ...velocity };
  const inwardSpeed = velocity[axis] * direction;
  if (inwardSpeed < 0) {
    resolvedVelocity[axis] -= (1 + restitution) * inwardSpeed * direction;
  }
  return { box, velocity: resolvedVelocity, normal, depth, collided: true };
}

export function applyGravity(velocity, gravity, deltaSeconds) {
  assertVector3(velocity, "velocity");
  assertVector3(gravity, "gravity");
  assertDelta(deltaSeconds);
  return {
    x: velocity.x + gravity.x * deltaSeconds,
    y: velocity.y + gravity.y * deltaSeconds,
    z: velocity.z + gravity.z * deltaSeconds,
  };
}

export function applyFriction(velocity, friction, deltaSeconds) {
  assertVector3(velocity, "velocity");
  assertFiniteNumber(friction, "friction");
  assertDelta(deltaSeconds);
  if (friction < 0) throw new RangeError("friction must be non-negative");
  const scale = Math.max(0, 1 - friction * deltaSeconds);
  return { x: velocity.x * scale, y: velocity.y * scale, z: velocity.z * scale };
}

export function integrateVelocity(velocity, acceleration, deltaSeconds) {
  assertVector3(velocity, "velocity");
  assertVector3(acceleration, "acceleration");
  assertDelta(deltaSeconds);
  return {
    x: velocity.x + acceleration.x * deltaSeconds,
    y: velocity.y + acceleration.y * deltaSeconds,
    z: velocity.z + acceleration.z * deltaSeconds,
  };
}

export function integratePosition(position, velocity, deltaSeconds) {
  assertVector3(position, "position");
  assertVector3(velocity, "velocity");
  assertDelta(deltaSeconds);
  return {
    ...position,
    x: position.x + velocity.x * deltaSeconds,
    y: position.y + velocity.y * deltaSeconds,
    z: position.z + velocity.z * deltaSeconds,
  };
}

export function stepPhysics(bodies, deltaSeconds, {
  fixedStep = 1 / 60,
  gravity = { x: 0, y: -9.81, z: 0 },
  friction = 0,
} = {}) {
  if (!Array.isArray(bodies)) throw new TypeError("bodies must be an array");
  assertFiniteNumber(fixedStep, "fixedStep");
  if (fixedStep <= 0) throw new RangeError("fixedStep must be positive");
  assertDelta(deltaSeconds);
  const stepTolerance = Math.max(Number.EPSILON * 8, fixedStep * 1e-9);
  if (Math.abs(deltaSeconds - fixedStep) > stepTolerance) {
    throw new RangeError("deltaSeconds must match fixedStep; call physics from the core fixed-update loop");
  }
  assertVector3(gravity, "gravity");
  assertFiniteNumber(friction, "friction");
  if (friction < 0) throw new RangeError("friction must be non-negative");

  return bodies.map((body) => {
    assertAABB3D(body, "body");
    const velocity = body.velocity ?? { x: 0, y: 0, z: 0 };
    const acceleration = body.acceleration ?? { x: 0, y: 0, z: 0 };
    const accelerated = integrateVelocity(velocity, {
      x: acceleration.x + gravity.x,
      y: acceleration.y + gravity.y,
      z: acceleration.z + gravity.z,
    }, fixedStep);
    const nextVelocity = applyFriction(accelerated, body.friction ?? friction, fixedStep);
    return {
      ...integratePosition(body, nextVelocity, fixedStep),
      velocity: nextVelocity,
    };
  });
}

function triggerPairKey(entityId, triggerId) {
  return JSON.stringify([entityId, triggerId]);
}

export function createTriggerTracker() {
  let previous = new Map();
  return {
    update(entities, triggers) {
      if (!Array.isArray(entities) || !Array.isArray(triggers)) {
        throw new TypeError("entities and triggers must be arrays");
      }
      const current = new Map();
      for (const entity of entities) {
        assertId(entity.id, "entity.id");
        assertAABB3D(entity.bounds, "entity.bounds");
        for (const trigger of triggers) {
          assertId(trigger.id, "trigger.id");
          assertAABB3D(trigger.bounds, "trigger.bounds");
          if (!intersectsAABB3D(entity.bounds, trigger.bounds)) continue;
          const key = triggerPairKey(entity.id, trigger.id);
          current.set(key, { entityId: entity.id, triggerId: trigger.id });
        }
      }
      const entered = [...current]
        .filter(([key]) => !previous.has(key))
        .map(([, pair]) => pair);
      const exited = [...previous]
        .filter(([key]) => !current.has(key))
        .map(([, pair]) => pair);
      previous = current;
      return { entered, exited, overlaps: [...current.values()] };
    },
    reset() {
      previous = new Map();
    },
  };
}

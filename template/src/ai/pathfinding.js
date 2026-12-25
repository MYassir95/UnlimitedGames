import { assertFiniteNumber } from "./math.js";

const DIRECTIONS = Object.freeze([
  { x: 1, y: 0, cost: 1 },
  { x: 0, y: 1, cost: 1 },
  { x: -1, y: 0, cost: 1 },
  { x: 0, y: -1, cost: 1 },
  { x: 1, y: 1, cost: Math.SQRT2 },
  { x: -1, y: 1, cost: Math.SQRT2 },
  { x: -1, y: -1, cost: Math.SQRT2 },
  { x: 1, y: -1, cost: Math.SQRT2 },
]);

function assertTilemap(tilemap) {
  if (!tilemap || typeof tilemap !== "object") throw new TypeError("tilemap must be an object");
  for (const name of ["width", "height"]) {
    if (!Number.isInteger(tilemap[name]) || tilemap[name] <= 0) {
      throw new RangeError(`tilemap.${name} must be a positive integer`);
    }
  }
  assertFiniteNumber(tilemap.tileSize, "tilemap.tileSize");
  if (tilemap.tileSize <= 0) throw new RangeError("tilemap.tileSize must be positive");
  if (!Array.isArray(tilemap.layers)) throw new TypeError("tilemap.layers must be an array");
  for (const layer of tilemap.layers) {
    if (!layer || typeof layer.name !== "string" || !Array.isArray(layer.data)) {
      throw new TypeError("each tilemap layer must have a name and data array");
    }
    if (layer.data.length !== tilemap.width * tilemap.height) {
      throw new RangeError(`layer "${layer.name}" data length must match tilemap dimensions`);
    }
  }
}

function assertCell(cell, name) {
  if (!cell || typeof cell !== "object"
    || !Number.isInteger(cell.x) || !Number.isInteger(cell.y)) {
    throw new TypeError(`${name} must contain integer grid coordinates x and y`);
  }
}

function assertBlockedCallback(isBlocked) {
  if (typeof isBlocked !== "function") throw new TypeError("isBlocked(x, y) must be a function");
}

function blockedAt(isBlocked, x, y) {
  const result = isBlocked(x, y);
  if (typeof result !== "boolean") throw new TypeError("isBlocked(x, y) must return a boolean");
  return result;
}

function inBounds(tilemap, x, y) {
  return x >= 0 && y >= 0 && x < tilemap.width && y < tilemap.height;
}

function cellKey(x, y) {
  return `${x},${y}`;
}

function parseCellKey(key) {
  const comma = key.indexOf(",");
  return { x: Number(key.slice(0, comma)), y: Number(key.slice(comma + 1)) };
}

function neighbors(tilemap, cell, isBlocked, diagonal) {
  const results = [];
  const count = diagonal ? DIRECTIONS.length : 4;
  for (let index = 0; index < count; index += 1) {
    const { x: dx, y: dy, cost } = DIRECTIONS[index];
    const x = cell.x + dx;
    const y = cell.y + dy;
    if (!inBounds(tilemap, x, y) || blockedAt(isBlocked, x, y)) continue;
    if (dx !== 0 && dy !== 0
      && (blockedAt(isBlocked, cell.x + dx, cell.y) || blockedAt(isBlocked, cell.x, cell.y + dy))) {
      continue;
    }
    results.push({ x, y, cost });
  }
  return results;
}

class MinHeap {
  #items = [];

  get size() {
    return this.#items.length;
  }

  push(item) {
    const items = this.#items;
    items.push(item);
    let index = items.length - 1;
    while (index > 0) {
      const parent = Math.floor((index - 1) / 2);
      if (items[parent].priority <= item.priority) break;
      items[index] = items[parent];
      index = parent;
    }
    items[index] = item;
  }

  pop() {
    const items = this.#items;
    if (items.length === 0) return undefined;
    const first = items[0];
    const last = items.pop();
    if (items.length > 0) {
      let index = 0;
      while (true) {
        const left = index * 2 + 1;
        const right = left + 1;
        if (left >= items.length) break;
        const child = right < items.length && items[right].priority < items[left].priority ? right : left;
        if (items[child].priority >= last.priority) break;
        items[index] = items[child];
        index = child;
      }
      items[index] = last;
    }
    return first;
  }
}

function heuristic(a, b, diagonal) {
  const dx = Math.abs(a.x - b.x);
  const dy = Math.abs(a.y - b.y);
  return diagonal ? Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy) : dx + dy;
}

function lineClear(tilemap, start, end, isBlocked) {
  let x = start.x;
  let y = start.y;
  const dx = Math.abs(end.x - start.x);
  const dy = Math.abs(end.y - start.y);
  const sx = Math.sign(end.x - start.x);
  const sy = Math.sign(end.y - start.y);
  let error = dx - dy;
  if (blockedAt(isBlocked, x, y)) return false;

  while (x !== end.x || y !== end.y) {
    const doubled = error * 2;
    let moveX = false;
    let moveY = false;
    if (doubled > -dy) {
      error -= dy;
      x += sx;
      moveX = true;
    }
    if (doubled < dx) {
      error += dx;
      y += sy;
      moveY = true;
    }
    if (moveX && moveY
      && (blockedAt(isBlocked, x, y - sy) || blockedAt(isBlocked, x - sx, y))) return false;
    if (!inBounds(tilemap, x, y) || blockedAt(isBlocked, x, y)) return false;
  }
  return true;
}

function smoothPath(tilemap, path, isBlocked) {
  if (path.length < 3) return path.map(({ x, y }) => ({ x, y }));
  const smoothed = [{ ...path[0] }];
  let current = 0;
  while (current < path.length - 1) {
    let next = path.length - 1;
    while (next > current + 1 && !lineClear(tilemap, path[current], path[next], isBlocked)) next -= 1;
    smoothed.push({ ...path[next] });
    current = next;
  }
  return smoothed;
}

function validateOptions({ isBlocked, diagonal = false, smooth = true } = {}) {
  assertBlockedCallback(isBlocked);
  if (typeof diagonal !== "boolean" || typeof smooth !== "boolean") {
    throw new TypeError("diagonal and smooth options must be booleans");
  }
  return { isBlocked, diagonal, smooth };
}

export function findPath(tilemap, start, goal, options = {}) {
  assertTilemap(tilemap);
  assertCell(start, "start");
  assertCell(goal, "goal");
  const { isBlocked, diagonal, smooth } = validateOptions(options);
  if (!inBounds(tilemap, start.x, start.y) || !inBounds(tilemap, goal.x, goal.y)
    || blockedAt(isBlocked, start.x, start.y) || blockedAt(isBlocked, goal.x, goal.y)) return null;
  if (start.x === goal.x && start.y === goal.y) return [{ x: start.x, y: start.y }];

  const open = new MinHeap();
  const startKey = cellKey(start.x, start.y);
  const goalKey = cellKey(goal.x, goal.y);
  const costs = new Map([[startKey, 0]]);
  const parents = new Map();
  const closed = new Set();
  open.push({ key: startKey, cell: { x: start.x, y: start.y }, priority: heuristic(start, goal, diagonal) });

  while (open.size > 0) {
    const current = open.pop();
    if (closed.has(current.key)) continue;
    if (current.key === goalKey) {
      const path = [goal];
      let key = goalKey;
      while (key !== startKey) {
        key = parents.get(key);
        path.push(parseCellKey(key));
      }
      path.reverse();
      return smooth ? smoothPath(tilemap, path, isBlocked) : path.map(({ x, y }) => ({ x, y }));
    }
    closed.add(current.key);
    for (const next of neighbors(tilemap, current.cell, isBlocked, diagonal)) {
      const key = cellKey(next.x, next.y);
      if (closed.has(key)) continue;
      const cost = costs.get(current.key) + next.cost;
      if (cost >= (costs.get(key) ?? Infinity)) continue;
      costs.set(key, cost);
      parents.set(key, current.key);
      open.push({
        key,
        cell: { x: next.x, y: next.y },
        priority: cost + heuristic(next, goal, diagonal),
      });
    }
  }
  return null;
}

export function createPathCache({ maxEntries = 128 } = {}) {
  if (!Number.isInteger(maxEntries) || maxEntries <= 0) {
    throw new RangeError("maxEntries must be a positive integer");
  }
  const entries = new Map();
  const mapIds = new WeakMap();
  const callbackIds = new WeakMap();
  let nextMapId = 1;
  let nextCallbackId = 1;

  function identityId(registry, value, nextId) {
    let id = registry.get(value);
    if (id === undefined) {
      id = nextId();
      registry.set(value, id);
    }
    return id;
  }

  return {
    findPath(tilemap, start, goal, options = {}) {
      assertTilemap(tilemap);
      assertCell(start, "start");
      assertCell(goal, "goal");
      const { isBlocked, diagonal = false, smooth = true, revision = 0 } = options;
      validateOptions({ isBlocked, diagonal, smooth });
      if (typeof revision !== "string" && typeof revision !== "number") {
        throw new TypeError("revision must be a string or number");
      }
      if (typeof revision === "number") assertFiniteNumber(revision, "revision");
      const mapId = identityId(mapIds, tilemap, () => nextMapId++);
      const callbackId = identityId(callbackIds, isBlocked, () => nextCallbackId++);
      const key = JSON.stringify([
        mapId, callbackId, revision, start.x, start.y, goal.x, goal.y, diagonal, smooth,
      ]);
      if (entries.has(key)) {
        const cached = entries.get(key);
        entries.delete(key);
        entries.set(key, cached);
        return cached && cached.map(({ x, y }) => ({ x, y }));
      }
      const path = findPath(tilemap, start, goal, { isBlocked, diagonal, smooth });
      entries.set(key, path && path.map(({ x, y }) => ({ x, y })));
      if (entries.size > maxEntries) entries.delete(entries.keys().next().value);
      return path && path.map(({ x, y }) => ({ x, y }));
    },
    clear() {
      entries.clear();
    },
    get size() {
      return entries.size;
    },
  };
}

export function createFlowField(tilemap, target, { isBlocked, diagonal = false } = {}) {
  assertTilemap(tilemap);
  assertCell(target, "target");
  assertBlockedCallback(isBlocked);
  if (typeof diagonal !== "boolean") throw new TypeError("diagonal must be a boolean");
  const costs = new Map();
  const targetInBounds = inBounds(tilemap, target.x, target.y);
  const targetBlocked = targetInBounds && blockedAt(isBlocked, target.x, target.y);

  if (targetInBounds && !targetBlocked) {
    const open = new MinHeap();
    const targetKey = cellKey(target.x, target.y);
    costs.set(targetKey, 0);
    open.push({ key: targetKey, cell: { x: target.x, y: target.y }, priority: 0 });
    while (open.size > 0) {
      const current = open.pop();
      if (current.priority !== costs.get(current.key)) continue;
      for (const next of neighbors(tilemap, current.cell, isBlocked, diagonal)) {
        const key = cellKey(next.x, next.y);
        const cost = current.priority + next.cost;
        if (cost >= (costs.get(key) ?? Infinity)) continue;
        costs.set(key, cost);
        open.push({ key, cell: { x: next.x, y: next.y }, priority: cost });
      }
    }
  }

  function costAt(x, y) {
    if (!Number.isInteger(x) || !Number.isInteger(y)) throw new TypeError("flow field coordinates must be integers");
    return inBounds(tilemap, x, y) ? costs.get(cellKey(x, y)) ?? Infinity : Infinity;
  }

  function nextStep(x, y) {
    const currentCost = costAt(x, y);
    if (!Number.isFinite(currentCost) || currentCost === 0) return null;
    const cell = { x, y };
    let best = null;
    for (const neighbor of neighbors(tilemap, cell, isBlocked, diagonal)) {
      const nextCost = costAt(neighbor.x, neighbor.y);
      const total = nextCost + neighbor.cost;
      if (nextCost < currentCost && total <= currentCost + 1e-9
        && (!best || nextCost < best.cost)) {
        best = { x: neighbor.x, y: neighbor.y, cost: nextCost };
      }
    }
    return best ? { x: best.x, y: best.y } : null;
  }

  return {
    target: { x: target.x, y: target.y },
    costAt,
    nextStep,
    directionAt(x, y) {
      const next = nextStep(x, y);
      if (!next) return { x: 0, y: 0 };
      const length = Math.hypot(next.x - x, next.y - y);
      return { x: (next.x - x) / length, y: (next.y - y) / length };
    },
  };
}

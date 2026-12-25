export const TILE_IDS = Object.freeze({ empty: 0, floor: 1, wall: 2 });
export const FEATURE_IDS = Object.freeze({
  empty: 0,
  door: 1,
  key: 2,
  exit: 3,
  secret: 4,
  loot: 5,
  enemy: 6,
  start: 7,
});

export function validateDimensions(width, height, minimum = 7) {
  for (const [name, value] of [["width", width], ["height", height]]) {
    if (!Number.isInteger(value) || value < minimum) {
      throw new RangeError(`${name} must be an integer of at least ${minimum}`);
    }
  }
}

export function makeGrid(width, height, value = TILE_IDS.wall) {
  return Array.from({ length: height }, () => Array(width).fill(value));
}

export function setFeature(features, point, feature) {
  if (!Object.hasOwn(FEATURE_IDS, feature)) throw new RangeError(`Unknown map feature "${feature}"`);
  features[point.y][point.x] = FEATURE_IDS[feature];
}

export function carveRoom(grid, { x, y, width, height }) {
  const mapHeight = grid.length;
  const mapWidth = grid[0].length;
  for (let py = Math.max(0, y - 1); py < Math.min(mapHeight, y + height + 1); py += 1) {
    for (let px = Math.max(0, x - 1); px < Math.min(mapWidth, x + width + 1); px += 1) {
      if (px === x - 1 || px === x + width || py === y - 1 || py === y + height) {
        if (grid[py][px] !== TILE_IDS.floor) grid[py][px] = TILE_IDS.wall;
      } else {
        grid[py][px] = TILE_IDS.floor;
      }
    }
  }
}

export function carveCorridor(grid, from, to, horizontalFirst = true) {
  const path = [];
  let x = from.x;
  let y = from.y;
  const carve = () => {
    grid[y][x] = TILE_IDS.floor;
    path.push({ x, y });
  };
  const moveX = () => {
    while (x !== to.x) {
      x += Math.sign(to.x - x);
      carve();
    }
  };
  const moveY = () => {
    while (y !== to.y) {
      y += Math.sign(to.y - y);
      carve();
    }
  };
  carve();
  if (horizontalFirst) {
    moveX();
    moveY();
  } else {
    moveY();
    moveX();
  }
  return path;
}

export function listFloorTiles(grid) {
  const result = [];
  for (let y = 0; y < grid.length; y += 1) {
    for (let x = 0; x < grid[y].length; x += 1) {
      if (grid[y][x] === TILE_IDS.floor) result.push({ x, y });
    }
  }
  return result;
}

export function connectedTiles(grid, start) {
  const width = grid[0].length;
  const height = grid.length;
  if (!start || !Number.isInteger(start.x) || !Number.isInteger(start.y)
    || start.x < 0 || start.y < 0 || start.x >= width || start.y >= height
    || grid[start.y][start.x] !== TILE_IDS.floor) {
    throw new RangeError("Connectivity start must be a floor tile inside the map");
  }

  const visited = new Set([start.y * width + start.x]);
  const queue = [{ x: start.x, y: start.y }];
  for (let cursor = 0; cursor < queue.length; cursor += 1) {
    const point = queue[cursor];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = point.x + dx;
      const y = point.y + dy;
      const index = y * width + x;
      if (x < 0 || y < 0 || x >= width || y >= height
        || grid[y][x] !== TILE_IDS.floor || visited.has(index)) continue;
      visited.add(index);
      queue.push({ x, y });
    }
  }
  return queue;
}

export function farthestFloor(grid, start) {
  const reached = connectedTiles(grid, start);
  return reached.reduce((farthest, point) => {
    const distance = Math.abs(point.x - start.x) + Math.abs(point.y - start.y);
    const farthestDistance = Math.abs(farthest.x - start.x) + Math.abs(farthest.y - start.y);
    return distance > farthestDistance ? point : farthest;
  }, start);
}

export function randomFloorSlots(grid, rng, count, excluded = []) {
  if (!Number.isInteger(count) || count < 0) throw new RangeError("Spawn slot count must be a non-negative integer");
  const used = new Set(excluded.map(({ x, y }) => `${x},${y}`));
  const available = listFloorTiles(grid).filter(({ x, y }) => !used.has(`${x},${y}`));
  return rng.shuffle(available).slice(0, count);
}

export function createMapResult({
  grid,
  features,
  tileSize = 16,
  tileset = "procgen-basic",
  metadata,
}) {
  if (!Number.isFinite(tileSize) || tileSize <= 0) {
    throw new RangeError("tileSize must be a finite positive number");
  }
  if (typeof tileset !== "string" || tileset.trim() === "") {
    throw new TypeError("tileset must be a non-empty string");
  }
  const height = grid.length;
  const width = grid[0].length;
  const flatten = (layer) => layer.flat();
  const result = {
    width,
    height,
    tileSize,
    tileset,
    layers: [
      { name: "terrain", data: flatten(grid) },
      { name: "features", data: flatten(features) },
    ],
    metadata,
  };
  validateConnectivity(result);
  return result;
}

export function validateConnectivity(map, {
  start = map?.metadata?.start,
  exit = map?.metadata?.exit,
  layerName = "terrain",
  passableTileIds = [TILE_IDS.floor],
} = {}) {
  if (!map || !Number.isInteger(map.width) || !Number.isInteger(map.height)
    || !Array.isArray(map.layers)) {
    throw new TypeError("Connectivity validation requires a tilemap");
  }
  const layer = map.layers.find(({ name }) => name === layerName);
  if (!layer || !Array.isArray(layer.data) || layer.data.length !== map.width * map.height) {
    throw new TypeError(`Tilemap requires a "${layerName}" layer with width * height entries`);
  }
  for (const [name, point] of [["start", start], ["exit", exit]]) {
    if (!point || !Number.isInteger(point.x) || !Number.isInteger(point.y)
      || point.x < 0 || point.y < 0 || point.x >= map.width || point.y >= map.height) {
      throw new RangeError(`Connectivity ${name} must be an in-bounds tile coordinate`);
    }
  }
  if (!Array.isArray(passableTileIds) || passableTileIds.length === 0) {
    throw new TypeError("passableTileIds must be a non-empty array");
  }
  const isPassable = (point) => passableTileIds.includes(layer.data[point.y * map.width + point.x]);
  if (!isPassable(start) || !isPassable(exit)) {
    throw new RangeError("Connectivity start and exit must be passable tiles");
  }

  const visited = new Set([start.y * map.width + start.x]);
  const queue = [start];
  for (let cursor = 0; cursor < queue.length; cursor += 1) {
    const point = queue[cursor];
    if (point.x === exit.x && point.y === exit.y) return true;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = point.x + dx;
      const y = point.y + dy;
      const index = y * map.width + x;
      if (x < 0 || y < 0 || x >= map.width || y >= map.height
        || visited.has(index) || !passableTileIds.includes(layer.data[index])) continue;
      visited.add(index);
      queue.push({ x, y });
    }
  }
  throw new RangeError("No passable path connects the map start and exit");
}

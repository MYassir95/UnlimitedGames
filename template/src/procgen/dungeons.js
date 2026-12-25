import { createRng } from "./rng.js";
import {
  FEATURE_IDS,
  TILE_IDS,
  carveCorridor,
  carveRoom,
  connectedTiles,
  createMapResult,
  farthestFloor,
  makeGrid,
  randomFloorSlots,
  setFeature,
  validateDimensions,
} from "./helpers.js";

const BASE_TEMPLATES = Object.freeze({
  start: Object.freeze(["#######", "#.....#", "#.....#", "#..S..#", "#.....#", "#.....#", "#######"]),
  exit: Object.freeze(["#######", "#.....#", "#.....#", "#..X..#", "#.....#", "#.....#", "#######"]),
  key: Object.freeze(["#######", "#.....#", "#.....#", "#..K..#", "#.....#", "#.....#", "#######"]),
  secret: Object.freeze(["#######", "#.....#", "#.....#", "#..?..#", "#.....#", "#.....#", "#######"]),
  treasure: Object.freeze(["#######", "#.....#", "#.....#", "#..L..#", "#.....#", "#.....#", "#######"]),
  combat: Object.freeze(["#######", "#.....#", "#.....#", "#..E..#", "#.....#", "#.....#", "#######"]),
});

const TEMPLATE_FEATURES = Object.freeze({
  S: "start",
  X: "exit",
  K: "key",
  "?": "secret",
  L: "loot",
  E: "enemy",
});
const TEMPLATE_CHARS = new Set(["#", ".", ...Object.keys(TEMPLATE_FEATURES)]);

function readOptions(options, defaults) {
  const width = options.width === undefined ? defaults.width : options.width;
  const height = options.height === undefined ? defaults.height : options.height;
  validateDimensions(width, height);
  const seed = options.seed === undefined ? 0 : options.seed;
  const rng = createRng(seed);
  const tileSize = options.tileSize === undefined ? 16 : options.tileSize;
  const tileset = options.tileset === undefined ? "procgen-basic" : options.tileset;
  return { width, height, seed, rng, tileSize, tileset };
}

function makeMetadata(seed, generator, rooms = [], doors = []) {
  return {
    seed,
    generator,
    start: null,
    exit: null,
    rooms,
    doors,
    connections: [],
    keySpawns: [],
    secretRooms: [],
    lootSpawns: [],
    enemySpawns: [],
  };
}

function markDoor(features, doors, point) {
  const door = { x: point.x, y: point.y };
  doors.push(door);
  if (features[door.y][door.x] === 0) setFeature(features, door, "door");
}

function addSpawnSlots(grid, rng, metadata, options, excluded = []) {
  const existingLoot = [];
  const existingEnemies = [];
  const occupiedFeatures = [];
  for (let y = 0; y < options.features.length; y += 1) {
    for (let x = 0; x < options.features[y].length; x += 1) {
      const feature = options.features[y][x];
      if (feature !== FEATURE_IDS.empty) occupiedFeatures.push({ x, y });
      if (feature === FEATURE_IDS.loot) existingLoot.push({ x, y });
      if (feature === FEATURE_IDS.enemy) existingEnemies.push({ x, y });
    }
  }
  const reserved = [...excluded, ...metadata.keySpawns, ...metadata.doors, ...occupiedFeatures];
  const lootCount = options.lootCount ?? 3;
  metadata.lootSpawns = [
    ...existingLoot,
    ...randomFloorSlots(grid, rng, Math.max(0, lootCount - existingLoot.length), reserved),
  ];
  const enemyReserved = [...reserved, ...metadata.lootSpawns, ...existingEnemies];
  const enemyCount = options.enemyCount ?? 5;
  metadata.enemySpawns = [
    ...existingEnemies,
    ...randomFloorSlots(grid, rng, Math.max(0, enemyCount - existingEnemies.length), enemyReserved),
  ];
  for (const point of metadata.lootSpawns) setFeature(options.features, point, "loot");
  for (const point of metadata.enemySpawns) setFeature(options.features, point, "enemy");
}

function finish({ grid, features, metadata, options }) {
  return createMapResult({
    grid,
    features,
    tileSize: options.tileSize,
    tileset: options.tileset,
    metadata,
  });
}

function makeRoom(rect, rng, minRoomSize, maxRoomSize, id) {
  const maxWidth = Math.min(maxRoomSize, rect.width - 2);
  const maxHeight = Math.min(maxRoomSize, rect.height - 2);
  const roomWidth = rng.int(Math.min(minRoomSize, maxWidth), maxWidth);
  const roomHeight = rng.int(Math.min(minRoomSize, maxHeight), maxHeight);
  const x = rect.x + 1 + rng.int(0, rect.width - roomWidth - 2);
  const y = rect.y + 1 + rng.int(0, rect.height - roomHeight - 2);
  return {
    id,
    x,
    y,
    width: roomWidth,
    height: roomHeight,
    center: { x: x + Math.floor(roomWidth / 2), y: y + Math.floor(roomHeight / 2) },
  };
}

export function createBspDungeon(options = {}) {
  const settings = readOptions(options, { width: 48, height: 32 });
  const { width, height, rng, seed } = settings;
  const grid = makeGrid(width, height);
  const features = makeGrid(width, height, 0);
  const minRoomSize = options.minRoomSize ?? 3;
  const maxRoomSize = options.maxRoomSize ?? 10;
  const minLeafSize = options.minLeafSize ?? Math.max(9, minRoomSize + 2);
  const maxLeafSize = options.maxLeafSize ?? 20;
  if (!Number.isInteger(minRoomSize) || minRoomSize < 3
    || !Number.isInteger(maxRoomSize) || maxRoomSize < minRoomSize) {
    throw new RangeError("BSP room sizes must be integers with 3 <= minRoomSize <= maxRoomSize");
  }
  if (!Number.isInteger(minLeafSize) || minLeafSize < minRoomSize + 2
    || !Number.isInteger(maxLeafSize) || maxLeafSize < minLeafSize) {
    throw new RangeError("BSP leaf sizes must be integers with minRoomSize + 2 <= minLeafSize <= maxLeafSize");
  }
  if (minRoomSize > width - 4 || minRoomSize > height - 4) {
    throw new RangeError("BSP map dimensions must leave room for minRoomSize plus wall margins");
  }

  let nextRoomId = 0;
  const rooms = [];
  const doors = [];
  const connections = [];
  function partition(rect) {
    const canSplitX = rect.width >= minLeafSize * 2;
    const canSplitY = rect.height >= minLeafSize * 2;
    const forceX = rect.width > maxLeafSize && canSplitX;
    const forceY = rect.height > maxLeafSize && canSplitY;
    let axis = null;
    if (forceX && forceY) axis = rect.width >= rect.height ? "x" : "y";
    else if (forceX) axis = "x";
    else if (forceY) axis = "y";
    else if (canSplitX && canSplitY) axis = rng.chance(0.5) ? "x" : "y";
    else if (canSplitX) axis = "x";
    else if (canSplitY) axis = "y";

    if (!axis) {
      const room = makeRoom(rect, rng, minRoomSize, maxRoomSize, `room-${nextRoomId++}`);
      carveRoom(grid, room);
      rooms.push(room);
      return { rooms: [room] };
    }

    const size = axis === "x" ? rect.width : rect.height;
    const splitAt = rng.int(minLeafSize, size - minLeafSize);
    const first = axis === "x"
      ? { ...rect, width: splitAt }
      : { ...rect, height: splitAt };
    const second = axis === "x"
      ? { ...rect, x: rect.x + splitAt, width: size - splitAt }
      : { ...rect, y: rect.y + splitAt, height: size - splitAt };
    const left = partition(first);
    const right = partition(second);
    const from = rng.pick(left.rooms);
    const to = rng.pick(right.rooms);
    const path = carveCorridor(grid, from.center, to.center, rng.chance(0.5));
    connections.push({ from: from.id, to: to.id });
    if (path.length > 2) markDoor(features, doors, path[Math.floor(path.length / 2)]);
    return { rooms: [...left.rooms, ...right.rooms] };
  }

  partition({ x: 1, y: 1, width: width - 2, height: height - 2 });
  const metadata = makeMetadata(seed, "bsp", rooms, doors);
  metadata.connections = connections;
  const startRoom = rooms[0];
  const exitRoom = rooms[rooms.length - 1];
  metadata.start = { ...startRoom.center, roomId: startRoom.id };
  metadata.exit = {
    ...(exitRoom === startRoom ? farthestFloor(grid, startRoom.center) : exitRoom.center),
    roomId: exitRoom.id,
  };
  setFeature(features, metadata.start, "start");
  setFeature(features, metadata.exit, "exit");
  const roomCenters = rooms.map((room) => room.center);
  addSpawnSlots(grid, rng, metadata, { ...options, features }, [metadata.start, metadata.exit, ...roomCenters]);
  return finish({ grid, features, metadata, options: settings });
}

function countNeighborWalls(grid, x, y) {
  let walls = 0;
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      if (dx === 0 && dy === 0) continue;
      const px = x + dx;
      const py = y + dy;
      if (py < 0 || px < 0 || py >= grid.length || px >= grid[0].length
        || grid[py][px] !== TILE_IDS.floor) walls += 1;
    }
  }
  return walls;
}

export function createCellularCave(options = {}) {
  const settings = readOptions(options, { width: 48, height: 32 });
  const { width, height, rng, seed } = settings;
  const wallProbability = options.wallProbability ?? 0.45;
  const iterations = options.iterations ?? 5;
  if (!Number.isFinite(wallProbability) || wallProbability < 0 || wallProbability > 1) {
    throw new RangeError("Cave wallProbability must be between 0 and 1");
  }
  if (!Number.isInteger(iterations) || iterations < 0 || iterations > 100) {
    throw new RangeError("Cave iterations must be an integer between 0 and 100");
  }

  let grid = makeGrid(width, height);
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      if (!rng.chance(wallProbability)) grid[y][x] = TILE_IDS.floor;
    }
  }
  for (let iteration = 0; iteration < iterations; iteration += 1) {
    const next = makeGrid(width, height);
    for (let y = 1; y < height - 1; y += 1) {
      for (let x = 1; x < width - 1; x += 1) {
        next[y][x] = countNeighborWalls(grid, x, y) >= 5 ? TILE_IDS.wall : TILE_IDS.floor;
      }
    }
    grid = next;
  }

  let largest = [];
  const checked = new Set();
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const index = y * width + x;
      if (grid[y][x] !== TILE_IDS.floor || checked.has(index)) continue;
      const component = connectedTiles(grid, { x, y });
      for (const point of component) checked.add(point.y * width + point.x);
      if (component.length > largest.length) largest = component;
    }
  }
  if (largest.length < 2) {
    const x = Math.floor(width / 2);
    const y = Math.floor(height / 2);
    grid[y][x] = TILE_IDS.floor;
    grid[y][x + 1] = TILE_IDS.floor;
    largest = [{ x, y }, { x: x + 1, y }];
  } else {
    const keep = new Set(largest.map(({ x, y }) => y * width + x));
    for (let y = 1; y < height - 1; y += 1) {
      for (let x = 1; x < width - 1; x += 1) {
        if (grid[y][x] === TILE_IDS.floor && !keep.has(y * width + x)) grid[y][x] = TILE_IDS.wall;
      }
    }
  }

  const seedPoint = largest[0];
  const start = farthestFloor(grid, seedPoint);
  const exit = farthestFloor(grid, start);
  const features = makeGrid(width, height, 0);
  const metadata = makeMetadata(seed, "cellular-cave");
  metadata.start = start;
  metadata.exit = exit;
  setFeature(features, start, "start");
  setFeature(features, exit, "exit");
  addSpawnSlots(grid, rng, metadata, { ...options, features }, [start, exit]);
  return finish({ grid, features, metadata, options: settings });
}

export function createRandomWalkDungeon(options = {}) {
  const settings = readOptions(options, { width: 48, height: 32 });
  const { width, height, rng, seed } = settings;
  const steps = options.steps ?? Math.ceil(width * height * 0.45);
  if (!Number.isInteger(steps) || steps < 1 || steps > width * height * 100) {
    throw new RangeError("Random walk steps must be an integer between 1 and width * height * 100");
  }

  const grid = makeGrid(width, height);
  const features = makeGrid(width, height, 0);
  let current = { x: Math.floor(width / 2), y: Math.floor(height / 2) };
  const start = { ...current };
  grid[current.y][current.x] = TILE_IDS.floor;
  const directions = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }];
  for (let step = 0; step < steps; step += 1) {
    const direction = rng.pick(directions);
    current = {
      x: Math.max(1, Math.min(width - 2, current.x + direction.x)),
      y: Math.max(1, Math.min(height - 2, current.y + direction.y)),
    };
    grid[current.y][current.x] = TILE_IDS.floor;
  }
  const exit = farthestFloor(grid, start);
  const metadata = makeMetadata(seed, "random-walk");
  metadata.start = start;
  metadata.exit = exit;
  setFeature(features, start, "start");
  setFeature(features, exit, "exit");
  addSpawnSlots(grid, rng, metadata, { ...options, features }, [start, exit]);
  return finish({ grid, features, metadata, options: settings });
}

function normalizeTemplates(overrides) {
  const templates = { ...BASE_TEMPLATES, ...(overrides ?? {}) };
  let width;
  let height;
  for (const [type, rows] of Object.entries(templates)) {
    if (!Array.isArray(rows) || rows.length < 5 || rows.length % 2 === 0
      || rows.some((row) => typeof row !== "string" || row.length !== rows[0].length)) {
      throw new TypeError(`Room template "${type}" must be a rectangular array of odd-length strings`);
    }
    if (rows[0].length < 5 || rows[0].length % 2 === 0
      || rows.some((row) => [...row].some((character) => !TEMPLATE_CHARS.has(character)))) {
      throw new TypeError(`Room template "${type}" must use odd dimensions and only # . S X K ? L E`);
    }
    if (rows.some((row) => row[0] !== "#" || row[row.length - 1] !== "#")
      || [...rows[0]].some((character) => character !== "#")
      || [...rows[rows.length - 1]].some((character) => character !== "#")) {
      throw new TypeError(`Room template "${type}" must have a solid # border`);
    }
    if (width === undefined) {
      width = rows[0].length;
      height = rows.length;
    } else if (rows[0].length !== width || rows.length !== height) {
      throw new TypeError("All room templates must use the same dimensions");
    }
    if (rows[Math.floor(rows.length / 2)][Math.floor(rows[0].length / 2)] === "#") {
      throw new TypeError(`Room template "${type}" must have a walkable center tile`);
    }
  }
  return { templates, roomWidth: width, roomHeight: height };
}

function applyRoomTemplate(grid, features, room, rows) {
  for (let row = 0; row < rows.length; row += 1) {
    for (let column = 0; column < rows[row].length; column += 1) {
      const x = room.x + column;
      const y = room.y + row;
      const character = rows[row][column];
      if (character === "#") {
        grid[y][x] = TILE_IDS.wall;
      } else {
        grid[y][x] = TILE_IDS.floor;
        if (TEMPLATE_FEATURES[character]) setFeature(features, { x, y }, TEMPLATE_FEATURES[character]);
      }
    }
  }
}

function findTemplateFeature(features, room, feature) {
  for (let y = room.y; y < room.y + room.height; y += 1) {
    for (let x = room.x; x < room.x + room.width; x += 1) {
      if (features[y][x] === FEATURE_IDS[feature]) return { x, y };
    }
  }
  return { ...room.center };
}

function findFeaturePoints(features, feature) {
  const points = [];
  for (let y = 0; y < features.length; y += 1) {
    for (let x = 0; x < features[y].length; x += 1) {
      if (features[y][x] === FEATURE_IDS[feature]) points.push({ x, y });
    }
  }
  return points;
}

export const ROOM_TEMPLATES = BASE_TEMPLATES;

export function createRoguelikeFloor(options = {}) {
  const settings = readOptions(options, { width: 48, height: 32 });
  const { width, height, rng, seed } = settings;
  const { templates, roomWidth, roomHeight } = normalizeTemplates(options.roomTemplates);
  const cellSize = Math.max(roomWidth + 3, roomHeight + 3);
  const loopChance = options.loopChance ?? 0.25;
  if (!Number.isFinite(loopChance) || loopChance < 0 || loopChance > 1) {
    throw new RangeError("Roguelike loopChance must be between 0 and 1");
  }
  const columns = Math.floor((width - 2) / cellSize);
  const rows = Math.floor((height - 2) / cellSize);
  const capacity = columns * rows;
  if (capacity < 4) {
    throw new RangeError(`Roguelike floors require room capacity for at least four rooms; map must be at least ${cellSize * 2 + 2} by ${cellSize * 2 + 2}`);
  }
  const roomCount = options.roomCount ?? Math.min(7, capacity);
  if (!Number.isInteger(roomCount) || roomCount < 4 || roomCount > capacity) {
    throw new RangeError(`roomCount must be an integer between 4 and ${capacity}`);
  }
  const lootCount = options.lootCount ?? 3;
  const enemyCount = options.enemyCount ?? 5;

  const grid = makeGrid(width, height);
  const features = makeGrid(width, height, 0);
  const positions = [];
  for (let row = 0; row < rows; row += 1) {
    const columnsInRow = Array.from({ length: columns }, (_, column) => column);
    if (row % 2 === 1) columnsInRow.reverse();
    for (const column of columnsInRow) positions.push({ column, row });
  }
  const occupied = positions.slice(0, roomCount);
  const roomTypes = occupied.map((_, index) => {
    if (index === 0) return "start";
    if (index === roomCount - 1) return "exit";
    if (index === 1) return "key";
    if (index === roomCount - 2) return "secret";
    return rng.weighted([["combat", 0.65], ["treasure", 0.35]]);
  });
  const slotWidth = Math.floor((width - 2) / columns);
  const slotHeight = Math.floor((height - 2) / rows);
  const roomsList = occupied.map((position, index) => {
    const x = 1 + position.column * slotWidth + Math.floor((slotWidth - roomWidth) / 2);
    const y = 1 + position.row * slotHeight + Math.floor((slotHeight - roomHeight) / 2);
    const center = { x: x + Math.floor(roomWidth / 2), y: y + Math.floor(roomHeight / 2) };
    const room = {
      id: `room-${index}`,
      x,
      y,
      width: roomWidth,
      height: roomHeight,
      center,
      type: roomTypes[index],
      template: roomTypes[index],
      secret: roomTypes[index] === "secret",
    };
    applyRoomTemplate(grid, features, room, templates[room.template] ?? templates.combat);
    return room;
  });

  const doors = [];
  const edges = [];
  for (let index = 1; index < roomsList.length; index += 1) {
    edges.push([index - 1, index]);
  }
  for (let first = 0; first < occupied.length; first += 1) {
    for (let second = first + 1; second < occupied.length; second += 1) {
      const adjacent = Math.abs(occupied[first].column - occupied[second].column)
        + Math.abs(occupied[first].row - occupied[second].row) === 1;
      if (adjacent && !edges.some(([a, b]) => (a === first && b === second) || (a === second && b === first))
        && rng.chance(loopChance)) {
        edges.push([first, second]);
      }
    }
  }
  for (const [fromIndex, toIndex] of edges) {
    const from = roomsList[fromIndex].center;
    const to = roomsList[toIndex].center;
    const path = carveCorridor(grid, from, to, from.y === to.y || rng.chance(0.5));
    if (path.length > 2) markDoor(features, doors, path[Math.floor(path.length / 2)]);
  }

  const metadata = makeMetadata(seed, "roguelike", roomsList, doors);
  metadata.connections = edges.map(([from, to]) => ({
    from: roomsList[from].id,
    to: roomsList[to].id,
  }));
  metadata.start = { ...findTemplateFeature(features, roomsList[0], "start"), roomId: roomsList[0].id };
  metadata.exit = {
    ...findTemplateFeature(features, roomsList[roomCount - 1], "exit"),
    roomId: roomsList[roomCount - 1].id,
  };
  metadata.keySpawns = findFeaturePoints(features, "key");
  metadata.secretRooms = roomsList.filter(({ secret }) => secret);
  setFeature(features, metadata.start, "start");
  setFeature(features, metadata.exit, "exit");
  for (const point of metadata.keySpawns) setFeature(features, point, "key");
  addSpawnSlots(grid, rng, metadata, { ...options, features, lootCount, enemyCount }, [
    metadata.start,
    metadata.exit,
    ...metadata.keySpawns,
    ...metadata.secretRooms.map(({ center }) => center),
  ]);
  return finish({ grid, features, metadata, options: settings });
}

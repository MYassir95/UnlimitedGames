export const LEVEL_SCHEMA = Object.freeze({
  $schema: "https://json-schema.org/draft/2020-12/schema",
  type: "object",
  additionalProperties: false,
  required: Object.freeze(["id", "title", "bounds", "playerSpawn", "target", "targetSpawns"]),
  properties: Object.freeze({
    id: Object.freeze({ type: "string", minLength: 1, pattern: "\\S" }),
    title: Object.freeze({ type: "string", minLength: 1, pattern: "\\S" }),
    bounds: Object.freeze({ $ref: "#/$defs/box3d" }),
    playerSpawn: Object.freeze({ $ref: "#/$defs/point3d" }),
    target: Object.freeze({ $ref: "#/$defs/box3d" }),
    targetSpawns: Object.freeze({
      type: "array",
      items: Object.freeze({ $ref: "#/$defs/point2d" }),
    }),
  }),
  $defs: Object.freeze({
    point2d: Object.freeze({
      type: "object",
      additionalProperties: false,
      required: Object.freeze(["x", "z"]),
      properties: Object.freeze({
        x: Object.freeze({ type: "number" }),
        z: Object.freeze({ type: "number" }),
      }),
    }),
    point3d: Object.freeze({
      type: "object",
      additionalProperties: false,
      required: Object.freeze(["x", "y", "z"]),
      properties: Object.freeze({
        x: Object.freeze({ type: "number" }),
        y: Object.freeze({ type: "number" }),
        z: Object.freeze({ type: "number" }),
      }),
    }),
    box3d: Object.freeze({
      type: "object",
      additionalProperties: false,
      required: Object.freeze(["x", "y", "z", "width", "height", "depth"]),
      properties: Object.freeze({
        x: Object.freeze({ type: "number" }),
        y: Object.freeze({ type: "number" }),
        z: Object.freeze({ type: "number" }),
        width: Object.freeze({ type: "number", exclusiveMinimum: 0 }),
        height: Object.freeze({ type: "number", exclusiveMinimum: 0 }),
        depth: Object.freeze({ type: "number", exclusiveMinimum: 0 }),
      }),
    }),
  }),
});

function freezeLevel(level) {
  Object.freeze(level.bounds);
  Object.freeze(level.playerSpawn);
  Object.freeze(level.target);
  level.targetSpawns.forEach(Object.freeze);
  Object.freeze(level.targetSpawns);
  return Object.freeze(level);
}

export const LEVELS = Object.freeze([
  freezeLevel({
    id: "demo",
    title: "First Contact",
    bounds: { x: -9, y: -0.2, z: -9, width: 18, height: 3, depth: 18 },
    playerSpawn: { x: -5, y: 0, z: -3 },
    target: { x: -3.95, y: 0, z: 1.05, width: 0.9, height: 0.9, depth: 0.9 },
    targetSpawns: [{ x: -3, z: 3 }, { x: 3.5, z: 1.5 }, { x: 5, z: -4 }, { x: -4, z: -5 }],
  }),
  freezeLevel({
    id: "tight-corners",
    title: "Tight Corners",
    bounds: { x: -6, y: -0.2, z: -6, width: 12, height: 3, depth: 12 },
    playerSpawn: { x: -4.5, y: 0, z: -4.5 },
    target: { x: 3.2, y: 0, z: 3.2, width: 0.8, height: 0.8, depth: 0.8 },
    targetSpawns: [{ x: -3.5, z: 3.5 }, { x: 3.5, z: -3.5 }],
  }),
  freezeLevel({
    id: "wide-arena",
    title: "Wide Arena",
    bounds: { x: -14, y: -0.2, z: -10, width: 28, height: 3, depth: 20 },
    playerSpawn: { x: -12, y: 0, z: -8 },
    target: { x: -1, y: 0, z: -1, width: 1, height: 1, depth: 1 },
    targetSpawns: [{ x: -10, z: 7 }, { x: 10, z: -7 }, { x: 10, z: 7 }],
  }),
]);

function hasOnlyKeys(value, keys) {
  return Object.keys(value).every((key) => keys.includes(key));
}

function isPoint(point, dimensions) {
  return point && typeof point === "object"
    && !Array.isArray(point)
    && hasOnlyKeys(point, dimensions)
    && dimensions.every((key) => Object.hasOwn(point, key))
    && dimensions.every((key) => Number.isFinite(point[key]));
}

function isBox(box) {
  return isPoint(box, ["x", "y", "z", "width", "height", "depth"])
    && ["width", "height", "depth"].every((key) => Number.isFinite(box[key]) && box[key] > 0);
}

export function validateLevel(level) {
  const errors = [];
  if (!level || typeof level !== "object" || Array.isArray(level)) {
    throw new TypeError("Level must be an object");
  }

  for (const field of ["id", "title"]) {
    if (typeof level[field] !== "string" || level[field].trim() === "") {
      errors.push(`"${field}" must be a non-empty string`);
    }
  }
  if (!hasOnlyKeys(level, ["id", "title", "bounds", "playerSpawn", "target", "targetSpawns"])) {
    errors.push("level contains an unknown property");
  }
  if (!isBox(level.bounds)) errors.push('"bounds" must be a finite 3D box with positive dimensions');
  if (!isPoint(level.playerSpawn, ["x", "y", "z"])) errors.push('"playerSpawn" must be a finite 3D point');
  if (!isBox(level.target)) errors.push('"target" must be a finite 3D box with positive dimensions');
  if (!Array.isArray(level.targetSpawns) || level.targetSpawns.some((point) => !isPoint(point, ["x", "z"]))) {
    errors.push('"targetSpawns" must be an array of finite x/z points');
  }

  if (errors.length > 0) throw new TypeError(`Invalid level: ${errors.join("; ")}`);
  return true;
}

function copyLevel(level) {
  return {
    ...level,
    bounds: { ...level.bounds },
    playerSpawn: { ...level.playerSpawn },
    target: { ...level.target },
    targetSpawns: level.targetSpawns.map((point) => ({ ...point })),
  };
}

export function createLevelLoader(levels = LEVELS) {
  if (!Array.isArray(levels) || levels.length === 0) {
    throw new TypeError("Level pack must be a non-empty array");
  }

  const indexedLevels = new Map();
  for (const level of levels) {
    validateLevel(level);
    if (indexedLevels.has(level.id)) throw new TypeError(`Duplicate level id "${level.id}"`);
    indexedLevels.set(level.id, level);
  }

  return Object.freeze({
    list() {
      return [...indexedLevels.values()].map(({ id, title }) => ({ id, title }));
    },
    load(id) {
      const level = indexedLevels.get(id);
      if (!level) throw new RangeError(`Unknown level "${id}"`);
      return copyLevel(level);
    },
  });
}

const defaultLevelLoader = createLevelLoader();

export function loadLevel(id) {
  return defaultLevelLoader.load(id);
}

export function createDemoLevel(targetSize = 0.9) {
  if (!Number.isFinite(targetSize) || targetSize <= 0) {
    throw new RangeError("Target size must be a finite positive number");
  }

  const { target } = loadLevel("demo");
  return {
    target: {
      ...target,
      x: -3.5 - targetSize / 2,
      z: 1.5 - targetSize / 2,
      width: targetSize,
      height: targetSize,
      depth: targetSize,
    },
  };
}

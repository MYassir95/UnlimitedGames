import { GAME_CONFIG } from "../core/config.js";

export const GAME_CONFIG_SCHEMA = Object.freeze({
  type: "object",
  additionalProperties: false,
  required: Object.freeze([
    "title",
    "width",
    "height",
    "targetFps",
    "maxDpr",
    "renderer",
    "background",
    "playerSize",
    "targetSize",
    "targetColor",
    "startingHealth",
    "startingLives",
    "timeLimitSeconds",
    "targetScore",
  ]),
  properties: Object.freeze({
    title: Object.freeze({ type: "string", minLength: 1 }),
    width: Object.freeze({ type: "number", exclusiveMinimum: 0 }),
    height: Object.freeze({ type: "number", exclusiveMinimum: 0 }),
    targetFps: Object.freeze({ type: "integer", minimum: 1, maximum: 240 }),
    maxDpr: Object.freeze({ type: "number", exclusiveMinimum: 0, maximum: 4 }),
    renderer: Object.freeze({ type: "string", enum: Object.freeze(["3d", "2d"]) }),
    background: Object.freeze({ type: "string", minLength: 1 }),
    playerSize: Object.freeze({ type: "number", exclusiveMinimum: 0 }),
    targetSize: Object.freeze({ type: "number", exclusiveMinimum: 0 }),
    targetColor: Object.freeze({ type: "string", minLength: 1 }),
    startingHealth: Object.freeze({ type: ["integer", "null"], minimum: 0 }),
    startingLives: Object.freeze({ type: ["integer", "null"], minimum: 0 }),
    timeLimitSeconds: Object.freeze({ type: ["number", "null"], minimum: 0 }),
    targetScore: Object.freeze({ type: "integer", minimum: 1 }),
  }),
});

const DEFAULT_CONFIG = Object.freeze({
  ...GAME_CONFIG,
  playerSize: 0.7,
  renderer: "3d",
  targetSize: 0.9,
  targetColor: "#4ade80",
  startingHealth: null,
  startingLives: null,
  timeLimitSeconds: null,
  targetScore: 1,
});

export function validateGameConfig(config) {
  if (!config || typeof config !== "object" || Array.isArray(config)) {
    throw new TypeError("Game configuration must be an object");
  }

  const errors = [];
  for (const key of Object.keys(config)) {
    if (!Object.hasOwn(GAME_CONFIG_SCHEMA.properties, key)) {
      errors.push(`unknown property "${key}"`);
    }
  }

  for (const [key, definition] of Object.entries(GAME_CONFIG_SCHEMA.properties)) {
    if (!Object.hasOwn(config, key)) {
      errors.push(`missing required property "${key}"`);
      continue;
    }

    const value = config[key];
    const allowedTypes = Array.isArray(definition.type) ? definition.type : [definition.type];
    const actualType = value === null ? "null" : Number.isInteger(value) ? "integer" : typeof value;
    const isValidType = allowedTypes.includes(actualType)
      || (actualType === "integer" && allowedTypes.includes("number"));
    if (!isValidType) {
      errors.push(`"${key}" must be ${allowedTypes.join(" or ")}`);
      continue;
    }

    if (typeof value === "string" && value.length < (definition.minLength ?? 0)) {
      errors.push(`"${key}" must not be empty`);
    }
    if (definition.enum && !definition.enum.includes(value)) {
      errors.push(`"${key}" must be one of ${definition.enum.map((item) => `"${item}"`).join(", ")}`);
    }
    if (typeof value === "number") {
      if (definition.exclusiveMinimum !== undefined && value <= definition.exclusiveMinimum) {
        errors.push(`"${key}" must be greater than ${definition.exclusiveMinimum}`);
      }
      if (definition.minimum !== undefined && value < definition.minimum) {
        errors.push(`"${key}" must be at least ${definition.minimum}`);
      }
      if (definition.maximum !== undefined && value > definition.maximum) {
        errors.push(`"${key}" must be at most ${definition.maximum}`);
      }
      if (!Number.isFinite(value)) errors.push(`"${key}" must be finite`);
    }
  }

  if (errors.length > 0) {
    throw new TypeError(`Invalid game configuration: ${errors.join("; ")}`);
  }
  return true;
}

export function createGameConfig(overrides = {}) {
  if (!overrides || typeof overrides !== "object" || Array.isArray(overrides)) {
    throw new TypeError("Game configuration overrides must be an object");
  }
  const config = { ...DEFAULT_CONFIG, ...overrides };
  validateGameConfig(config);
  return Object.freeze(config);
}

export const DEMO_CONFIG = createGameConfig({
  title: "UnlimitedGames Template",
  playerSize: 0.7,
  targetSize: 0.9,
  targetColor: "#4ade80",
});

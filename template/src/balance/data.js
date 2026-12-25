export const DIFFICULTY = Object.freeze({
  speedPerLevel: 0.75,
  maxSpeed: 12,
  targetScorePerLevel: 5,
});

const freezeDeep = (value) => {
  Object.freeze(value);
  for (const child of Object.values(value)) {
    if (child && typeof child === "object" && !Object.isFrozen(child)) freezeDeep(child);
  }
  return value;
};

export const BALANCE_TABLES = freezeDeep({
  player: {
    movementSpeed: 5,
    maxHealth: 3,
  },
  enemies: {
    grunt: { health: 1, speed: 2 },
    elite: { health: 5, speed: 1.25 },
  },
  spawnRates: {
    initialPerSecond: 0.25,
    increasePerLevel: 0.1,
    maxPerSecond: 2,
  },
  rewards: {
    enemyDefeat: 10,
    levelComplete: 100,
  },
});

const numberField = (minimum = 0, integer = false) => ({
  type: "number",
  minimum,
  ...(integer ? { integer: true } : {}),
});

export const BALANCE_SCHEMA = freezeDeep({
  type: "object",
  additionalProperties: false,
  required: ["player", "enemies", "spawnRates", "rewards"],
  properties: {
    player: {
      type: "object",
      additionalProperties: false,
      required: ["movementSpeed", "maxHealth"],
      properties: {
        movementSpeed: numberField(),
        maxHealth: numberField(1, true),
      },
    },
    enemies: {
      type: "object",
      additionalProperties: false,
      required: ["grunt", "elite"],
      properties: {
        grunt: {
          type: "object",
          additionalProperties: false,
          required: ["health", "speed"],
          properties: { health: numberField(1, true), speed: numberField() },
        },
        elite: {
          type: "object",
          additionalProperties: false,
          required: ["health", "speed"],
          properties: { health: numberField(1, true), speed: numberField() },
        },
      },
    },
    spawnRates: {
      type: "object",
      additionalProperties: false,
      required: ["initialPerSecond", "increasePerLevel", "maxPerSecond"],
      properties: {
        initialPerSecond: numberField(),
        increasePerLevel: numberField(),
        maxPerSecond: numberField(),
      },
    },
    rewards: {
      type: "object",
      additionalProperties: false,
      required: ["enemyDefeat", "levelComplete"],
      properties: {
        enemyDefeat: numberField(),
        levelComplete: numberField(),
      },
    },
  },
});

const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

function clone(value) {
  if (Array.isArray(value)) return value.map(clone);
  if (!isRecord(value)) return value;
  return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, clone(child)]));
}

function mergeInto(target, source) {
  if (!isRecord(source)) return source;
  for (const [key, value] of Object.entries(source)) {
    const mergedValue = isRecord(value) && Object.hasOwn(target, key) && isRecord(target[key])
      ? mergeInto(target[key], value)
      : clone(value);
    Object.defineProperty(target, key, {
      value: mergedValue,
      enumerable: true,
      configurable: true,
      writable: true,
    });
  }
  return target;
}

export function validateBalanceConfig(config) {
  const errors = [];

  function visit(value, schema, path) {
    if (schema.type === "object") {
      if (!isRecord(value)) {
        errors.push({ path, message: "must be an object" });
        return;
      }
      for (const required of schema.required) {
        if (!Object.hasOwn(value, required)) errors.push({ path: path ? `${path}.${required}` : required, message: "is required" });
      }
      for (const key of Object.keys(value)) {
        if (!Object.hasOwn(schema.properties, key)) {
          errors.push({ path: path ? `${path}.${key}` : key, message: "is not allowed" });
        } else {
          visit(value[key], schema.properties[key], path ? `${path}.${key}` : key);
        }
      }
      return;
    }

    if (typeof value !== "number" || !Number.isFinite(value)) {
      errors.push({ path, message: "must be a finite number" });
      return;
    }
    if (value < schema.minimum) errors.push({ path, message: `must be at least ${schema.minimum}` });
    if (schema.integer && !Number.isInteger(value)) errors.push({ path, message: "must be an integer" });
  }

  visit(config, BALANCE_SCHEMA, "");
  if (errors.length === 0 && config.spawnRates.maxPerSecond < config.spawnRates.initialPerSecond) {
    errors.push({ path: "spawnRates.maxPerSecond", message: "must be at least the initial spawn rate" });
  }
  return { valid: errors.length === 0, errors };
}

export function createBalanceConfig(overrides = {}) {
  const config = mergeInto(clone(BALANCE_TABLES), overrides);
  const result = validateBalanceConfig(config);
  if (!result.valid) {
    const details = result.errors.map(({ path, message }) => `${path}: ${message}`).join("; ");
    throw new TypeError(`Invalid balance configuration: ${details}`);
  }
  return config;
}

export function getMovementTuning(level = 1) {
  const normalizedLevel = Math.max(1, Math.floor(level));
  return {
    speed: Math.min(5 + (normalizedLevel - 1) * DIFFICULTY.speedPerLevel, DIFFICULTY.maxSpeed),
    targetScore: normalizedLevel * DIFFICULTY.targetScorePerLevel,
  };
}

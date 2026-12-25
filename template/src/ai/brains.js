import { assertBus, assertFiniteNumber, emit } from "./math.js";

const definitions = {
  meleeChaser: {
    type: "melee-chaser",
    perception: { visionRange: 12, fieldOfView: Math.PI * 2 / 3, hearingRadius: 5 },
    aggro: { aggroRange: 10, leashRange: 18 },
    movement: { steering: "seek", speed: 3, attackRange: 1.25 },
    behavior: ["acquire-target", "chase", "melee-attack", "return-to-spawn"],
  },
  rangedKiter: {
    type: "ranged-kiter",
    perception: { visionRange: 14, fieldOfView: Math.PI * 2 / 3, hearingRadius: 4 },
    aggro: { aggroRange: 12, leashRange: 20 },
    movement: { steering: "arrive", speed: 2.5, preferredRange: 7, minimumRange: 4 },
    behavior: ["acquire-target", "kite-if-close", "ranged-attack-at-range", "return-to-spawn"],
  },
  patroller: {
    type: "patroller",
    perception: { visionRange: 8, fieldOfView: Math.PI / 2, hearingRadius: 3 },
    aggro: { aggroRange: 6, leashRange: 12 },
    movement: { steering: "arrive", speed: 1.8, waypointRadius: 0.35 },
    behavior: ["follow-waypoints", "investigate-heard-target", "return-to-patrol"],
  },
  bossPhases: {
    type: "boss-phases",
    phases: [
      { id: "phase-1", healthAtOrBelow: 1, attacks: ["melee-combo"] },
      { id: "phase-2", healthAtOrBelow: 0.6, attacks: ["melee-combo", "projectile-volley"] },
      { id: "phase-3", healthAtOrBelow: 0.25, attacks: ["melee-combo", "projectile-volley", "area-burst"] },
    ],
  },
};

function freezeDeep(value) {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    Object.values(value).forEach(freezeDeep);
  }
  return value;
}

export const ENEMY_BRAIN_CONFIGS = freezeDeep(definitions);

function clone(value) {
  if (Array.isArray(value)) return value.map(clone);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, clone(entry)]));
}

function merge(base, overrides) {
  const result = clone(base);
  for (const [key, value] of Object.entries(overrides)) {
    if (value && typeof value === "object" && !Array.isArray(value)
      && result[key] && typeof result[key] === "object" && !Array.isArray(result[key])) {
      result[key] = merge(result[key], value);
    } else {
      result[key] = clone(value);
    }
  }
  return result;
}

export function createEnemyBrain(type, overrides = {}) {
  const config = Object.hasOwn(ENEMY_BRAIN_CONFIGS, type) ? ENEMY_BRAIN_CONFIGS[type] : null;
  if (!config) throw new RangeError(`unknown enemy brain "${type}"`);
  if (!overrides || typeof overrides !== "object" || Array.isArray(overrides)) {
    throw new TypeError("overrides must be an object");
  }
  return merge(config, overrides);
}

export function createBossPhaseController({ phases = ENEMY_BRAIN_CONFIGS.bossPhases.phases, bus } = {}) {
  if (!Array.isArray(phases) || phases.length === 0) throw new TypeError("phases must be a non-empty array");
  assertBus(bus);
  const normalizedPhases = phases.map((phase) => {
    if (!phase || typeof phase.id !== "string" || phase.id.length === 0) {
      throw new TypeError("each boss phase must have a non-empty id");
    }
    assertFiniteNumber(phase.healthAtOrBelow, `phase "${phase.id}" healthAtOrBelow`);
    if (phase.healthAtOrBelow < 0 || phase.healthAtOrBelow > 1) {
      throw new RangeError(`phase "${phase.id}" healthAtOrBelow must be between 0 and 1`);
    }
    return clone(phase);
  }).sort((a, b) => a.healthAtOrBelow - b.healthAtOrBelow);
  if (new Set(normalizedPhases.map(({ id }) => id)).size !== normalizedPhases.length) {
    throw new RangeError("boss phase ids must be unique");
  }

  let current = null;
  return {
    update(health, maxHealth) {
      assertFiniteNumber(health, "health");
      assertFiniteNumber(maxHealth, "maxHealth");
      if (health < 0 || maxHealth <= 0) throw new RangeError("health must be non-negative and maxHealth positive");
      const healthRatio = Math.min(1, health / maxHealth);
      const phase = normalizedPhases.find(({ healthAtOrBelow }) => healthRatio <= healthAtOrBelow)
        ?? normalizedPhases[normalizedPhases.length - 1];
      if (phase.id !== current) {
        const previous = current;
        current = phase.id;
        emit(bus, "ai:boss:phase-changed", {
          previous, phase: clone(phase), health, maxHealth, healthRatio,
        });
      }
      return clone(phase);
    },
    get current() {
      return current;
    },
    reset() {
      current = null;
    },
  };
}

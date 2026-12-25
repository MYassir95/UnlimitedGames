import { assertBus, assertFinite, assertId, assertNonNegative, matchesOwner } from "./common.js";

export function createAbilitySystem(bus, { ownerId, abilities = [] } = {}) {
  assertBus(bus);
  if (!Array.isArray(abilities)) throw new TypeError("abilities must be an array");
  const definitions = new Map();
  const resources = new Map();
  const cooldowns = new Map();
  const casts = new Map();

  for (const ability of abilities) {
    if (!ability || typeof ability !== "object") throw new TypeError("ability definitions must be objects");
    assertId(ability.id, "ability.id");
    assertNonNegative(ability.cooldown ?? 0, `${ability.id}.cooldown`);
    assertNonNegative(ability.castTime ?? 0, `${ability.id}.castTime`);
    for (const [resource, amount] of Object.entries(ability.costs ?? {})) {
      assertId(resource, "resource");
      assertNonNegative(amount, `${ability.id}.costs.${resource}`);
    }
    if (definitions.has(ability.id)) throw new RangeError(`Duplicate ability "${ability.id}"`);
    definitions.set(ability.id, { cooldown: 0, castTime: 0, costs: {}, ...ability });
  }

  function fail(abilityId, reason, details = {}) {
    bus.emit("rpg:ability:failed", { ownerId, abilityId, reason, ...details });
    return false;
  }

  function finish(abilityId, target, context) {
    const ability = definitions.get(abilityId);
    const result = { ownerId, abilityId, target, context, effect: ability.effect };
    bus.emit("rpg:ability:cast", result);
    const shapeType = ability.shape?.type;
    const eventType = {
      projectile: "rpg:ability:projectile",
      "melee-arc": "rpg:ability:melee-arc",
      area: "rpg:ability:area",
      cone: "rpg:ability:cone",
      circle: "rpg:ability:circle",
    }[shapeType];
    if (eventType) bus.emit(eventType, { ...result, shape: ability.shape });
  }

  function cast(abilityId, target, context) {
    const ability = definitions.get(abilityId);
    if (!ability) return fail(abilityId, "unknown-ability");
    const remaining = cooldowns.get(abilityId) ?? 0;
    if (remaining > 0) return fail(abilityId, "cooldown", { remaining });
    if (casts.has(abilityId)) return fail(abilityId, "already-casting");
    for (const [resource, cost] of Object.entries(ability.costs)) {
      if ((resources.get(resource) ?? 0) < cost) return fail(abilityId, "insufficient-resource", { resource });
    }
    for (const [resource, cost] of Object.entries(ability.costs)) {
      resources.set(resource, (resources.get(resource) ?? 0) - cost);
      bus.emit("rpg:resource:changed", { ownerId, resource, amount: resources.get(resource), delta: -cost });
    }
    cooldowns.set(abilityId, ability.cooldown);
    if (ability.castTime > 0) {
      casts.set(abilityId, { target, context, remaining: ability.castTime });
      bus.emit("rpg:ability:cast-start", { ownerId, abilityId, target, castTime: ability.castTime });
    } else {
      finish(abilityId, target, context);
    }
    return true;
  }

  const unsubscribeCast = bus.on("rpg:ability:cast-request", (event) => {
    if (matchesOwner(ownerId, event?.ownerId)) cast(event?.abilityId, event?.target, event?.context);
  });
  const unsubscribeResource = bus.on("rpg:resource:set", (event) => {
    if (!matchesOwner(ownerId, event?.ownerId)) return;
    assertId(event.resource, "resource");
    assertNonNegative(event.amount, "amount");
    resources.set(event.resource, event.amount);
    bus.emit("rpg:resource:changed", { ownerId, resource: event.resource, amount: event.amount, delta: 0 });
  });

  return {
    cast,
    setResource(resource, amount) {
      assertId(resource, "resource");
      assertNonNegative(amount, "amount");
      resources.set(resource, amount);
      bus.emit("rpg:resource:changed", { ownerId, resource, amount, delta: 0 });
    },
    getResource(resource) {
      return resources.get(resource) ?? 0;
    },
    getCooldown(abilityId) {
      return cooldowns.get(abilityId) ?? 0;
    },
    update(deltaSeconds) {
      assertNonNegative(deltaSeconds, "deltaSeconds");
      for (const [id, remaining] of cooldowns) {
        if (remaining > 0) cooldowns.set(id, Math.max(0, remaining - deltaSeconds));
      }
      for (const [id, castState] of casts) {
        castState.remaining -= deltaSeconds;
        if (castState.remaining <= 0) {
          casts.delete(id);
          finish(id, castState.target, castState.context);
        }
      }
    },
    dispose() {
      unsubscribeCast();
      unsubscribeResource();
      casts.clear();
      cooldowns.clear();
    },
  };
}

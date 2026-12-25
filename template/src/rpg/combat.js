import { assertBus, assertFinite, assertId, assertNonNegative } from "./common.js";

export function calculateDamage({
  amount,
  armor = 0,
  resistance = 0,
  critChance = 0,
  critMultiplier = 2,
  rng = Math.random,
  armorConstant = 100,
} = {}) {
  assertNonNegative(amount, "amount");
  assertNonNegative(armor, "armor");
  assertFinite(resistance, "resistance");
  assertFinite(critChance, "critChance");
  if (critChance < 0 || critChance > 1) throw new RangeError("critChance must be between 0 and 1");
  assertNonNegative(critMultiplier, "critMultiplier");
  assertNonNegative(armorConstant, "armorConstant");
  if (typeof rng !== "function") throw new TypeError("rng must be a function");
  const roll = rng();
  if (!Number.isFinite(roll) || roll < 0 || roll >= 1) throw new RangeError("rng() must return a number in [0, 1)");
  const critical = roll < critChance;
  const afterCritical = amount * (critical ? critMultiplier : 1);
  const armorMitigation = armorConstant === 0 ? (armor > 0 ? 1 : 0) : armor / (armor + armorConstant);
  const afterArmor = afterCritical * (1 - armorMitigation);
  const finalAmount = Math.max(0, afterArmor * (1 - Math.max(-1, Math.min(1, resistance))));
  return { amount: finalAmount, critical, armorMitigation, resistance };
}

export function createCombatSystem(bus, { rng = Math.random, armorConstant = 100 } = {}) {
  assertBus(bus);
  const hooks = new Set();
  const unsubscribe = bus.on("rpg:damage:request", (request) => {
    if (!request || typeof request !== "object") throw new TypeError("damage request must be an object");
    assertId(request.targetId, "targetId");
    const target = request.target ?? {};
    const damageType = request.damageType ?? "physical";
    const result = calculateDamage({
      amount: request.amount,
      armor: damageType === "physical" ? (target.armor ?? 0) : 0,
      resistance: target.resistances?.[damageType] ?? 0,
      critChance: request.critChance ?? 0,
      critMultiplier: request.critMultiplier ?? 2,
      rng,
      armorConstant,
    });
    const resolved = {
      ...request,
      amount: result.amount,
      critical: result.critical,
      armorMitigation: result.armorMitigation,
      resistance: result.resistance,
      damageType,
    };
    bus.emit("rpg:damage:resolved", resolved);
    for (const hook of hooks) hook(resolved);
    bus.emit("rpg:combat:on-hit", resolved);
  });

  return {
    addOnHitHook(hook) {
      if (typeof hook !== "function") throw new TypeError("hook must be a function");
      hooks.add(hook);
      return () => hooks.delete(hook);
    },
    dispose() {
      unsubscribe();
      hooks.clear();
    },
  };
}

export function createHealthSystem(bus) {
  assertBus(bus);
  const entities = new Map();

  function updateHealth(entity, amount, source, kind) {
    const previous = entity.health;
    entity.health = Math.max(0, Math.min(entity.maxHealth, previous + amount));
    const actualAmount = Math.abs(entity.health - previous);
    const payload = { targetId: entity.id, health: entity.health, maxHealth: entity.maxHealth, amount: actualAmount, source };
    bus.emit("rpg:health:changed", payload);
    if (kind === "damage" && previous > 0 && entity.health === 0) {
      bus.emit("rpg:health:depleted", { targetId: entity.id, source });
    }
    return payload;
  }

  const unsubscribeDamage = bus.on("rpg:damage:resolved", ({ targetId, amount, source }) => {
    const entity = entities.get(targetId);
    if (!entity) throw new RangeError(`Unknown health target "${targetId}"`);
    assertNonNegative(amount, "amount");
    updateHealth(entity, -amount, source, "damage");
  });
  const unsubscribeHeal = bus.on("rpg:health:heal", ({ targetId, amount, source }) => {
    const entity = entities.get(targetId);
    if (!entity) throw new RangeError(`Unknown health target "${targetId}"`);
    assertNonNegative(amount, "amount");
    updateHealth(entity, amount, source, "heal");
  });

  return {
    register({ id, maxHealth, health = maxHealth }) {
      assertId(id);
      assertNonNegative(maxHealth, "maxHealth");
      assertNonNegative(health, "health");
      if (health > maxHealth) throw new RangeError("health cannot exceed maxHealth");
      entities.set(id, { id, maxHealth, health });
      bus.emit("rpg:health:changed", { targetId: id, health, maxHealth, amount: 0, source: "register" });
      return this.get(id);
    },
    unregister(id) {
      return entities.delete(id);
    },
    get(id) {
      const entity = entities.get(id);
      return entity ? { ...entity } : null;
    },
    heal(targetId, amount, source) {
      bus.emit("rpg:health:heal", { targetId, amount, source });
      return this.get(targetId);
    },
    dispose() {
      unsubscribeDamage();
      unsubscribeHeal();
      entities.clear();
    },
  };
}

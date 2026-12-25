function requireId(id, kind) {
  if (typeof id !== "string" || id.length === 0) {
    throw new TypeError(`${kind} requires a non-empty string id`);
  }
}

function requirePositiveAmount(amount, name) {
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new RangeError(`${name} must be a finite positive number`);
  }
}

export function createPickup(bus, { id, points = 1 } = {}) {
  requireId(id, "Pickup");
  if (!Number.isFinite(points) || points < 0) {
    throw new RangeError("Pickup points must be a finite non-negative number");
  }

  let collected = false;
  function collect() {
    if (collected) return false;
    collected = true;
    bus.emit("game:pickup", { id, points });
    return true;
  }
  const unsubscribe = bus.on("game:collision", ({ entityId } = {}) => {
    if (entityId === id) collect();
  });

  return {
    get collected() {
      return collected;
    },
    collect,
    dispose: unsubscribe,
  };
}

export function createHazard(bus, { id, damage = 1 } = {}) {
  requireId(id, "Hazard");
  requirePositiveAmount(damage, "Hazard damage");
  function trigger() {
    bus.emit("game:damage", { amount: damage, source: id });
  }
  const unsubscribe = bus.on("game:collision", ({ entityId } = {}) => {
    if (entityId === id) trigger();
  });

  return { trigger, dispose: unsubscribe };
}

export function createEnemy(bus, { id, health = 1, damage = 1, points = 1 } = {}) {
  requireId(id, "Enemy");
  if (!Number.isInteger(health) || health < 1) {
    throw new RangeError("Enemy health must be a positive integer");
  }
  requirePositiveAmount(damage, "Enemy damage");
  if (!Number.isFinite(points) || points < 0) {
    throw new RangeError("Enemy points must be a finite non-negative number");
  }

  let currentHealth = health;
  let defeated = false;
  function attack() {
    if (defeated) return false;
    bus.emit("game:damage", { amount: damage, source: id });
    return true;
  }
  const unbindCollision = bus.on("game:collision", ({ entityId } = {}) => {
    if (entityId === id) attack();
  });
  const unbindHit = bus.on("game:enemy-hit", ({ id: targetId, amount = 1 } = {}) => {
    if (targetId !== id || defeated) return;
    requirePositiveAmount(amount, "Enemy hit amount");
    currentHealth = Math.max(0, currentHealth - amount);
    const wasDefeated = currentHealth === 0;
    if (wasDefeated) defeated = true;
    bus.emit("game:enemy-damaged", { id, health: currentHealth, amount });
    if (wasDefeated) bus.emit("game:enemy-defeated", { id, points });
  });

  return {
    get health() {
      return currentHealth;
    },
    get defeated() {
      return defeated;
    },
    hit(amount = 1) {
      if (defeated) return false;
      requirePositiveAmount(amount, "Enemy hit amount");
      bus.emit("game:enemy-hit", { id, amount });
      return true;
    },
    attack,
    dispose() {
      unbindCollision();
      unbindHit();
    },
  };
}

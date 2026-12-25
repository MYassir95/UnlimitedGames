import { assertBus, assertFinite, assertId, assertNonNegative, matchesOwner } from "./common.js";

export function xpForLevel(level, { baseXp = 100, growth = 1.5 } = {}) {
  if (!Number.isInteger(level) || level < 1) throw new RangeError("level must be a positive integer");
  assertNonNegative(baseXp, "baseXp");
  if (baseXp === 0) throw new RangeError("baseXp must be positive");
  assertFinite(growth, "growth");
  if (growth <= 0) throw new RangeError("growth must be positive");
  return Math.max(1, Math.floor(baseXp * level ** growth));
}

export function createProgressionSystem(bus, {
  ownerId, level = 1, xp = 0, curve = { baseXp: 100, growth: 1.5 }, maxLevel = Infinity,
} = {}) {
  assertBus(bus);
  if (!Number.isInteger(level) || level < 1) throw new RangeError("level must be a positive integer");
  assertNonNegative(xp, "xp");
  if (maxLevel !== Infinity && (!Number.isInteger(maxLevel) || maxLevel < level)) {
    throw new RangeError("maxLevel must be Infinity or an integer greater than or equal to level");
  }

  function gain(amount, source) {
    assertNonNegative(amount, "amount");
    xp += amount;
    bus.emit("rpg:xp:changed", { ownerId, level, xp, amount, source });
    while (level < maxLevel) {
      const threshold = xpForLevel(level, curve);
      if (xp < threshold) break;
      xp -= threshold;
      level += 1;
      bus.emit("rpg:level:up", { ownerId, level, xp, source });
    }
    return { level, xp, nextLevelXp: level < maxLevel ? xpForLevel(level, curve) : null };
  }

  const unsubscribe = bus.on("rpg:xp:gain", (event) => {
    if (matchesOwner(ownerId, event?.ownerId)) gain(event?.amount, event?.source);
  });
  return {
    gain,
    get level() { return level; },
    get xp() { return xp; },
    get nextLevelXp() { return level < maxLevel ? xpForLevel(level, curve) : null; },
    dispose() { unsubscribe(); },
  };
}

export function createMetaProgression(bus, { unlocks = [], currencies = {} } = {}) {
  assertBus(bus);
  const unlocked = new Set(unlocks);
  const balances = new Map(Object.entries(currencies));
  for (const id of unlocked) assertId(id, "unlock");
  for (const [currency, amount] of balances) {
    assertId(currency, "currency");
    assertNonNegative(amount, `currencies.${currency}`);
  }

  function unlock(id, details = {}) {
    assertId(id, "id");
    if (unlocked.has(id)) return false;
    unlocked.add(id);
    bus.emit("rpg:meta:unlocked", { id, ...details });
    return true;
  }

  function grant(currency, amount, source) {
    assertId(currency, "currency");
    assertNonNegative(amount, "amount");
    const balance = (balances.get(currency) ?? 0) + amount;
    balances.set(currency, balance);
    bus.emit("rpg:meta:currency-changed", { currency, balance, delta: amount, source });
    return balance;
  }

  function spend(currency, amount, source) {
    assertId(currency, "currency");
    assertNonNegative(amount, "amount");
    const balance = balances.get(currency) ?? 0;
    if (balance < amount) return false;
    balances.set(currency, balance - amount);
    bus.emit("rpg:meta:currency-changed", { currency, balance: balance - amount, delta: -amount, source });
    return true;
  }

  const unsubscribeUnlock = bus.on("rpg:meta:unlock", (event) => unlock(event?.id, event));
  const unsubscribeGrant = bus.on("rpg:meta:currency:grant", (event) => grant(event?.currency, event?.amount, event?.source));
  const unsubscribeSpend = bus.on("rpg:meta:currency:spend", (event) => spend(event?.currency, event?.amount, event?.source));
  return {
    unlock,
    grant,
    spend,
    isUnlocked(id) { return unlocked.has(id); },
    getCurrency(currency) { return balances.get(currency) ?? 0; },
    serialize() {
      return {
        unlocks: [...unlocked],
        currencies: Object.fromEntries(balances),
      };
    },
    restore(data) {
      if (!data || typeof data !== "object" || !Array.isArray(data.unlocks) || !data.currencies || typeof data.currencies !== "object") {
        throw new TypeError("meta progression data must contain unlocks and currencies");
      }
      unlocked.clear();
      balances.clear();
      for (const id of data.unlocks) {
        assertId(id, "unlock");
        unlocked.add(id);
      }
      for (const [currency, amount] of Object.entries(data.currencies)) {
        assertId(currency, "currency");
        assertNonNegative(amount, `currencies.${currency}`);
        balances.set(currency, amount);
      }
    },
    dispose() {
      unsubscribeUnlock();
      unsubscribeGrant();
      unsubscribeSpend();
    },
  };
}

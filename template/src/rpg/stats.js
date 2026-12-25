import { assertBus, assertFinite, assertId, matchesOwner } from "./common.js";

export function createStatsSystem(bus, { ownerId, base = {}, derived = {} } = {}) {
  assertBus(bus);
  const baseStats = { ...base };
  const definitions = { ...derived };
  const modifiers = new Map();

  for (const [name, value] of Object.entries(baseStats)) assertFinite(value, `base.${name}`);
  for (const [name, definition] of Object.entries(definitions)) {
    if (!definition || typeof definition !== "object" || !definition.terms || typeof definition.terms !== "object") {
      throw new TypeError(`derived.${name} must define a terms object`);
    }
    assertFinite(definition.base ?? 0, `derived.${name}.base`);
    for (const [source, coefficient] of Object.entries(definition.terms)) {
      assertFinite(coefficient, `derived.${name}.terms.${source}`);
    }
  }

  function calculate(name, resolving = new Set()) {
    if (resolving.has(name)) throw new RangeError(`Cyclic derived stat "${name}"`);
    resolving.add(name);
    const definition = definitions[name];
    let value = definition
      ? (definition.base ?? 0) + Object.entries(definition.terms)
        .reduce((sum, [source, coefficient]) => sum + calculate(source, resolving) * coefficient, 0)
      : (baseStats[name] ?? 0);
    resolving.delete(name);

    let additive = 0;
    let multiplier = 1;
    for (const modifier of modifiers.values()) {
      if (modifier.stat !== name) continue;
      additive += modifier.additive;
      multiplier *= modifier.multiplier;
    }
    return (value + additive) * multiplier;
  }

  function snapshot() {
    const result = {};
    for (const name of new Set([...Object.keys(baseStats), ...Object.keys(definitions)])) {
      result[name] = calculate(name);
    }
    return result;
  }

  function changed(stat, source) {
    bus.emit("rpg:stats:changed", { ownerId, stat, value: calculate(stat), source });
  }

  function addModifier(modifier) {
    if (!modifier || typeof modifier !== "object") throw new TypeError("modifier must be an object");
    assertId(modifier.id, "modifier.id");
    assertId(modifier.stat, "modifier.stat");
    const additive = modifier.additive ?? 0;
    const multiplier = modifier.multiplier ?? 1;
    assertFinite(additive, "modifier.additive");
    assertFinite(multiplier, "modifier.multiplier");
    if (multiplier < 0) throw new RangeError("modifier.multiplier must be non-negative");
    modifiers.set(modifier.id, { id: modifier.id, stat: modifier.stat, additive, multiplier });
    changed(modifier.stat, modifier.id);
    return true;
  }

  function removeModifier(id) {
    const modifier = modifiers.get(id);
    if (!modifier) return false;
    modifiers.delete(id);
    changed(modifier.stat, id);
    return true;
  }

  const unsubscribeAdd = bus.on("rpg:stats:modifier:add", (event) => {
    if (matchesOwner(ownerId, event?.ownerId)) addModifier(event);
  });
  const unsubscribeRemove = bus.on("rpg:stats:modifier:remove", (event) => {
    if (matchesOwner(ownerId, event?.ownerId)) removeModifier(event?.id);
  });

  return {
    get(stat) {
      assertId(stat, "stat");
      return calculate(stat);
    },
    snapshot,
    setBase(stat, value) {
      assertId(stat, "stat");
      assertFinite(value, "value");
      baseStats[stat] = value;
      changed(stat, "base");
    },
    addModifier,
    removeModifier,
    dispose() {
      unsubscribeAdd();
      unsubscribeRemove();
    },
  };
}

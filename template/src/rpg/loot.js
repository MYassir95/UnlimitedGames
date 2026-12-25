import { assertFinite, assertNonNegative } from "./common.js";

export function rollLootTable(table, rng) {
  if (!table || typeof table !== "object" || !Array.isArray(table.entries) || table.entries.length === 0) {
    throw new TypeError("table.entries must be a non-empty array");
  }
  if (typeof rng !== "function") throw new TypeError("rng must be a function");
  let totalWeight = 0;
  for (const [index, entry] of table.entries.entries()) {
    if (!entry || typeof entry !== "object") throw new TypeError(`table.entries[${index}] must be an object`);
    assertNonNegative(entry.weight, `table.entries[${index}].weight`);
    if (!entry.drop || typeof entry.drop !== "object" || Array.isArray(entry.drop)) {
      throw new TypeError(`table.entries[${index}].drop must be an object`);
    }
    totalWeight += entry.weight;
  }
  if (!Number.isFinite(totalWeight)) throw new RangeError("loot table total weight must be finite");
  if (totalWeight <= 0) throw new RangeError("loot table must have a positive total weight");
  const roll = rng();
  assertFinite(roll, "rng() result");
  if (roll < 0 || roll >= 1) throw new RangeError("rng() must return a number in [0, 1)");
  let cursor = roll * totalWeight;
  for (const entry of table.entries) {
    cursor -= entry.weight;
    if (cursor < 0) return structuredClone(entry.drop);
  }
  const last = table.entries[table.entries.length - 1];
  return structuredClone(last.drop);
}

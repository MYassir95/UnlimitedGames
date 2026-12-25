function hashSeed(seed) {
  if (typeof seed === "number") {
    if (!Number.isFinite(seed)) throw new TypeError("Seed must be a finite number or string");
    let value = Math.trunc(seed) >>> 0;
    value = Math.imul(value ^ (value >>> 16), 0x45d9f3b);
    value = Math.imul(value ^ (value >>> 16), 0x45d9f3b);
    return (value ^ (value >>> 16)) >>> 0;
  }
  if (typeof seed !== "string") throw new TypeError("Seed must be a finite number or string");

  let hash = 0x811c9dc5;
  for (let index = 0; index < seed.length; index += 1) {
    hash = Math.imul(hash ^ seed.charCodeAt(index), 0x01000193);
  }
  return hash >>> 0;
}

export function createRng(seed = 0) {
  const rootSeed = hashSeed(seed);
  let state = rootSeed;

  function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 0x100000000;
  }

  return {
    next,
    int(min, max) {
      if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max) || min > max) {
        throw new RangeError("RNG integer bounds must be integers with min <= max");
      }
      return min + Math.floor(next() * (max - min + 1));
    },
    pick(array) {
      if (!Array.isArray(array) || array.length === 0) {
        throw new RangeError("RNG pick requires a non-empty array");
      }
      return array[Math.floor(next() * array.length)];
    },
    weighted(entries) {
      if (!Array.isArray(entries) || entries.length === 0) {
        throw new RangeError("RNG weighted selection requires non-empty entries");
      }
      const normalized = entries.map((entry) => {
        const value = Array.isArray(entry) ? entry[0] : entry?.value;
        const weight = Array.isArray(entry) ? entry[1] : entry?.weight;
        if (!Number.isFinite(weight) || weight < 0) {
          throw new RangeError("RNG weights must be non-negative finite numbers");
        }
        return { value, weight };
      });
      const total = normalized.reduce((sum, entry) => sum + entry.weight, 0);
      if (!Number.isFinite(total) || total <= 0) {
        throw new RangeError("RNG weights must sum to a positive finite number");
      }
      let threshold = next() * total;
      for (const entry of normalized) {
        threshold -= entry.weight;
        if (threshold < 0) return entry.value;
      }
      return normalized[normalized.length - 1].value;
    },
    shuffle(array) {
      if (!Array.isArray(array)) throw new TypeError("RNG shuffle requires an array");
      const result = array.slice();
      for (let index = result.length - 1; index > 0; index -= 1) {
        const other = Math.floor(next() * (index + 1));
        [result[index], result[other]] = [result[other], result[index]];
      }
      return result;
    },
    chance(probability) {
      if (!Number.isFinite(probability) || probability < 0 || probability > 1) {
        throw new RangeError("RNG chance probability must be between 0 and 1");
      }
      return next() < probability;
    },
    fork(label) {
      if (typeof label !== "string") throw new TypeError("RNG fork label must be a string");
      return createRng(hashSeed(`${rootSeed}:${label}`));
    },
    getState() {
      return Object.freeze({ state });
    },
    setState(snapshot) {
      const nextState = typeof snapshot === "number" ? snapshot : snapshot?.state;
      if (!Number.isInteger(nextState) || nextState < 0 || nextState > 0xffffffff) {
        throw new RangeError("RNG state must be an unsigned 32-bit integer or a state snapshot");
      }
      state = nextState >>> 0;
    },
  };
}

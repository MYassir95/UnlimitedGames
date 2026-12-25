function canonicalize(value, ancestors = new Set()) {
  if (value === null || typeof value === "string" || typeof value === "boolean") return value;
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value !== "object") throw new TypeError("Snapshot state must contain only JSON-compatible values");
  if (ancestors.has(value)) throw new TypeError("Snapshot state cannot contain circular references");

  ancestors.add(value);
  let result;
  if (Array.isArray(value)) {
    const keys = Reflect.ownKeys(value);
    if (keys.length !== value.length + 1 || keys.some((key) => key !== "length"
      && (typeof key !== "string" || !/^(0|[1-9]\d*)$/.test(key) || Number(key) >= value.length))) {
      throw new TypeError("Snapshot arrays must be dense and contain no extra properties");
    }
    result = [];
    for (let index = 0; index < value.length; index += 1) {
      if (!Object.hasOwn(value, index)) throw new TypeError("Snapshot arrays must not contain empty items");
      const descriptor = Object.getOwnPropertyDescriptor(value, String(index));
      if (!descriptor.enumerable || !Object.hasOwn(descriptor, "value")) {
        throw new TypeError("Snapshot arrays cannot contain accessors");
      }
      result.push(canonicalize(descriptor.value, ancestors));
    }
  } else {
    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) {
      throw new TypeError("Snapshot state must contain only plain objects and arrays");
    }
    if (Object.getOwnPropertySymbols(value).length > 0) {
      throw new TypeError("Snapshot state cannot contain symbol properties");
    }
    result = {};
    for (const key of Object.keys(value).sort()) {
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      if (!descriptor.enumerable || !Object.hasOwn(descriptor, "value")) {
        throw new TypeError("Snapshot state cannot contain accessors or hidden properties");
      }
      Object.defineProperty(result, key, {
        value: canonicalize(descriptor.value, ancestors),
        enumerable: true,
        writable: true,
        configurable: true,
      });
    }
    if (Reflect.ownKeys(value).length !== Object.keys(value).length) {
      throw new TypeError("Snapshot state cannot contain hidden properties");
    }
  }
  ancestors.delete(value);
  return result;
}

export function createStateSnapshot(state, { version = 1 } = {}) {
  if (!Number.isInteger(version) || version < 1) throw new RangeError("Snapshot version must be a positive integer");
  return { version, state: canonicalize(state) };
}

export function serializeStateSnapshot(snapshot) {
  if (!snapshot || typeof snapshot !== "object" || Array.isArray(snapshot)
    || !Number.isInteger(snapshot.version) || snapshot.version < 1
    || !Object.hasOwn(snapshot, "state")) {
    throw new TypeError("Snapshot must contain a positive integer version and state");
  }
  return JSON.stringify({
    version: snapshot.version,
    state: canonicalize(snapshot.state),
  });
}

export function deserializeStateSnapshot(serialized) {
  if (typeof serialized !== "string") throw new TypeError("Serialized snapshot must be a string");
  const snapshot = JSON.parse(serialized);
  return createStateSnapshot(snapshot?.state, { version: snapshot?.version });
}

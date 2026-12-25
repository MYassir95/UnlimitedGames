function cloneJson(value) {
  const serialized = JSON.stringify(value, (_key, item) => {
    if (item === undefined || typeof item === "function" || typeof item === "symbol" || typeof item === "bigint") {
      throw new TypeError("Save data must contain only JSON-compatible values");
    }
    if (typeof item === "number" && !Number.isFinite(item)) {
      throw new TypeError("Save data numbers must be finite");
    }
    return item;
  });
  if (serialized === undefined) throw new TypeError("Save data must be JSON-serializable");
  return JSON.parse(serialized);
}

function assertSlot(slot) {
  if (typeof slot !== "string" || slot.length === 0) throw new TypeError("Save slot must be a non-empty string");
}

function validateSlots(slots) {
  if (!slots || typeof slots !== "object" || Array.isArray(slots)) {
    throw new TypeError("Save data must contain a slots object");
  }
  return slots;
}

export function createSaveStore({
  key = "game-save",
  version = 1,
  storage,
  migrate,
} = {}) {
  if (typeof key !== "string" || key.length === 0) throw new TypeError("Save key must be a non-empty string");
  if (!Number.isInteger(version) || version < 1) throw new RangeError("Save version must be a positive integer");
  if (migrate !== undefined && typeof migrate !== "function") {
    throw new TypeError("migrate must be a function");
  }

  let storageRef = storage;
  let persistent = false;
  let lastError = null;
  let loaded = false;
  let slots = {};

  if (storageRef === undefined) {
    try {
      storageRef = globalThis.localStorage;
    } catch (error) {
      lastError = error;
    }
  }
  persistent = Boolean(storageRef);

  function useMemory(error) {
    persistent = false;
    lastError = error;
  }

  if (storageRef !== undefined && storageRef !== null) {
    try {
      if (typeof storageRef.getItem !== "function" || typeof storageRef.setItem !== "function") {
        throw new TypeError("Storage must expose getItem(key) and setItem(key, value)");
      }
    } catch (error) {
      useMemory(error);
    }
  }

  function write() {
    if (!persistent) return;
    try {
      storageRef.setItem(key, JSON.stringify({ version, slots }));
      lastError = null;
    } catch (error) {
      useMemory(error);
    }
  }

  function loadFromStorage() {
    if (!persistent) {
      loaded = true;
      return;
    }
    let saved;
    try {
      saved = storageRef.getItem(key);
    } catch (error) {
      useMemory(error);
      loaded = true;
      return;
    }
    loaded = true;
    if (saved === null) return;

    const envelope = JSON.parse(saved);
    if (!envelope || typeof envelope !== "object"
      || !Number.isInteger(envelope.version) || envelope.version < 1) {
      throw new TypeError("Stored save must include a positive integer version");
    }
    if (envelope.version > version) {
      throw new RangeError(`Stored save version ${envelope.version} is newer than supported version ${version}`);
    }
    slots = validateSlots(envelope.slots);
    if (envelope.version < version) {
      if (!migrate) {
        throw new RangeError(`Save migration from version ${envelope.version} to ${version} requires a migrate hook`);
      }
      slots = validateSlots(migrate(cloneJson(slots), envelope.version, version));
      write();
    }
  }

  function ensureLoaded() {
    if (!loaded) loadFromStorage();
  }

  return {
    save(slot, value) {
      assertSlot(slot);
      const copy = cloneJson(value);
      ensureLoaded();
      slots[slot] = copy;
      write();
      return cloneJson(copy);
    },
    load(slot, fallback = null) {
      assertSlot(slot);
      ensureLoaded();
      return Object.hasOwn(slots, slot) ? cloneJson(slots[slot]) : fallback;
    },
    remove(slot) {
      assertSlot(slot);
      ensureLoaded();
      if (!Object.hasOwn(slots, slot)) return false;
      delete slots[slot];
      write();
      return true;
    },
    listSlots() {
      ensureLoaded();
      return Object.keys(slots).sort();
    },
    clear() {
      ensureLoaded();
      slots = {};
      write();
    },
    get persistent() {
      return persistent;
    },
    get lastError() {
      return lastError;
    },
    get version() {
      return version;
    },
  };
}

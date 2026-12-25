export function createArpgSaveAdapter({ store, slot = "arpg", capture, restore } = {}) {
  if (!store || typeof store.save !== "function" || typeof store.load !== "function"
    || typeof store.remove !== "function") {
    throw new TypeError("ARPG save adapter requires a save store");
  }
  if (typeof capture !== "function" || typeof restore !== "function") {
    throw new TypeError("ARPG save adapter requires capture and restore callbacks");
  }
  if (typeof slot !== "string" || slot.length === 0) {
    throw new TypeError("ARPG save slot must be a non-empty string");
  }

  return {
    save() {
      return store.save(slot, capture());
    },
    load() {
      const state = store.load(slot, null);
      if (state === null) return false;
      restore(state);
      return true;
    },
    remove() {
      return store.remove(slot);
    },
  };
}

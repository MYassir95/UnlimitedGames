export function createEventBus() {
  const listeners = new Map();

  return {
    on(type, listener) {
      if (typeof listener !== "function") {
        throw new TypeError("Event listener must be a function");
      }
      const bucket = listeners.get(type) ?? new Set();
      bucket.add(listener);
      listeners.set(type, bucket);
      return () => {
        bucket.delete(listener);
        if (bucket.size === 0) listeners.delete(type);
      };
    },

    emit(type, payload) {
      for (const listener of [...(listeners.get(type) ?? [])]) {
        listener(payload);
      }
    },

    clear() {
      listeners.clear();
    },
  };
}

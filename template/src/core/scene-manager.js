export function createSceneManager() {
  const scenes = new Map();
  let activeName = null;

  return {
    add(name, scene) {
      if (!name || !scene) throw new TypeError("Scene name and scene are required");
      if (scenes.has(name)) throw new Error(`Scene "${name}" is already registered`);
      scenes.set(name, scene);
    },

    change(name, context) {
      const next = scenes.get(name);
      if (!next) throw new Error(`Unknown scene "${name}"`);
      if (activeName !== null) scenes.get(activeName).exit?.();
      activeName = name;
      next.enter?.(context);
    },

    update(deltaSeconds) {
      if (activeName !== null) scenes.get(activeName).update?.(deltaSeconds);
    },

    render(interpolation) {
      if (activeName !== null) scenes.get(activeName).render?.(interpolation);
    },

    stop() {
      if (activeName !== null) scenes.get(activeName).exit?.();
      activeName = null;
    },

    get activeName() {
      return activeName;
    },
  };
}

function readTransition(transition) {
  if (transition === undefined || transition === null) return null;
  const options = typeof transition === "number" ? { duration: transition } : transition;
  if (!options || typeof options !== "object"
    || !Number.isFinite(options.duration) || options.duration < 0
    || (options.onProgress !== undefined && typeof options.onProgress !== "function")) {
    throw new TypeError("Transition requires a non-negative duration and optional onProgress callback");
  }
  return { duration: options.duration, onProgress: options.onProgress };
}

export function createSceneManager() {
  const scenes = new Map();
  const stack = [];
  let transitionState = null;

  function startTransition(operation, from, to, options) {
    transitionState = null;
    if (!options) return;

    transitionState = {
      operation,
      from,
      to,
      duration: options.duration,
      elapsed: 0,
      onProgress: options.onProgress,
    };
    options.onProgress?.(options.duration === 0 ? 1 : 0, { operation, from, to });
    if (options.duration === 0) transitionState = null;
  }

  function exit(entry, nextName, transition) {
    scenes.get(entry.name).exit?.({ nextName, transition });
  }

  function enter(entry, previousName, context, transition) {
    scenes.get(entry.name).enter?.(context, { previousName, transition });
  }

  function top() {
    return stack[stack.length - 1] ?? null;
  }

  return {
    add(name, scene) {
      if (!name || !scene) throw new TypeError("Scene name and scene are required");
      if (scenes.has(name)) throw new Error(`Scene "${name}" is already registered`);
      scenes.set(name, scene);
    },

    change(name, context) {
      const next = scenes.get(name);
      if (!next) throw new Error(`Unknown scene "${name}"`);
      for (let index = stack.length - 1; index >= 0; index -= 1) {
        scenes.get(stack[index].name).exit?.();
      }
      stack.length = 0;
      const entry = { name, pauseBelow: false };
      stack.push(entry);
      transitionState = null;
      next.enter?.(context);
    },

    push(name, context, { pauseBelow = true, transition } = {}) {
      const scene = scenes.get(name);
      if (!scene) throw new Error(`Unknown scene "${name}"`);
      if (typeof pauseBelow !== "boolean") throw new TypeError("pauseBelow must be a boolean");
      const transitionOptions = readTransition(transition);
      const previousName = top()?.name ?? null;
      const entry = { name, pauseBelow };
      stack.push(entry);
      enter(entry, previousName, context, transition);
      startTransition("push", previousName, name, transitionOptions);
      return name;
    },

    pop(context, { transition } = {}) {
      if (stack.length === 0) return null;
      const transitionOptions = readTransition(transition);
      const removed = stack.pop();
      const next = top();
      exit(removed, next?.name ?? null, transition);
      if (next) scenes.get(next.name).resume?.(context, { previousName: removed.name, transition });
      startTransition("pop", removed.name, next?.name ?? null, transitionOptions);
      return removed.name;
    },

    replace(name, context, { pauseBelow, transition } = {}) {
      const next = scenes.get(name);
      if (!next) throw new Error(`Unknown scene "${name}"`);
      const previous = top();
      const previousName = previous?.name ?? null;
      const nextPauseBelow = pauseBelow ?? previous?.pauseBelow ?? false;
      if (typeof nextPauseBelow !== "boolean") throw new TypeError("pauseBelow must be a boolean");
      const transitionOptions = readTransition(transition);
      if (previous) {
        stack.pop();
        exit(previous, name, transition);
      }
      const entry = { name, pauseBelow: nextPauseBelow };
      stack.push(entry);
      enter(entry, previousName, context, transition);
      startTransition("replace", previousName, name, transitionOptions);
      return name;
    },

    update(deltaSeconds) {
      if (transitionState) {
        if (!Number.isFinite(deltaSeconds) || deltaSeconds < 0) {
          throw new RangeError("Transition update delta must be a non-negative finite number");
        }
        transitionState.elapsed = Math.min(
          transitionState.duration,
          transitionState.elapsed + deltaSeconds,
        );
        const progress = transitionState.duration === 0
          ? 1
          : transitionState.elapsed / transitionState.duration;
        transitionState.onProgress?.(progress, {
          operation: transitionState.operation,
          from: transitionState.from,
          to: transitionState.to,
        });
        if (progress >= 1) transitionState = null;
      }

      let firstActiveIndex = 0;
      for (let index = stack.length - 1; index > 0; index -= 1) {
        if (stack[index].pauseBelow) {
          firstActiveIndex = index;
          break;
        }
      }
      const activeScenes = stack.slice(firstActiveIndex);
      for (const entry of activeScenes) {
        if (stack.includes(entry)) scenes.get(entry.name).update?.(deltaSeconds);
      }
    },

    render(interpolation) {
      for (const entry of stack) scenes.get(entry.name).render?.(interpolation);
    },

    stop() {
      for (let index = stack.length - 1; index >= 0; index -= 1) {
        scenes.get(stack[index].name).exit?.();
      }
      stack.length = 0;
      transitionState = null;
    },

    get activeName() {
      return top()?.name ?? null;
    },

    get stackNames() {
      return stack.map(({ name }) => name);
    },

    get stack() {
      return stack.map(({ name }) => name);
    },

    get transition() {
      if (!transitionState) return null;
      const { operation, from, to, duration, elapsed } = transitionState;
      return { operation, from, to, duration, elapsed };
    },
  };
}

import { assertBus, assertDelta, emit } from "./math.js";

export function createStateMachine({ initial, states, context = {}, bus } = {}) {
  if (!states || typeof states !== "object" || Array.isArray(states)) {
    throw new TypeError("states must be an object");
  }
  if (typeof initial !== "string" || !Object.hasOwn(states, initial)) {
    throw new RangeError("initial must name a configured state");
  }
  assertBus(bus);
  for (const [name, state] of Object.entries(states)) {
    if (!state || typeof state !== "object") throw new TypeError(`state "${name}" must be an object`);
    for (const callback of ["enter", "update", "exit"]) {
      if (state[callback] !== undefined && typeof state[callback] !== "function") {
        throw new TypeError(`state "${name}" ${callback} must be a function`);
      }
    }
  }

  let current = initial;
  let disposed = false;
  states[current].enter?.(context, { from: null, to: current });

  function ensureActive() {
    if (disposed) throw new Error("state machine is disposed");
  }

  return {
    get current() {
      return current;
    },
    context,
    transition(next, payload) {
      ensureActive();
      if (typeof next !== "string" || !Object.hasOwn(states, next)) {
        throw new RangeError(`unknown state "${next}"`);
      }
      if (next === current) return false;
      const previous = current;
      states[previous].exit?.(context, { from: previous, to: next, payload });
      current = next;
      states[current].enter?.(context, { from: previous, to: current, payload });
      emit(bus, "ai:state-changed", { previous, current, payload });
      return true;
    },
    update(deltaSeconds) {
      ensureActive();
      assertDelta(deltaSeconds);
      return states[current].update?.(context, deltaSeconds);
    },
    dispose() {
      if (disposed) return;
      states[current].exit?.(context, { from: current, to: null });
      disposed = true;
    },
  };
}

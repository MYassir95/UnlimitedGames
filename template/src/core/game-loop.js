/**
 * An exception in `update` or `render` costs one step or one picture, never the loop. Each different error goes to
 * `onError` once, so one that comes back every frame does not flood the console. By default it is thrown again
 * outside the loop, which makes it an ordinary uncaught error: seen in the console and by whatever runs the tests.
 */
export function createGameLoop({
  update,
  render,
  fixedStep = 1 / 60,
  maxFrameDelta = 0.25,
  maxUpdatesPerFrame = 5,
  requestFrame = globalThis.requestAnimationFrame?.bind(globalThis),
  cancelFrame = globalThis.cancelAnimationFrame?.bind(globalThis),
  onError = (error) => queueMicrotask(() => { throw error; }),
}) {
  if (typeof update !== "function" || typeof render !== "function") {
    throw new TypeError("Game loop requires update and render functions");
  }
  if (typeof requestFrame !== "function" || typeof cancelFrame !== "function") {
    throw new Error("Animation frame APIs are unavailable");
  }
  if (fixedStep <= 0 || maxFrameDelta <= 0 || maxUpdatesPerFrame < 1) {
    throw new RangeError("Game loop timing limits must be positive");
  }

  let frameId = null;
  let previousTime = null;
  let accumulator = 0;
  let running = false;
  const reported = new Set();

  function attempt(work, value) {
    try {
      work(value);
      return true;
    } catch (error) {
      const key = String(error?.stack ?? error);
      if (!reported.has(key)) {
        reported.add(key);
        onError(error);
      }
      return false;
    }
  }

  function frame(time) {
    if (!running) return;
    // Asked for first, so that stop() or a restart during an update cancels it like any other.
    frameId = requestFrame(frame);
    if (previousTime === null) previousTime = time;
    const elapsed = Math.min((time - previousTime) / 1000, maxFrameDelta);
    previousTime = time;
    accumulator += elapsed;

    let updates = 0;
    while (running && accumulator + fixedStep * 1e-9 >= fixedStep && updates < maxUpdatesPerFrame) {
      accumulator = Math.max(0, accumulator - fixedStep);
      updates += 1;
      if (!attempt(update, fixedStep)) {
        accumulator = 0;
        break;
      }
    }
    if (updates === maxUpdatesPerFrame && accumulator >= fixedStep) {
      accumulator %= fixedStep;
    }

    if (running) attempt(render, accumulator / fixedStep);
  }

  return {
    start() {
      if (running) return;
      running = true;
      previousTime = null;
      frameId = requestFrame(frame);
    },
    stop() {
      if (!running) return;
      running = false;
      if (frameId !== null) cancelFrame(frameId);
      frameId = null;
      previousTime = null;
      accumulator = 0;
    },
    get running() {
      return running;
    },
  };
}

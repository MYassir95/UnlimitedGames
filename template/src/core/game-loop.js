export function createGameLoop({
  update,
  render,
  fixedStep = 1 / 60,
  maxFrameDelta = 0.25,
  maxUpdatesPerFrame = 5,
  requestFrame = globalThis.requestAnimationFrame?.bind(globalThis),
  cancelFrame = globalThis.cancelAnimationFrame?.bind(globalThis),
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

  function frame(time) {
    if (!running) return;
    if (previousTime === null) previousTime = time;
    const elapsed = Math.min((time - previousTime) / 1000, maxFrameDelta);
    previousTime = time;
    accumulator += elapsed;

    let updates = 0;
    while (accumulator + fixedStep * 1e-9 >= fixedStep && updates < maxUpdatesPerFrame) {
      update(fixedStep);
      accumulator = Math.max(0, accumulator - fixedStep);
      updates += 1;
    }
    if (updates === maxUpdatesPerFrame && accumulator >= fixedStep) {
      accumulator %= fixedStep;
    }

    render(accumulator / fixedStep);
    frameId = requestFrame(frame);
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

const GAME_KEYS = new Set(["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " "]);

export function createInput(canvas, { bus, getSize }) {
  const heldKeys = new Set();
  const pressedKeys = new Set();
  const pointer = { x: 0, y: 0, down: false, moved: false, deltaX: 0, deltaY: 0 };
  const disposers = [];
  let pointerPositionInitialized = false;

  function listen(target, type, handler, options) {
    target.addEventListener(type, handler, options);
    disposers.push(() => target.removeEventListener(type, handler, options));
  }

  function keyDown(event) {
    if (GAME_KEYS.has(event.key)) event.preventDefault();
    if (!heldKeys.has(event.key)) pressedKeys.add(event.key);
    heldKeys.add(event.key);
    bus?.emit("input:interaction", { kind: "keyboard", key: event.key });
  }

  function keyUp(event) {
    heldKeys.delete(event.key);
  }

  function updatePointer(event, trackMovement = false) {
    const rect = canvas.getBoundingClientRect();
    const size = getSize();
    const x = rect.width ? ((event.clientX - rect.left) / rect.width) * size.width : 0;
    const y = rect.height ? ((event.clientY - rect.top) / rect.height) * size.height : 0;
    if (trackMovement && pointerPositionInitialized) {
      pointer.deltaX += x - pointer.x;
      pointer.deltaY += y - pointer.y;
    }
    pointer.x = x;
    pointer.y = y;
    pointer.moved = true;
    pointerPositionInitialized = true;
  }

  function pointerDown(event) {
    updatePointer(event);
    pointer.down = true;
    canvas.setPointerCapture?.(event.pointerId);
    bus?.emit("input:interaction", { kind: "pointer", x: pointer.x, y: pointer.y });
  }

  function pointerUp(event) {
    updatePointer(event);
    pointer.down = false;
  }

  function pointerMove(event) {
    updatePointer(event, true);
  }

  listen(globalThis.window ?? canvas, "keydown", keyDown);
  listen(globalThis.window ?? canvas, "keyup", keyUp);
  listen(canvas, "pointerdown", pointerDown);
  listen(canvas, "pointerup", pointerUp);
  listen(canvas, "pointercancel", pointerUp);
  listen(canvas, "pointermove", pointerMove);

  return {
    isDown(key) {
      return heldKeys.has(key);
    },
    wasPressed(key) {
      return pressedKeys.has(key);
    },
    pointer,
    endFrame() {
      pressedKeys.clear();
      pointer.moved = false;
      pointer.deltaX = 0;
      pointer.deltaY = 0;
    },
    dispose() {
      for (const dispose of disposers) dispose();
      heldKeys.clear();
      pressedKeys.clear();
    },
  };
}

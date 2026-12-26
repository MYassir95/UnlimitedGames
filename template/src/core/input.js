const GAME_KEYS = new Set(["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " "]);

/** Shift and Caps Lock change a letter's `key`, so letters are compared without case or a release could be missed. */
const foldKey = (key) => (typeof key === "string" && key.length === 1 ? key.toLowerCase() : key);

function normalizeBinding(binding) {
  if (typeof binding === "string") return { type: "key", key: binding };
  if (!binding || typeof binding !== "object") throw new TypeError("Input binding must be a key or binding object");
  if (binding.type === "key" && typeof binding.key === "string" && binding.key.length > 0) {
    return { type: "key", key: binding.key };
  }
  if (binding.type === "gamepad-button"
    && Number.isInteger(binding.button) && binding.button >= 0
    && Number.isInteger(binding.gamepadIndex ?? 0) && (binding.gamepadIndex ?? 0) >= 0) {
    return { type: binding.type, button: binding.button, gamepadIndex: binding.gamepadIndex ?? 0 };
  }
  if (binding.type === "gamepad-axis"
    && Number.isInteger(binding.axis) && binding.axis >= 0
    && (binding.direction === -1 || binding.direction === 1)
    && Number.isFinite(binding.threshold) && binding.threshold > 0 && binding.threshold <= 1
    && Number.isInteger(binding.gamepadIndex ?? 0) && (binding.gamepadIndex ?? 0) >= 0) {
    return {
      type: binding.type,
      axis: binding.axis,
      direction: binding.direction,
      threshold: binding.threshold,
      gamepadIndex: binding.gamepadIndex ?? 0,
    };
  }
  throw new TypeError("Unsupported input binding");
}

function normalizeBindings(bindings = {}) {
  if (!bindings || typeof bindings !== "object" || Array.isArray(bindings)) {
    throw new TypeError("Input bindings must be an object");
  }
  return new Map(Object.entries(bindings).map(([action, values]) => {
    if (!action) throw new TypeError("Input action names must be non-empty");
    const items = Array.isArray(values) ? values : [values];
    return [action, items.map(normalizeBinding)];
  }));
}

export function createInput(canvas, {
  bus,
  getSize,
  bindings = {},
  screenToWorld = ({ x, y }) => ({ x, y }),
  getGamepads = () => globalThis.navigator?.getGamepads?.() ?? [],
} = {}) {
  if (!canvas || typeof canvas.addEventListener !== "function") {
    throw new TypeError("Input requires a canvas with event listeners");
  }
  if (typeof getSize !== "function") throw new TypeError("Input requires getSize()");
  if (typeof screenToWorld !== "function") throw new TypeError("screenToWorld must be a function");
  if (typeof getGamepads !== "function") throw new TypeError("getGamepads must be a function");

  const heldKeys = new Set();
  const pressedKeys = new Set();
  const pressedActions = new Set();
  const actionsBeforeKey = new Map();
  const gamepadButtons = new Map();
  const previousGamepadButtons = new Map();
  const gamepadAxes = new Map();
  let actionBindings = normalizeBindings(bindings);
  const pointer = {
    x: 0,
    y: 0,
    screen: { x: 0, y: 0 },
    world: { x: 0, y: 0 },
    down: false,
    moved: false,
    deltaX: 0,
    deltaY: 0,
  };
  const events = [];
  const disposers = [];
  let pointerPositionInitialized = false;

  function listen(target, type, handler, options) {
    target.addEventListener(type, handler, options);
    disposers.push(() => target.removeEventListener(type, handler, options));
  }

  function gamepadKey(index, button) {
    return `${index}:${button}`;
  }

  function gamepadAxisKey(binding) {
    return `${binding.gamepadIndex}:${binding.axis}:${binding.direction}:${binding.threshold}`;
  }

  function bindingIsDown(binding) {
    if (binding.type === "key") return heldKeys.has(foldKey(binding.key));
    if (binding.type === "gamepad-button") {
      return gamepadButtons.get(gamepadKey(binding.gamepadIndex, binding.button)) ?? false;
    }
    return gamepadAxes.get(gamepadAxisKey(binding)) ?? false;
  }

  function isActionDown(action) {
    return (actionBindings.get(action) ?? []).some(bindingIsDown);
  }

  function recordActionTransitions(timestamp, source) {
    for (const action of actionBindings.keys()) {
      const before = actionsBeforeKey.get(action) ?? false;
      const after = isActionDown(action);
      if (!before && after) {
        pressedActions.add(action);
        events.push({ type: "actiondown", action, source, timeStamp: timestamp });
      } else if (before && !after) {
        events.push({ type: "actionup", action, source, timeStamp: timestamp });
      }
    }
    actionsBeforeKey.clear();
  }

  function recordEvent(type, event, extra = {}) {
    const timestamp = Number.isFinite(event.timeStamp) ? event.timeStamp : undefined;
    events.push({ type, timeStamp: timestamp, ...extra });
    return timestamp;
  }

  function keyDown(event) {
    if (GAME_KEYS.has(event.key)) event.preventDefault();
    const key = foldKey(event.key);
    const isNewPress = !heldKeys.has(key);
    if (isNewPress) {
      for (const action of actionBindings.keys()) actionsBeforeKey.set(action, isActionDown(action));
      pressedKeys.add(key);
    }
    heldKeys.add(key);
    const timestamp = recordEvent("keydown", event, {
      key: event.key,
      code: event.code,
      repeat: Boolean(event.repeat),
    });
    if (isNewPress) recordActionTransitions(timestamp, "keyboard");
    bus?.emit("input:interaction", { kind: "keyboard", key: event.key, timeStamp: timestamp });
  }

  function keyUp(event) {
    for (const action of actionBindings.keys()) actionsBeforeKey.set(action, isActionDown(action));
    heldKeys.delete(foldKey(event.key));
    const timestamp = recordEvent("keyup", event, { key: event.key, code: event.code });
    recordActionTransitions(timestamp, "keyboard");
  }

  /** Keys released while another window has focus never send keyup. */
  function releaseKeys(event) {
    for (const action of actionBindings.keys()) actionsBeforeKey.set(action, isActionDown(action));
    heldKeys.clear();
    recordActionTransitions(recordEvent("blur", event), "keyboard");
  }

  function updatePointer(event, type, trackMovement = false) {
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
    pointer.screen.x = x;
    pointer.screen.y = y;
    const world = screenToWorld({ x, y, width: size.width, height: size.height });
    if (!world || !Number.isFinite(world.x) || !Number.isFinite(world.y)) {
      throw new TypeError("screenToWorld must return finite x and y coordinates");
    }
    pointer.world.x = world.x;
    pointer.world.y = world.y;
    pointer.moved = true;
    pointerPositionInitialized = true;
    const timestamp = recordEvent(type, event, {
      x,
      y,
      screen: { x, y },
      world: { x: world.x, y: world.y },
    });
    return timestamp;
  }

  function pointerDown(event) {
    const timestamp = updatePointer(event, "pointerdown");
    pointer.down = true;
    canvas.setPointerCapture?.(event.pointerId);
    bus?.emit("input:interaction", {
      kind: "pointer",
      x: pointer.x,
      y: pointer.y,
      timeStamp: timestamp,
    });
  }

  function pointerUp(event) {
    updatePointer(event, "pointerup");
    pointer.down = false;
  }

  function pointerMove(event) {
    updatePointer(event, "pointermove", true);
  }

  function pollGamepads() {
    const pads = getGamepads() ?? [];
    const actionStates = new Map([...actionBindings.keys()].map((action) => [action, isActionDown(action)]));
    const now = globalThis.performance?.now?.();
    const timestamp = Number.isFinite(now) ? now : undefined;
    const currentButtons = new Map();
    const currentAxes = new Map();
    for (let index = 0; index < pads.length; index += 1) {
      const pad = pads[index];
      if (!pad) continue;
      for (let button = 0; button < pad.buttons.length; button += 1) {
        const key = gamepadKey(index, button);
        const down = Boolean(pad.buttons[button]?.pressed);
        currentButtons.set(key, down);
      }
      for (const items of actionBindings.values()) {
        for (const binding of items) {
          if (binding.type !== "gamepad-axis" || binding.gamepadIndex !== index) continue;
          const value = pad.axes[binding.axis] ?? 0;
          currentAxes.set(gamepadAxisKey(binding), Math.abs(value) >= binding.threshold
            && Math.sign(value) === binding.direction);
        }
      }
    }
    const buttonKeys = new Set([...previousGamepadButtons.keys(), ...currentButtons.keys()]);
    for (const key of buttonKeys) {
      const wasDown = previousGamepadButtons.get(key) ?? false;
      const down = currentButtons.get(key) ?? false;
      if (down === wasDown) continue;
      const [gamepadIndex, button] = key.split(":").map(Number);
      events.push({
        type: down ? "gamepadbuttondown" : "gamepadbuttonup",
        gamepadIndex,
        button,
        timeStamp: timestamp,
      });
    }
    gamepadButtons.clear();
    for (const [key, down] of currentButtons) gamepadButtons.set(key, down);
    previousGamepadButtons.clear();
    for (const [key, down] of currentButtons) previousGamepadButtons.set(key, down);
    gamepadAxes.clear();
    for (const [key, down] of currentAxes) gamepadAxes.set(key, down);
    for (const [action, wasDown] of actionStates) {
      const down = isActionDown(action);
      if (!wasDown && down) {
        pressedActions.add(action);
        events.push({ type: "actiondown", action, source: "gamepad", timeStamp: timestamp });
      } else if (wasDown && !down) {
        events.push({ type: "actionup", action, source: "gamepad", timeStamp: timestamp });
      }
    }
  }

  listen(globalThis.window ?? canvas, "keydown", keyDown);
  listen(globalThis.window ?? canvas, "keyup", keyUp);
  if (globalThis.window) listen(globalThis.window, "blur", releaseKeys);
  listen(canvas, "pointerdown", pointerDown);
  listen(canvas, "pointerup", pointerUp);
  listen(canvas, "pointercancel", pointerUp);
  listen(canvas, "pointermove", pointerMove);

  return {
    isDown(key) {
      return heldKeys.has(foldKey(key));
    },
    wasPressed(key) {
      return pressedKeys.has(foldKey(key));
    },
    isActionDown,
    wasActionPressed(action) {
      return pressedActions.has(action);
    },
    bind(action, binding) {
      if (typeof action !== "string" || action.length === 0) throw new TypeError("Action must be a non-empty string");
      const normalized = normalizeBinding(binding);
      actionBindings.set(action, [...(actionBindings.get(action) ?? []), normalized]);
      return () => {
        const remaining = (actionBindings.get(action) ?? []).filter((item) => item !== normalized);
        if (remaining.length) actionBindings.set(action, remaining);
        else actionBindings.delete(action);
      };
    },
    setBindings(nextBindings) {
      actionBindings = normalizeBindings(nextBindings);
      pressedActions.clear();
    },
    getBindings() {
      return Object.fromEntries([...actionBindings].map(([action, items]) => [action, items.map((item) => ({ ...item }))]));
    },
    isGamepadButtonDown(index, button) {
      return gamepadButtons.get(gamepadKey(index, button)) ?? false;
    },
    pollGamepads,
    pointer,
    events,
    consumeEvents() {
      return events.splice(0);
    },
    endFrame() {
      pressedKeys.clear();
      pressedActions.clear();
      pointer.moved = false;
      pointer.deltaX = 0;
      pointer.deltaY = 0;
      events.length = 0;
      pollGamepads();
    },
    dispose() {
      for (const dispose of disposers) dispose();
      heldKeys.clear();
      pressedKeys.clear();
      pressedActions.clear();
      gamepadButtons.clear();
      previousGamepadButtons.clear();
      gamepadAxes.clear();
      events.length = 0;
    },
  };
}

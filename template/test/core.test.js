import test from "node:test";
import assert from "node:assert/strict";
import { createEventBus } from "../src/core/event-bus.js";
import { createEntityList, createEntityPool } from "../src/core/entity-list.js";
import { createGameLoop } from "../src/core/game-loop.js";
import { createInput } from "../src/core/input.js";
import { createSceneManager } from "../src/core/scene-manager.js";
import { createSaveStore } from "../src/core/save-store.js";
import {
  createStateSnapshot,
  deserializeStateSnapshot,
  serializeStateSnapshot,
} from "../src/core/state-snapshot.js";

test("event bus snapshots listeners and supports unsubscribe", () => {
  const bus = createEventBus();
  const received = [];
  const unsubscribe = bus.on("score", (value) => received.push(value));
  bus.emit("score", 2);
  unsubscribe();
  bus.emit("score", 3);
  assert.deepEqual(received, [2]);
});

test("game loop advances in fixed steps and cancels its scheduled frame", () => {
  let callback;
  let canceled = null;
  let updates = 0;
  let renders = 0;
  const loop = createGameLoop({
    update: () => { updates += 1; },
    render: () => { renders += 1; },
    fixedStep: 0.01,
    requestFrame(next) {
      callback = next;
      return 7;
    },
    cancelFrame(id) {
      canceled = id;
    },
  });

  loop.start();
  callback(0);
  callback(50);
  assert.equal(updates, 5);
  assert.equal(renders, 2);
  loop.stop();
  assert.equal(canceled, 7);
  assert.equal(loop.running, false);
});

test("game loop outlives an exception, reports it once and stops when told to during an update", () => {
  const frames = new Map(), errors = [], broken = new Error("broken update");
  let ids = 0, time = 0, updates = 0, renders = 0, act = () => {};
  const loop = createGameLoop({
    update: () => { updates += 1; act(); },
    render: () => { renders += 1; },
    fixedStep: 0.01,
    requestFrame(next) { frames.set(ids += 1, next); return ids; },
    cancelFrame: (id) => frames.delete(id),
    onError: (error) => errors.push(error),
  });
  const next = (elapsed) => {
    assert.equal(frames.size, 1, "exactly one frame is waiting");
    const [[id, frame]] = frames;
    frames.delete(id);
    frame(time += elapsed);
  };

  loop.start();
  next(0);
  act = () => { throw broken; };
  for (let i = 0; i < 3; i += 1) next(30);
  assert.deepEqual([updates, renders], [3, 4], "a failed step is dropped, not tried again, and the picture goes on");
  assert.deepEqual(errors, [broken]);
  act = () => {};
  next(10);
  assert.equal(updates, 4, "no steps were saved up while it failed");

  act = () => { loop.stop(); loop.start(); };
  next(10);
  act = () => loop.stop();
  next(0);
  next(30);
  assert.deepEqual([updates, renders, frames.size], [6, 7, 0]);
});

test("scene manager exits the old scene before entering the next", () => {
  const calls = [];
  const scenes = createSceneManager();
  scenes.add("first", { exit: (...args) => calls.push(args.length === 0 ? "exit" : "exit-with-args") });
  scenes.add("second", { enter: (...args) => calls.push(args.length === 1 ? "enter" : "enter-with-extra-args") });
  scenes.change("first");
  scenes.change("second");
  assert.deepEqual(calls, ["exit", "enter"]);
  assert.equal(scenes.activeName, "second");
});

test("scene stack pauses by default, renders underlying scenes, and resumes on pop", () => {
  const calls = [];
  const scenes = createSceneManager();
  scenes.add("play", {
    update: () => calls.push("play-update"),
    render: () => calls.push("play-render"),
    resume: () => calls.push("play-resume"),
  });
  scenes.add("pause", {
    update: () => calls.push("pause-update"),
    render: () => calls.push("pause-render"),
  });
  scenes.change("play");
  scenes.push("pause");
  scenes.update(1 / 60);
  scenes.render(0);
  assert.deepEqual(scenes.stackNames, ["play", "pause"]);
  assert.equal(scenes.activeName, "pause");
  assert.deepEqual(calls, ["pause-update", "play-render", "pause-render"]);
  assert.equal(scenes.pop(), "pause");
  assert.equal(scenes.activeName, "play");
  assert.deepEqual(calls.slice(-1), ["play-resume"]);
});

test("scene stack can keep lower scenes active and report transition progress", () => {
  const calls = [];
  const scenes = createSceneManager();
  scenes.add("base", { update: () => calls.push("base") });
  scenes.add("overlay", { update: () => calls.push("overlay") });
  scenes.change("base");
  scenes.push("overlay", null, {
    pauseBelow: false,
    transition: { duration: 0.2, onProgress: (progress) => calls.push(progress) },
  });
  scenes.update(0.1);
  assert.deepEqual(calls, [0, 0.5, "base", "overlay"]);
  scenes.update(0.1);
  assert.deepEqual(calls.slice(4), [1, "base", "overlay"]);
  assert.equal(scenes.transition, null);
});

test("scene changes during update do not update newly pushed scenes in the same tick", () => {
  const calls = [];
  const scenes = createSceneManager();
  scenes.add("play", {
    update() {
      calls.push("play");
      scenes.push("pause");
    },
  });
  scenes.add("pause", { update: () => calls.push("pause") });
  scenes.change("play");

  scenes.update(1 / 60);
  assert.deepEqual(calls, ["play"]);
  assert.deepEqual(scenes.stackNames, ["play", "pause"]);
  scenes.update(1 / 60);
  assert.deepEqual(calls, ["play", "pause"]);
});

test("entity removal during update prevents later updates and render", () => {
  const list = createEntityList();
  const calls = [];
  const entity = {
    update() {
      calls.push("update");
      list.remove(entity);
      list.add(entity);
      list.remove(entity);
    },
    render() {
      calls.push("render");
    },
  };
  list.add(entity);
  list.update(1 / 60);
  list.render({});
  assert.deepEqual(calls, ["update"]);
  assert.equal(list.size, 0);
});

test("entity list supports tags, stable layer rendering, pooling, and lifecycle events", () => {
  const bus = createEventBus();
  const list = createEntityList({ bus });
  const lifecycle = [];
  bus.on("entity:spawn", ({ entity }) => lifecycle.push(`spawn:${entity.id}`));
  bus.on("entity:despawn", ({ entity }) => lifecycle.push(`despawn:${entity.id}`));
  let nextId = 0;
  const pool = createEntityPool(() => ({ id: ++nextId }), {
    maxSize: 1,
    reset(entity) {
      entity.reset = true;
    },
  });
  const first = list.spawn(pool);
  const second = list.add({ id: "other", tags: ["npc"], layer: 0 }, { layer: 2 });
  list.setTags(first, ["enemy"]);
  list.setLayer(first, 1);
  assert.deepEqual(list.queryTag("enemy"), [first]);
  assert.deepEqual(list.query((entity) => entity.id === "other"), [second]);
  assert.equal(list.hasTag(first, "enemy"), true);

  const rendered = [];
  list.render({ draw: (id) => rendered.push(id) }, 0);
  assert.deepEqual(rendered, []);
  first.render = () => rendered.push(first.id);
  second.render = () => rendered.push(second.id);
  list.render({}, 0);
  assert.deepEqual(rendered, [1, "other"]);

  assert.equal(list.despawn(first, pool), true);
  const reused = list.spawn(pool);
  assert.equal(reused, first);
  assert.equal(reused.reset, true);
  assert.deepEqual(lifecycle, ["spawn:1", "spawn:other", "despawn:1", "spawn:1"]);
  list.clear();
  assert.deepEqual(lifecycle.slice(-2), ["despawn:1", "despawn:other"]);
  assert.equal(pool.activeCount, 1);
});

test("pointer input reports per-frame movement deltas", () => {
  const listeners = new Map();
  const canvas = {
    addEventListener(type, listener) {
      listeners.set(type, listener);
    },
    removeEventListener(type) {
      listeners.delete(type);
    },
    getBoundingClientRect() {
      return { left: 0, top: 0, width: 100, height: 100 };
    },
  };
  const input = createInput(canvas, { getSize: () => ({ width: 100, height: 100 }) });
  listeners.get("pointermove")({ clientX: 10, clientY: 20 });
  input.endFrame();
  listeners.get("pointermove")({ clientX: 24, clientY: 29 });
  assert.equal(input.pointer.deltaX, 14);
  assert.ok(Math.abs(input.pointer.deltaY - 9) < 1e-9);
  input.endFrame();
  assert.equal(input.pointer.deltaX, 0);
  assert.equal(input.pointer.deltaY, 0);
  input.dispose();
  assert.equal(listeners.size, 0);
});

test("input records DOM event timestamps and supports actions, pointer spaces, and gamepads", () => {
  const listeners = new Map();
  const gamepad = { buttons: [{ pressed: false }], axes: [] };
  const canvas = {
    addEventListener(type, listener) {
      listeners.set(type, listener);
    },
    removeEventListener(type) {
      listeners.delete(type);
    },
    getBoundingClientRect() {
      return { left: 10, top: 20, width: 100, height: 50 };
    },
  };
  const input = createInput(canvas, {
    getSize: () => ({ width: 200, height: 100 }),
    bindings: {
      jump: [" ", { type: "gamepad-button", button: 0 }],
      right: { type: "gamepad-axis", axis: 0, direction: 1, threshold: 0.5 },
    },
    getGamepads: () => [gamepad],
    screenToWorld: ({ x, y }) => ({ x: x / 2, y: y / 4 }),
  });
  listeners.get("keydown")({
    key: " ",
    code: "Space",
    timeStamp: 123.5,
    preventDefault() {},
  });
  assert.equal(input.wasPressed(" "), true);
  assert.equal(input.wasActionPressed("jump"), true);
  assert.equal(input.events.find((event) => event.type === "keydown").timeStamp, 123.5);
  assert.equal(input.events.find((event) => event.type === "actiondown").timeStamp, 123.5);
  listeners.get("keydown")({
    key: " ",
    code: "Space",
    repeat: true,
    timeStamp: 123.75,
    preventDefault() {},
  });
  assert.equal(input.events.filter((event) => event.type === "actiondown" && event.action === "jump").length, 1);
  listeners.get("pointerdown")({ clientX: 35, clientY: 45, pointerId: 1, timeStamp: 124 });
  assert.deepEqual(input.pointer.screen, { x: 50, y: 50 });
  assert.deepEqual(input.pointer.world, { x: 25, y: 12.5 });
  listeners.get("keyup")({ key: " ", code: "Space", timeStamp: 125 });
  gamepad.buttons[0].pressed = true;
  input.pollGamepads();
  assert.equal(input.isActionDown("jump"), true);
  assert.equal(input.wasActionPressed("jump"), true);
  assert.ok(input.events.some((event) => event.type === "gamepadbuttondown"));
  gamepad.axes[0] = 0.75;
  input.pollGamepads();
  assert.equal(input.isActionDown("right"), true);
  assert.equal(input.wasActionPressed("right"), true);
  gamepad.axes[0] = 0;
  input.pollGamepads();
  assert.equal(input.isActionDown("right"), false);
  assert.ok(input.events.some((event) => event.type === "actionup" && event.action === "right"));
  input.dispose();
  assert.equal(listeners.size, 0);
});

test("held keys survive Shift and Caps Lock, and are let go when the window loses focus", () => {
  const listeners = new Map();
  const target = {
    addEventListener: (type, listener) => listeners.set(type, listener),
    removeEventListener: (type) => listeners.delete(type),
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 100 }),
  };
  const previous = globalThis.window;
  globalThis.window = target;
  try {
    const input = createInput(target, { getSize: () => ({ width: 100, height: 100 }), bindings: { left: ["a"] } });
    const send = (type, key) => listeners.get(type)({ key, code: "KeyA", preventDefault() {} });
    send("keydown", "a");
    send("keyup", "A");
    assert.equal(input.isActionDown("left"), false);
    send("keydown", "A");
    assert.equal(input.isActionDown("left"), true);
    assert.equal(input.isDown("a"), true);
    listeners.get("blur")({});
    assert.equal(input.isActionDown("left"), false);
    assert.equal(input.events.filter(({ type, action }) => type === "actionup" && action === "left").length, 2);
    input.dispose();
    assert.equal(listeners.size, 0);
  } finally {
    if (previous === undefined) delete globalThis.window;
    else globalThis.window = previous;
  }
});

test("save store migrates versioned slots and safely falls back to memory", () => {
  const values = new Map([["slot-data", JSON.stringify({
    version: 1,
    slots: { campaign: { score: 4 } },
  })]]);
  const storage = {
    getItem(key) { return values.get(key) ?? null; },
    setItem(key, value) { values.set(key, value); },
  };
  const saves = createSaveStore({
    key: "slot-data",
    version: 2,
    storage,
    migrate(slots, fromVersion, toVersion) {
      assert.equal(fromVersion, 1);
      assert.equal(toVersion, 2);
      return { ...slots, campaign: { ...slots.campaign, migrated: true } };
    },
  });
  assert.deepEqual(saves.load("campaign"), { score: 4, migrated: true });
  assert.throws(() => saves.save("invalid", { value: undefined }), /JSON-compatible/);
  assert.deepEqual(JSON.parse(values.get("slot-data")), {
    version: 2,
    slots: { campaign: { score: 4, migrated: true } },
  });
  saves.save("autosave", { level: 3 });
  assert.deepEqual(saves.listSlots(), ["autosave", "campaign"]);
  assert.equal(saves.persistent, true);

  const unavailable = createSaveStore({
    storage: {
      getItem() { throw new Error("blocked"); },
      setItem() { throw new Error("blocked"); },
    },
  });
  unavailable.load("missing");
  assert.equal(unavailable.persistent, false);
  assert.equal(unavailable.lastError.message, "blocked");
  unavailable.save("temporary", { level: 1 });
  assert.deepEqual(unavailable.load("temporary"), { level: 1 });
  assert.deepEqual(unavailable.listSlots(), ["temporary"]);
});

test("state snapshots round-trip as deterministic JSON and reject non-JSON state", () => {
  const first = createStateSnapshot({ z: 2, a: { y: 1, b: [3, 4] } }, { version: 3 });
  const second = createStateSnapshot({ a: { b: [3, 4], y: 1 }, z: 2 }, { version: 3 });
  const serialized = serializeStateSnapshot(first);
  assert.equal(serialized, serializeStateSnapshot(second));
  assert.deepEqual(deserializeStateSnapshot(serialized), first);
  assert.throws(() => createStateSnapshot({ value: undefined }), TypeError);
  assert.throws(() => createStateSnapshot([, 1]), /dense|empty items/);
  const protoKeyState = JSON.parse('{"__proto__":1}');
  const protoSnapshot = createStateSnapshot(protoKeyState);
  assert.equal(Object.hasOwn(protoSnapshot.state, "__proto__"), true);
  assert.equal(protoSnapshot.state.__proto__, 1);
  const circular = {};
  circular.self = circular;
  assert.throws(() => createStateSnapshot(circular), /circular/);
});

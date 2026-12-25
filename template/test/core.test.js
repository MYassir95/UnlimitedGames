import test from "node:test";
import assert from "node:assert/strict";
import { createEventBus } from "../src/core/event-bus.js";
import { createEntityList } from "../src/core/entity-list.js";
import { createGameLoop } from "../src/core/game-loop.js";
import { createInput } from "../src/core/input.js";
import { createSceneManager } from "../src/core/scene-manager.js";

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

test("scene manager exits the old scene before entering the next", () => {
  const calls = [];
  const scenes = createSceneManager();
  scenes.add("first", { exit: () => calls.push("exit") });
  scenes.add("second", { enter: () => calls.push("enter") });
  scenes.change("first");
  scenes.change("second");
  assert.deepEqual(calls, ["exit", "enter"]);
  assert.equal(scenes.activeName, "second");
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

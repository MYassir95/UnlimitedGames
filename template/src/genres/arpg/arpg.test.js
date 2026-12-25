import test from "node:test";
import assert from "node:assert/strict";
import { createEventBus } from "../../core/event-bus.js";
import { createSaveStore } from "../../core/save-store.js";
import { ARPG_INPUT_BINDINGS, createArpgRuntime, createArpgSaveAdapter } from "./index.js";
import { createArpgCamera, createPointerRay, pickGround, pickEntity } from "./index.js";
import { createFixedCamera } from "../../graphics/camera.js";

test("ARPG runtime composes RPG systems on one bus and disposes their listeners", () => {
  const bus = createEventBus();
  const runtime = createArpgRuntime({
    bus,
    ownerId: "hero",
    stats: { base: { attack: 8 } },
    abilities: [{ id: "slash" }],
    progression: { curve: { baseXp: 10, growth: 1 } },
  });
  const changes = [];
  bus.on("rpg:level:up", (event) => changes.push(event));
  runtime.health.register({ id: "enemy", maxHealth: 10 });
  bus.emit("rpg:damage:request", { targetId: "enemy", amount: 10 });
  bus.emit("rpg:xp:gain", { ownerId: "hero", amount: 10, source: "enemy" });
  assert.equal(runtime.stats.get("attack"), 8);
  assert.equal(runtime.health.get("enemy").health, 0);
  assert.equal(runtime.progression.level, 2);
  assert.equal(changes.length, 1);
  runtime.dispose();
  runtime.dispose();
  assert.doesNotThrow(() => bus.emit("rpg:damage:request", { targetId: "enemy", amount: 1 }));
});

test("ARPG defaults cover the common action vocabulary without sharing mutable bindings", () => {
  assert.deepEqual(ARPG_INPUT_BINDINGS.moveUp, ["w", "ArrowUp"]);
  assert.deepEqual(ARPG_INPUT_BINDINGS.attack, [" ", "j"]);
  assert.deepEqual(ARPG_INPUT_BINDINGS.inventory, ["i"]);
  assert.throws(() => ARPG_INPUT_BINDINGS.attack.push("x"), TypeError);
});

test("ARPG save adapter restores present slots and leaves missing slots untouched", () => {
  const store = createSaveStore({ key: "arpg-test", storage: null });
  let state = { position: { x: 2, y: 3 } };
  const saves = createArpgSaveAdapter({
    store,
    slot: "hero",
    capture: () => state,
    restore: (next) => { state = next; },
  });
  assert.equal(saves.load(), false);
  state = { position: { x: 9, y: 7 } };
  saves.save();
  state = { position: { x: 0, y: 0 } };
  assert.equal(saves.load(), true);
  assert.deepEqual(state, { position: { x: 9, y: 7 } });
  assert.equal(saves.remove(), true);
  assert.equal(saves.load(), false);
});

test("ARPG runtime and save adapter reject incomplete setup", () => {
  assert.throws(() => createArpgRuntime({ bus: {} }), /event bus/);
  assert.throws(() => createArpgSaveAdapter({ store: {} }), /save store/);
  assert.throws(() => createArpgSaveAdapter({
    store: { save() {}, load() {} },
    capture() {},
    restore() {},
  }), /save store/);
});

test("3D picking unprojects camera pixels onto the XZ ground plane", () => {
  const camera = createArpgCamera({ smoothing: 0 });
  camera.followImmediately({ x: 4, y: 0, z: -3 });
  const ray = createPointerRay({ x: 400, y: 300, width: 800, height: 600, camera });
  const ground = pickGround(ray);
  assert.ok(Math.abs(ground.x - 4) < 0.001);
  assert.ok(Math.abs(ground.z + 3) < 0.001);
  const right = pickGround(createPointerRay({ x: 600, y: 300, width: 800, height: 600, camera }));
  assert.ok(Math.hypot(right.x - ground.x, right.z - ground.z) > 1);
  assert.throws(() => createPointerRay({ x: 0, y: 0, width: 0, height: 1, camera }), /positive viewport/);
});

test("ground and entity picks respect near/far clipping and closest bounds", () => {
  const camera = createFixedCamera({ position: { x: 0, y: 5, z: 0 }, target: { x: 0, y: 0, z: 0 }, far: 20 });
  const ray = createPointerRay({ x: 50, y: 50, width: 100, height: 100, camera });
  const item = (name, bottom, top) => ({ name, bounds: { min: { x: -1, y: bottom, z: -1 }, max: { x: 1, y: top, z: 1 } } });
  const near = item("near", 2, 3);
  assert.equal(pickEntity(ray, [item("far", 0, 1), near]).entity, near);
  assert.equal(pickEntity(ray, [item("behind", 6, 7)]), null);
  assert.equal(pickEntity(ray, [item("beyond far", -30, -29)]), null);
  assert.ok(Math.abs(pickGround(ray).y) < 1e-8);
  assert.equal(pickGround(ray, 6), null);
  assert.equal(pickGround({ origin: { x: 0, y: 1, z: 0 }, direction: { x: 1, y: 0, z: 0 }, length: 10 }), null);
  assert.throws(() => pickEntity(ray, [{ bounds: {} }]), /bounds/);
});

import test from "node:test";
import assert from "node:assert/strict";
import { createEventBus } from "../../core/event-bus.js";
import { createSaveStore } from "../../core/save-store.js";
import { ARPG_INPUT_BINDINGS, createArpgRuntime, createArpgSaveAdapter } from "./index.js";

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

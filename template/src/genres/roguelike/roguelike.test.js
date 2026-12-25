import test from "node:test";
import assert from "node:assert/strict";
import { createEventBus } from "../../core/event-bus.js";
import { createSaveStore } from "../../core/save-store.js";
import { createSceneManager } from "../../core/scene-manager.js";
import { createMetaProgression } from "../../rpg/progression.js";
import {
  createDailySeed,
  createRewardChoices,
  createRoguelikeRun,
  createShareUrl,
  readSharedSeed,
} from "./index.js";

function makeMemoryStorage() {
  const values = new Map();
  return {
    getItem(key) { return values.get(key) ?? null; },
    setItem(key, value) { values.set(key, value); },
  };
}

test("daily and shareable seeds are stable and round-trip through URLs", () => {
  const date = new Date("2026-12-25T23:59:59-08:00");
  assert.equal(createDailySeed(date), "daily:2026-12-26");
  const url = createShareUrl("https://example.test/game?mode=hard", "seed with spaces");
  assert.equal(url, "https://example.test/game?mode=hard&seed=seed+with+spaces");
  assert.equal(readSharedSeed(new URL(url).search), "seed with spaces");
  assert.equal(readSharedSeed("?mode=hard"), null);
  assert.throws(() => createDailySeed("2026-12-25"), TypeError);
  assert.throws(() => createShareUrl("javascript:alert(1)", "safe-seed"), /HTTP or HTTPS/);
});

test("reward selection is deterministic, unique, and respects the requested count", () => {
  const rewards = [
    { id: "health", label: "More health" },
    { id: "damage", label: "More damage" },
    { id: "speed", label: "More speed" },
    { id: "luck", label: "More luck" },
  ];
  const first = createRewardChoices(rewards, { seed: "run:floor:2", count: 3 });
  assert.deepEqual(first, createRewardChoices(rewards, { seed: "run:floor:2", count: 3 }));
  assert.equal(first.length, 3);
  assert.equal(new Set(first.map(({ id }) => id)).size, 3);
  assert.deepEqual(rewards.map(({ id }) => id), ["health", "damage", "speed", "luck"]);
});

test("runs reproduce floors, persist checkpoints, and restore meta-progression", () => {
  const storage = makeMemoryStorage();
  const saves = createSaveStore({ key: "test-run", storage });
  const bus = createEventBus();
  const meta = createMetaProgression(bus);
  const scenes = createSceneManager();
  let enteredFloor;
  for (const name of ["run", "gameOver", "victory"]) {
    scenes.add(name, {
      enter(context) {
        if (name === "run") enteredFloor = context.floor;
      },
    });
  }
  const options = {
    bus,
    saveStore: saves,
    metaProgression: meta,
    sceneManager: scenes,
    floorOptions: { width: 32, height: 22, generator: "roguelike" },
    maxFloors: 3,
  };
  const run = createRoguelikeRun(options);
  const started = run.start({ seed: "campaign-seed", data: { health: 5 } });
  const originalFloor = run.floor;
  assert.equal(started.status, "active");
  assert.deepEqual(run.floor, originalFloor);
  run.checkpoint({ health: 4, collected: ["potion"] });
  run.advanceFloor();
  assert.equal(run.state.floor, 2);
  assert.equal(run.floor.metadata.seed, "campaign-seed:floor:2");
  assert.deepEqual(run.floor, enteredFloor);
  meta.unlock("charged-strike");
  run.die({ cause: "enemy" });
  assert.equal(run.state.status, "dead");
  assert.equal(meta.getCurrency("shards"), 2);

  const restoredMeta = createMetaProgression(createEventBus());
  const restoredRun = createRoguelikeRun({
    ...options,
    metaProgression: restoredMeta,
    sceneManager: undefined,
  });
  assert.equal(restoredRun.restore().status, "dead");
  assert.deepEqual(restoredRun.state.data, { health: 4, collected: ["potion"] });
  assert.equal(restoredMeta.getCurrency("shards"), 2);
  assert.equal(restoredMeta.isUnlocked("charged-strike"), true);

  const retry = createRoguelikeRun({ ...options, sceneManager: undefined });
  retry.start({ seed: "campaign-seed" });
  assert.deepEqual(retry.floor, originalFloor);
});

test("floor limit produces victory and rejects invalid lifecycle transitions", () => {
  const bus = createEventBus();
  const transitions = [];
  bus.on("roguelike:run:victory", ({ state }) => transitions.push(state.status));
  const run = createRoguelikeRun({ bus, maxFloors: 1 });
  assert.throws(() => run.advanceFloor(), /active run/);
  run.start({ seed: "one-floor" });
  assert.equal(run.advanceFloor().status, "victory");
  assert.deepEqual(transitions, ["victory"]);
  assert.throws(() => run.die(), /active run/);
  assert.throws(() => run.start({ seed: "" }), /non-empty string/);
});

test("run data rejects values that cannot be persisted as JSON", () => {
  const run = createRoguelikeRun();
  assert.throws(() => run.start({ seed: "invalid-data", data: { callback() {} } }), /JSON-compatible/);
  assert.equal(run.state, null);
});

test("failed floor generation and invalid completion data preserve the active run", () => {
  const run = createRoguelikeRun({
    floorGenerator({ floor }) {
      if (floor === 2) throw new Error("floor generation failed");
      return { floor };
    },
  });
  run.start({ seed: "stable" });
  assert.throws(() => run.advanceFloor(), /floor generation failed/);
  assert.equal(run.state.floor, 1);
  assert.deepEqual(run.floor, { floor: 1 });
  assert.throws(() => run.die({ reason: undefined }), /JSON-compatible/);
  assert.equal(run.state.status, "active");
});

# Roguelike genre kit

An optional, dependency-free composition layer for seeded roguelike and roguelite games. It builds on the documented core, procgen, RPG, and UI APIs; it does not change their internals or the template composition root.

```js
import { createSaveStore } from "../../core/save-store.js";
import { createSceneManager } from "../../core/scene-manager.js";
import { createEventBus } from "../../core/event-bus.js";
import { createMetaProgression } from "../../rpg/index.js";
import { createRoguelikeRun, createDailySeed, createShareUrl } from "./index.js";

const bus = createEventBus();
const saves = createSaveStore({ key: "my-game" });
const meta = createMetaProgression(bus);
const scenes = createSceneManager();
// Register "run", "gameOver", and "victory" scenes before creating the run.
const run = createRoguelikeRun({
  bus,
  saveStore: saves,
  metaProgression: meta,
  sceneManager: scenes,
  floorOptions: { width: 48, height: 32, generator: "roguelike" },
  maxFloors: 6,
});

run.start({ seed: "my-shareable-seed" });
const url = createShareUrl(location.href, run.state.seed);
```

## Run lifecycle and persistence

`createRoguelikeRun(options)` owns a JSON-compatible run record with `status`, `seed`, current `floor`, `maxFloors`, game-owned `data`, and final `details`. Its `start()`, `checkpoint(data)`, `advanceFloor()`, `die(details)`, and `win(details)` methods enforce active-run transitions and emit `roguelike:*` events. Floors are regenerated from `<run seed>:floor:<number>`, so a restored run reproduces the same procedural layout. Call `restore()` during startup to restore the saved run and meta-progression.

Pass documented core `saveStore`, RPG `metaProgression`, event `bus`, and optional core `sceneManager` instances. The default scene names are `run`, `gameOver`, and `victory`; override them with `sceneNames`. The controller saves its run to `roguelike:run` and meta-progression to `roguelike:meta` by default. Names are customizable. It awards `floor * metaRewardPerFloor` units of `metaCurrency` when a run ends; set the multiplier to `0` to disable that reward.

`createDailySeed(date)` returns a UTC-date seed such as `daily:2026-12-25`. Use it in `run.start({ daily: true })`. `createShareUrl(baseUrl, seed)` writes the seed to the URL's `seed` query parameter; `readSharedSeed(search)` reads it back.

## Upgrade and reward choices

`createRewardChoices(choices, { seed, count })` selects a deterministic, non-repeating subset of choices. `createChoiceScreen({ uiStack, title, choices, onChoose, onCancel })` displays those choices through the existing accessible UI menu and UI stack. Import `../../ui/ui.css` in the consuming page for the standard controls.

For reward rolls, combat, progression, AI navigation, and drawing, use the public APIs from `rpg/index.js`, `ai/index.js`, and `graphics2d/index.js`. Rhythm hybrids can compose the `rhythm/` APIs alongside this kit; the kit deliberately leaves combat rules, actor state, floor objectives, and presentation to the game.

The small runnable integration example is in [`games/roguelike-example`](../../../../games/roguelike-example/README.md).

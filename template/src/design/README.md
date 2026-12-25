# Design

Owns game configuration, portable level data, player-facing HUD updates, and the recommended scene flow. This module has no dependencies on other role modules.

## Game configuration

`GAME_CONFIG_SCHEMA` describes the complete flat configuration accepted by `createGameConfig(overrides)`:

| Property | Type and rules | Default |
| --- | --- | --- |
| `title` | Non-empty string | Core game title |
| `width`, `height` | Positive finite numbers | Core logical size |
| `targetFps` | Integer from 1 to 240 | Core target frame rate |
| `maxDpr` | Positive number up to 4 | Core DPR cap |
| `renderer` | `"3d"` or `"2d"` | `"3d"` |
| `background` | Non-empty CSS color string | Core background |
| `playerSize`, `targetSize` | Positive finite numbers | `0.7`, `0.9` |
| `targetColor` | Non-empty CSS color string | `#4ade80` |
| `startingHealth`, `startingLives` | Non-negative integer or `null` | `null` (disabled) |
| `timeLimitSeconds` | Non-negative finite number or `null` | `null` (disabled) |
| `targetScore` | Positive integer | `1` |

`createGameConfig` merges overrides with defaults, rejects unknown keys, validates the full result, and returns a frozen object. `validateGameConfig(config)` validates a complete configuration and returns `true`; invalid input throws `TypeError`. `DEMO_CONFIG` remains available with the original demo tuning values.

The demo uses WebGL 3D by default. Setting `renderer: "2d"` selects its top-down Canvas2D view without changing the 3D simulation or collision rules.

## Levels

The JSON-compatible `LEVELS` pack contains three examples: `demo`, `tight-corners`, and `wide-arena`. Each level has an `id`, `title`, 3D `bounds` box, 3D `playerSpawn` point, 3D `target` box, and an array of 2D `targetSpawns` (`x`/`z`). `LEVEL_SCHEMA` describes this shape.

```js
import { createLevelLoader, LEVELS } from "./design/index.js";

const levels = createLevelLoader(LEVELS);
const choices = levels.list();
const firstLevel = levels.load(choices[0].id);
```

`createLevelLoader(levels)` validates a non-empty pack and unique IDs. `list()` returns ID/title summaries; `load(id)` synchronously returns a fresh mutable copy and throws for an unknown ID. `loadLevel(id)` uses the built-in pack. `createDemoLevel(targetSize)` remains compatible with the original demo and returns `{ target }`.

## HUD

`updateHud(element, state)` keeps the existing `#game-title` and `#score` selectors and supports optional `#health`, `#lives`, `#timer`, `#message`, and `#overlay` elements. Optional values are hidden when `null`/`undefined`; overlays and messages are written as text, not HTML. `timer` is seconds and renders as `m:ss`, rounded up to the next whole second. `formatTimer(seconds)` exposes the same formatting.

## Scene flow

`SCENE_IDS` preserves `demo: "demo"` and adds `menu`, `play`, `pause`, `gameOver`, and `win`. `SCENE_TRANSITIONS` defines the allowed navigation; `canTransitionScene(from, to)` checks it. Register scene objects with the core scene manager, then use `createSceneFlow(sceneManager)` to start at the menu and enforce allowed transitions:

```js
const flow = createSceneFlow(sceneManager);
flow.start();
flow.transition(SCENE_IDS.play);
flow.transition(SCENE_IDS.pause);
flow.transition(SCENE_IDS.play);
```

Invalid or out-of-order transitions throw instead of silently changing scenes. `change()` replaces the active stack; use the core scene manager's `push()` / `pop()` methods when a pause or modal scene should retain the game scene underneath.

## Requests to other roles

- **Composition root / demo owner:** to make the menu, pause, game-over, and win scenes visible in the shipped demo, register the corresponding scene objects and opt into `createSceneFlow` in the composition root. The current demo markup can expose the optional HUD selectors above. This design change intentionally does not edit `main.js`, `demo-scene.js`, HTML, or CSS.
- **Gameplay owner:** when gameplay exposes health, lives, timers, or round outcomes through the shared event bus, document stable event names and payloads first; design can then map those signals to the HUD without importing gameplay internals. No new event names or payloads are introduced here.

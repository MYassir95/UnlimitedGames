# Architecture

## Runtime and composition

The template is dependency-free vanilla JavaScript ES modules with WebGL 3D and Canvas2D rendering options. Serve `template/` (or a copied game folder) over HTTP with `python3 -m http.server 8000`; no bundler, install, or compilation step is needed. `src/main.js` is the composition root: it creates core services, role systems, the demo scene, and the fixed-step loop. A copied game should keep its own entry point and assets.

WebGL 1 provides hardware-accelerated 3D without adding a framework or build step. The starter renderer is intentionally small: it draws meshes with lit, unlit, outline or stone materials. Projects that outgrow this small interface can adopt a higher-level 3D library as a deliberate game-specific dependency. Canvas2D provides a separate opt-in rendering API for sprite- and tile-based games.

Core owns browser primitives and lifecycle:

| Core service | Contract |
| --- | --- |
| Game loop | Fixed-step updates in seconds, capped catch-up, render interpolation; `start()` / `stop()`. |
| Scene manager | Register scene objects with optional `enter`, `update`, `render`, and `exit`; replace scenes by name or use `push()` / `pop()` for overlays. |
| Input | Keyboard held/pressed state, configurable actions, timestamped events, gamepad polling, logical pointer coordinates, and per-frame deltas; `endFrame()` clears one-frame state. |
| Asset loader | Cached image, JSON, and audio-byte loading; failures reject. |
| Event bus | `on(name, listener)` returns an unsubscribe function; `emit(name, payload)` notifies a snapshot of listeners. |
| Entity list | Optional `update(seconds)` and `render(renderer, interpolation)` hooks. |
| Saves and snapshots | Caller-controlled, versioned save slots and deterministic JSON-compatible state snapshots. |
| Resize/config | Resize observer updates renderer backing resolution at capped DPR and reports logical dimensions; shared defaults live in `core/config.js`. |

## Role modules

`design/`, `gameplay/`, `physics/`, `vfx/`, `audio/`, `graphics/`, `graphics2d/`, `rpg/`, `ai/`, `procgen/`, `ui/`, `rhythm/`, and `balance/` own their stated responsibilities and document their public exports in a local README. Optional composition kits under `genres/` may compose those public APIs without changing their internals. They do not import another role's internals. The composition root may call documented public APIs to assemble a game. Runtime signals between systems use the injected core event bus; names are namespaced and payloads should be small and documented.

Optional genre kits live in `template/src/genres/` and compose documented module APIs without changing the starter composition root. The roguelike kit combines seeded floor generation and run lifecycle/persistence helpers; game-specific combat, rewards, and presentation remain in the consuming game.

## Composing a game

Choose only the role modules a game needs and assemble them in its entry point. Pass shared core services (event bus, input, assets, save store, and renderer) into documented constructors, translate action-level input or bus events at the composition boundary, and dispose each created service with the game lifecycle. The ARPG genre kit is an opt-in composition helper over core and RPG APIs; it does not change module ownership or make the starter template genre-specific. Keep simulation and game rules independent of rendering; select a renderer in configuration, and let game code define save slots and snapshot contents. This keeps the template genre-agnostic while allowing games to combine modules without role-to-role imports.

The ARPG runtime and action bindings are renderer-independent. Its optional 3D camera and picking helpers use graphics camera matrices; games map the X/Z ground plane to the 2D coordinates expected by AI and RPG geometry. Core input's `pointer.world` remains a 2D contract; use logical screen coordinates for 3D picking.

The optional `src/genres/rhythm/` kit composes the audio song clock and calibration with the rhythm foundation, timestamped input, Canvas2D track renderer, and DOM UI. Games that combine rhythm with ARPG or roguelike systems can import only the kit pieces they need; it is not part of the default demo.

The composition root uses these event contracts:

| Event | Producer and payload | Consumers |
| --- | --- | --- |
| `input:interaction` | Core input: `{ kind, key? }` | Audio context unlock |
| `game:collision` | Demo (physics query results): `{ x, y, z, source, entityId?, points, color }` | Scoring, archetypes, particles, audio |
| `game:pickup` | Gameplay: `{ id, points }` | Scoring, combo, and VFX feedback |
| `game:damage` | Gameplay hazard: `{ amount, source }` | Lives and lose rules |
| `game:lives` / `game:lose` | Gameplay: `{ lives }` / `{ lives: 0, source }` | HUD and game-over scene |
| `game:score` / `game:win` | Gameplay: `{ score }` | Round rules, audio, and win scene |
| `game:score-bonus` / `game:combo` | Gameplay: score bonus or combo state | Scoring/combo systems and optional UI |
| `vfx:emit` / `vfx:shake` | Optional game emitter: particle preset or `{ magnitude, duration }` | Particles and camera |
| `vfx:flash` / `vfx:fade` | Composition root: color, opacity or fade endpoints, and duration | DOM effect overlay |
| `audio:error` | Audio: `{ error, ...details }` | Application diagnostics |
| `graphics:context-lost` / `graphics:context-restored` | Renderer: empty payload | Optional lifecycle UI |

Target collisions include `entityId` and use `points: 0`; the matching pickup emits the actual reward, avoiding duplicate collision scoring. Wall collisions also use zero points. Hazard collisions identify their gameplay entity, so the hazard system emits `game:damage`. A system that subscribes to the bus returns or retains its unsubscribe function and releases listeners during `dispose()`/scene exit.

## Ownership and conventions

- One role folder owns each concern; keep related source and tests within that boundary where practical.
- Add behavior behind a small exported interface, document inputs/outputs and lifecycle, and avoid cross-role imports.
- Pass delta time in seconds; keep simulation in fixed updates and drawing in render functions.
- Use world units for 3D state; graphics owns projection, camera transforms, and viewport/DPR handling.
- Keep balance values in data tables, not scattered through gameplay.
- Surface failed asset loads and invalid setup explicitly; do not silently substitute success-shaped defaults.
- Keep assets and game-specific content in the experiment folder after copying the template.

## Demo wiring

The composition root registers design's menu, play, pause, win, and game-over scenes; the menu is the default and `createGame({ skipMenu: true })` starts play directly. The demo uses the design level loader and HUD, gameplay score/combo/lives/rules and pickup/hazard archetypes, 3D AABB bounds and overlap queries, particles/shake and a DOM flash/fade overlay, and audio feedback. WebGL 3D remains the default; `renderer: "2d"` selects a top-down Canvas2D presentation of the same simulation. The root exposes caller-controlled save/snapshot services and optionally composes rhythm input when supplied a chart. Music is disabled by default and can be enabled with the page's Music button after a user gesture. Press `b` to open the balance panel; valid movement-speed edits apply immediately. Physics results become bus events so gameplay, VFX, and audio remain independent. This is an integration example, not a mandate for later games to share its rules.

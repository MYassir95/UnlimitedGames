# Architecture

## Runtime and composition

The template is dependency-free vanilla JavaScript ES modules and WebGL. Serve `template/` (or a copied game folder) over HTTP with `python3 -m http.server 8000`; no bundler, install, or compilation step is needed. `src/main.js` is the composition root: it creates core services, role systems, the demo scene, and the fixed-step loop. A copied game should keep its own entry point and assets.

WebGL 1 provides hardware-accelerated 3D without adding a framework or build step. The starter renderer intentionally draws only lit boxes; projects that outgrow this small interface can adopt a higher-level 3D library as a deliberate game-specific dependency.

Core owns browser primitives and lifecycle:

| Core service | Contract |
| --- | --- |
| Game loop | Fixed-step updates in seconds, capped catch-up, render interpolation; `start()` / `stop()`. |
| Scene manager | Register scene objects with optional `enter`, `update`, `render`, and `exit`; change active scene by name. |
| Input | Keyboard held/pressed state, logical pointer coordinates, and per-frame mouse/touch deltas; `endFrame()` clears one-frame state. |
| Asset loader | Cached image, JSON, and audio-byte loading; failures reject. |
| Event bus | `on(name, listener)` returns an unsubscribe function; `emit(name, payload)` notifies a snapshot of listeners. |
| Entity list | Optional `update(seconds)` and `render(renderer, interpolation)` hooks. |
| Resize/config | Resize observer updates WebGL backing resolution at capped DPR and reports logical dimensions; shared defaults live in `core/config.js`. |

## Role modules

`design/`, `gameplay/`, `physics/`, `vfx/`, `audio/`, `graphics/`, and `balance/` own their stated responsibilities and document their public exports in a local README. They do not import another role's internals. The composition root may call documented public APIs to assemble a game. Runtime signals between systems use the injected core event bus; names are namespaced and payloads should be small and documented.

The starter events are `input:interaction`, `game:collision`, `game:score`, `game:win`, `vfx:shake`, and `audio:error`. A system that subscribes to the bus returns or retains its unsubscribe function and releases listeners during `dispose()`/scene exit.

## Ownership and conventions

- One role folder owns each concern; keep related source and tests within that boundary where practical.
- Add behavior behind a small exported interface, document inputs/outputs and lifecycle, and avoid cross-role imports.
- Pass delta time in seconds; keep simulation in fixed updates and drawing in render functions.
- Use world units for 3D state; graphics owns projection, camera transforms, and viewport/DPR handling.
- Keep balance values in data tables, not scattered through gameplay.
- Surface failed asset loads and invalid setup explicitly; do not silently substitute success-shaped defaults.
- Keep assets and game-specific content in the experiment folder after copying the template.

## Demo wiring

The demo composition combines design's config/level/HUD, balance tuning, 3D AABB physics, gameplay score/win rules, VFX particles, audio feedback, WebGL box rendering, a third-person camera, and core WASD/mouse input. Physics results are converted into `game:collision` events; gameplay, VFX, and audio react independently. The demo is a small integration example, not a mandate for later games to share its rules.

# Core runtime

The core owns browser plumbing and stable primitives, not game rules or presentation. `main.js` composes it with role modules.

- `createGameLoop({ update, render, fixedStep })` runs fixed updates in seconds, caps catch-up work, then renders with an interpolation factor. Call `start()`/`stop()`.
- `createSceneManager()` registers scene objects (`enter`, `update`, `render`, `exit`) and changes the active scene by name.
- `createInput(canvas, { bus, getSize })` exposes `isDown(key)`, `wasPressed(key)`, and a logical-coordinate pointer including per-frame `deltaX`/`deltaY`; call `endFrame()` and `dispose()`.
- `createAssetLoader()` loads and caches images, JSON, and audio bytes; failures reject.
- `createEventBus()` exposes `on(type, listener) -> unsubscribe`, `emit(type, payload)`, and `clear()`.
- `createEntityList()` manages optional `update(deltaSeconds)` and `render(renderer, alpha)` entity methods.
- `observeCanvasResize(canvas, { onResize, maxDpr })` sets backing resolution and reports logical width/height and DPR; dispose the observer at shutdown.
- `GAME_CONFIG` contains the starter defaults. Browser APIs are touched only when the matching helper is created or called.

Event names are namespaced (`input:interaction`, `game:collision`, `game:score`, `game:win`, `audio:error`). Keep payloads small and document any additions. Input pointer deltas can drive camera look without pointer lock.

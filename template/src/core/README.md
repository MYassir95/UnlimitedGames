# Core runtime

The core owns browser plumbing and stable primitives, not game rules or presentation. `main.js` composes it with role modules.

- `createGameLoop({ update, render, fixedStep })` runs fixed updates in seconds, caps catch-up work, then renders with an interpolation factor. Call `start()`/`stop()`. An exception in either function costs that step or picture, not the loop; each different error is reported once as an uncaught error, or to `onError` if you pass one.
- `createSceneManager()` registers scene objects (`enter`, `update`, `render`, `exit`) and changes the active scene by name. The original `change()` behavior remains and replaces the full stack; `push(name, context, { pauseBelow = true, transition })`, `pop(context, { transition })`, and `replace(name, context, options)` add overlay stacks. Transition can be a duration in seconds or `{ duration, onProgress }`; progress is reported from 0 to 1.
- `createInput(canvas, { bus, getSize, bindings, screenToWorld, getGamepads })` preserves `isDown(key)`, `wasPressed(key)`, and the logical-coordinate `pointer.x` / `pointer.y` / `deltaX` / `deltaY` API. It also exposes timestamped `events`, `isActionDown(action)`, `wasActionPressed(action)`, `setBindings(bindings)`, `bind(action, binding)`, `getBindings()`, gamepad buttons and axes, and screen/world pointer coordinates; call `endFrame()` and `dispose()`.
- `createAssetLoader()` loads and caches images, JSON, and audio bytes; failures reject.
- `createEventBus()` exposes `on(type, listener) -> unsubscribe`, `emit(type, payload)`, and `clear()`.
- `createEntityList({ bus })` manages optional `update(deltaSeconds)` and `render(renderer, alpha)` entity methods, with tags, predicate/tag queries, stable layer-ordered drawing, pooling helpers, and optional `entity:spawn` / `entity:despawn` bus events.
- `createEntityPool(factory, { initialSize, maxSize, reset })` creates a reusable pool. `pool.acquire(...args)` and `pool.release(entity)` can be combined with entity-list `spawn(pool, ...args)` and `despawn(entity, pool)`.
- `createSaveStore({ key, version, storage, migrate })` exposes `save(slot, value)`, `load(slot, fallback)`, `remove(slot)`, `listSlots()`, and `clear()`. A synchronous `migrate(slots, fromVersion, toVersion)` hook upgrades older saves; when localStorage access fails, the store keeps working in memory and exposes `persistent` and `lastError`.
- `createStateSnapshot(state, { version })`, `serializeStateSnapshot(snapshot)`, and `deserializeStateSnapshot(json)` create deterministic JSON snapshots by sorting object keys. Snapshot state must use finite JSON-compatible values, arrays, and plain objects.
- `observeCanvasResize(canvas, { onResize, maxDpr })` sets backing resolution and reports logical width/height and DPR; dispose the observer at shutdown.
- `GAME_CONFIG` contains the starter defaults. Browser APIs are touched only when the matching helper is created or called.

Event names are namespaced (`input:interaction`, `game:collision`, `game:score`, `game:win`, `audio:error`). Keep payloads small and document any additions. Input pointer deltas can drive camera look without pointer lock.

### Input details

Keyboard and pointer records in `input.events` use the originating DOM event's `timeStamp`; `consumeEvents()` copies and clears the pending records. Keys count as released when the window loses focus. `endFrame()` clears one-frame state and polls gamepads. A gamepad's timestamp is the poll time because the Gamepad API does not provide DOM input events. Bindings map action names to keys (matching `KeyboardEvent.key`, with letters in either case), `{ type: "gamepad-button", gamepadIndex, button }`, or `{ type: "gamepad-axis", gamepadIndex, axis, direction, threshold }`. `pointer.x` / `pointer.y` and `pointer.screen` use logical canvas coordinates; `pointer.world` uses the optional `screenToWorld` transform and defaults to an identity mapping.

Entity layers are finite numbers; lower layers render first, with insertion order breaking ties. Tags are metadata owned by the entity list rather than mutations to entity objects. Pool `maxSize` bounds retained inactive objects, not active entities. Entity bus payloads are `{ entity, tags, layer }`.

### Requests to other roles

- **Composition root / demo owner:** use `push()` / `pop()` for pause or modal overlays that should retain the game scene; `change()` remains appropriate for replacing the full scene stack. Pass `{ bus }` to `createEntityList` when lifecycle events are needed. Route action bindings and call `input.endFrame()` each frame to poll gamepads. Choose game-owned slot names and snapshot contents when wiring save/load or replay/rollback flows.
- **Gameplay and design owners:** systems can consume action-level input (`isActionDown` / `wasActionPressed`) and entity tags/queries without importing game-specific code into core. Scene flow's existing `change()` contract is unchanged; overlay-based pause flows should explicitly use the new stack methods.
- **Rhythm-game integration:** consume `input.events` or `consumeEvents()` and use each keyboard/pointer event's `timeStamp` for timing. Core does not provide an audio clock or claim that polled gamepad timestamps have DOM-event precision.

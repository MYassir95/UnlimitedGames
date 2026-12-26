# VFX

Owns transient visual feedback without importing other role internals. All effect systems are driven by the injected core event bus; updates use fixed-step seconds. Each factory returns `dispose()` to unsubscribe and release state.

## Particles

`createParticleSystem(bus, { count = 18, capacity = count * 16, random = Math.random })` listens for:

- `game:collision` with `{ x, y, z?, color? }`, preserving the starter behavior: a `burst` using `count`.
- `vfx:emit` with `{ preset, x, y, z?, color?, count?, direction? }`, where `preset` is `burst`, `trail`, `explosion`, or `pickupSparkle`. The preset count is used unless the event supplies `count`. A trail may include a non-zero `{ x, y, z }` direction to leave particles behind its source.

Particles are drawn as small boxes via `renderer.drawBox(box, color)`. The fixed pool reuses particle state and render bounds; when full, new particles are dropped and counted in `droppedCount`. The system exposes `update(deltaSeconds)`, `render(renderer)`, `size`, `capacity`, and `dispose()`. `PARTICLE_PRESETS` exports the immutable preset tuning.

## Shake and tweens

`createScreenShake(bus, { random })` listens for `vfx:shake` with `{ magnitude, duration }`. Magnitudes add up to a normalized maximum of 1; trauma decays over the longest active duration. It exposes a mutable 3D `offset`, normalized `trauma`, `update(deltaSeconds)`, and `dispose()`.

`EASING` exports `linear`, quadratic, and cubic easing functions. `createTween({ from = 0, to = 1, duration, ease = "linear" })` supports an easing function or a name from `EASING`; it exposes `update(deltaSeconds)`, `value`, `progress`, and `done`.

`createTweenSystem(bus)` listens for `vfx:tween` with `{ id, from?, to?, duration, ease? }`. Starting an existing ID replaces its tween. Call `update(deltaSeconds)` and use `get(id)` to inspect its tween; completion emits `vfx:tween:complete` with `{ id, value }`. It also exposes `size` and `dispose()`.

## Flash and fade

`createFlashFadeSystem(bus)` listens for:

- `vfx:flash` with `{ color?, opacity?, duration, ease? }`. It transitions from `opacity` (default 1) to 0.
- `vfx:fade` with `{ color?, from?, to?, duration, ease? }`. It transitions from the current opacity (or `from`) to `to` (default 1).

Colors must be six-digit hex strings, durations are positive seconds, and opacity is in `[0, 1]`. Both use `easeOutQuad` by default. The system exposes `update(deltaSeconds)`, a read-only-by-convention `state` (`color`, `opacity`, `active`, `mode`), and `dispose()`.

`createDomOverlay(bus, { element })` is an optional event-driven full-screen overlay helper. Attach a DOM element before creating it; it applies the flash/fade events with CSS transitions and restores the element's original inline styles on `dispose()`. The DOM helper accepts named `EASING` values (not custom easing functions). It does not require a per-frame update.

## Soft effects

Smooth, blended alternatives to the box particles for WebGL games. State and drawing are separate: particles and trails only write into a batch, so another renderer needs just a batch with the same `forward`, `begin`, `sprite`, `band` and `flush` members.

- `createSoftBatch(gl, { maxQuads = 256 })` shares the renderer's WebGL context and draws everything in one call. Per frame, after opaque geometry: `begin(viewProjection)`, any number of `sprite(...)` / `band(...)`, then `flush()`. Colours add light by default; `solid: 1` blends normally (dust, smoke). Effects are hidden by nearer geometry but never write depth, and quads beyond `maxQuads` are skipped. It recovers from context loss; call `dispose()` on teardown.
- `defineSoftStyle({ count, speed, spread, life, size, aspect, stretch, gravity, drag, lift, jitter, lead, color, cool, form, opacity, solid })` validates and freezes a look. Pairs are ranges, except `size`, which is start and end. `lead` advances new particles by up to that many seconds, so a frame frozen by hit stop already shows a spray. `cool` is the colour a particle fades to, for sparks that cool into embers. `form` is `"glow"` (default), `"smoke"`, `"chip"` or `"splinter"`; `write` passes its index in `SOFT_FORMS`, a random seed and the age from 0 to 1 as three extra arguments to `sprite`. The WebGL batch here ignores them and draws every form as a soft dot; a batch that knows the scene can shape and light them.
- `createSoftParticles({ capacity = 128, random })` exposes `emit(style, { x, y, z, direction?, count?, scale? })`, `update(deltaSeconds)`, `write(batch)`, `clear()`, `size` and `capacity`. When full, new particles replace the oldest.
- `createSweepTrail({ capacity = 16, life = 0.2, minStep = 0 })` turns a moving edge into a smooth crescent: `push(inner, outer)` each step, `update(deltaSeconds)`, then `write(batch, { color, opacity, tipColor, tipOpacity, tipWidth, lift, head })`. `head` joins it to the edge's interpolated position; `lift` pulls it toward the camera.

## Requests to other roles

- The composition root may instantiate `createFlashFadeSystem(bus)` and call `update(deltaSeconds)` from the fixed-step loop, or mount an overlay element and instantiate `createDomOverlay(bus, { element })`. Dispose the chosen helper during scene/game teardown. The current demo does not mount an overlay or advance the flash/fade state system.

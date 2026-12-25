# VFX

Owns transient visual feedback such as particles, screen shake, and tweens. It does not decide when a game event occurs or own renderer setup.

- `createParticleSystem(bus, { count, random })` listens for `game:collision` (`x`, `y`, optional `z` and `color`), then exposes `update(deltaSeconds)`, `render(renderer)`, `size`, and `dispose()`. It renders small boxes through the graphics interface.
- `createScreenShake(bus, { random })` listens for `vfx:shake` (`magnitude`, `duration`), then exposes a decaying 3D `offset`, `update(deltaSeconds)`, and `dispose()`.
- `createTween({ from, to, duration, ease })` interpolates a scalar and exposes `update(deltaSeconds)`, `value`, and `done`.

Use fixed-step seconds for simulation and render only through the supplied graphics interface. Phase 2 can add independently configurable shake/tween systems driven by bus events.

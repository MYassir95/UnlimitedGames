# Physics

Owns deterministic collision queries and movement constraints; it does not emit gameplay outcomes or render effects.

- `intersectsAABB(a, b)` tests two `{ x, y, width, height }` rectangles (edge contact alone is not overlap).
- `clampAABB(box, bounds)` returns a clamped copy plus `hitX`/`hitY` flags.
- `intersectsAABB3D(a, b)` and `clampAABB3D(box, bounds)` use `{ x, y, z, width, height, depth }` axis-aligned boxes.
- `intersectsCircle(a, b)` tests `{ x, y, radius }` circles.

The composing scene uses query results to emit bus events. Phase 2 can add resolution/movement helpers without coupling this folder to game rules.

# AI

Dependency-free helpers for 2D agent decisions and grid navigation. The module does not import core, gameplay, physics, or other role modules; pass data and callbacks from the game that composes it. Steering and perception use `{ x, y }` coordinates. A* and flow fields use integer grid coordinates `{ x, y }`.

## Public API

- `createStateMachine({ initial, states, context, bus })` runs named states with optional `enter(context, transition)`, `update(context, deltaSeconds)`, and `exit(context, transition)` callbacks. It exposes `current`, `context`, `transition(name, payload)`, `update(deltaSeconds)`, and `dispose()`. Repeating the current state is a no-op.
- Behavior-tree helpers return nodes with `tick(context)`: `createAction(fn)`, `createCondition(fn)`, `createSequence(children)`, `createSelector(children)`, and `createInverter(child)`. Nodes return `BEHAVIOR_STATUS.SUCCESS`, `FAILURE`, or `RUNNING`; sequences and selectors remember the running child and reset after completion.
- Steering returns acceleration-like `{ x, y }` vectors: `seek(agent, target)`, `flee(agent, threat)`, `arrive(agent, target, { slowRadius })`, `separation(agent, neighbors, { desiredDistance })`, and `obstacleAvoidance(agent, obstacles, { lookAhead, clearance })`. An agent has `{ position, velocity?, maxSpeed, maxForce? }`; obstacles are `{ position, radius }`.
- `createWander({ distance, radius, jitter, rng })` returns a stateful `(agent, deltaSeconds) => vector` steering function. Supply an `rng()` returning `[0, 1)` for reproducible decisions; otherwise it defaults to `Math.random`.
- `canSee(observer, target, { range, fieldOfView, isVisible })` checks range, a forward/direction cone (`fieldOfView` is in radians), and an optional visibility callback. `canHear(listener, source, radius)` checks hearing distance.
- `createAggroLeash({ aggroRange, leashRange, bus })` exposes `update(position, targetPosition)`, `aggro`, `target`, and `reset()`. It acquires at `aggroRange` and releases only beyond `leashRange`.
- `findPath(tilemap, start, goal, { isBlocked, diagonal, smooth })` returns an array of grid cells from start through goal, or `null` when no path exists. Blocked/out-of-bounds endpoints also return `null`. Diagonal movement defaults off; blocked corner-cutting is prevented.
- `createPathCache({ maxEntries })` exposes `findPath(tilemap, start, goal, { isBlocked, diagonal, smooth, revision })`, `clear()`, and `size`. It uses an LRU cache. Increment `revision` or call `clear()` after changing map contents used by the callback; the callback function and tilemap object identity are part of each key.
- `createFlowField(tilemap, target, { isBlocked, diagonal })` precomputes travel costs from a shared target and exposes `costAt(x, y)`, `nextStep(x, y)`, and normalized `directionAt(x, y)`. Unreachable or out-of-bounds cells have infinite cost and no next step.
- `ENEMY_BRAIN_CONFIGS` contains the `meleeChaser`, `rangedKiter`, `patroller`, and `bossPhases` data configs. `createEnemyBrain(type, overrides)` returns an independent deep-merged config. `createBossPhaseController({ phases, bus })` selects a phase as health crosses each phase's `healthAtOrBelow` ratio and exposes `update(health, maxHealth)`, `current`, and `reset()`.

Grid navigation accepts the template tilemap contract:

```js
{
  width: 10,
  height: 8,
  tileSize: 32,
  layers: [{ name: "ground", data: [/* width * height tile values */] }],
}
```

Provide `isBlocked(x, y)` for the traversability rule. The AI module intentionally does not infer collision semantics from layer values.

## Events

Stateful helpers accept an optional bus exposing `emit(name, payload)`; there is no core import or implicit subscription. The emitted event contracts are:

| Event | Payload |
| --- | --- |
| `ai:state-changed` | `{ previous, current, payload? }` |
| `ai:aggro:acquired` | `{ position, targetPosition, distance }` |
| `ai:aggro:lost` | `{ position?, targetPosition?, distance?, reason }`, where reason is `leash` or `reset` |
| `ai:boss:phase-changed` | `{ previous, phase, health, maxHealth, healthRatio }`; `previous` is `null` on first update |

Steering, behavior-tree ticks, A*, flow-field queries, and config creation return values and do not emit events.

## Requests to other roles

- **Gameplay:** consume the returned movement vectors and enemy-brain configs; translate combat outcomes into the existing gameplay events rather than coupling AI to gameplay archetypes.
- **Physics:** provide obstacle circles or ray/visibility callbacks for steering avoidance and perception; keep collision queries and movement resolution in physics.
- **Design:** provide validated tilemap dimensions/layers and a stable map revision when caching paths; choose the `isBlocked(x, y)` rule for each game.
- **Composition root:** wire the optional event bus and fixed-step delta if a game needs AI state/aggro/boss-phase events. The template entry point is intentionally not wired by this module.

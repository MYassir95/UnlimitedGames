# Gameplay

Owns player intent, game rules, round outcomes, scoring, and lightweight game entity behavior. It does not own drawing, collision math, sound, or level presentation. Systems receive the core event bus; this folder does not import core or another role.

## Public API

- `getPlayerMovement(input, yaw)` returns a normalized world-space `{ x, z }` intent. Input exposes `isDown(key)`.
- `createPlayerController(bus, { input, getYaw, speed })` exposes `movement` and `update(deltaSeconds)`. It emits `game:player-move` with world-space velocity `{ x, z, deltaSeconds }`; it does not mutate a player body.
- `createScoreSystem(bus)` preserves the starter collision scoring behavior and also scores `game:pickup`, `game:enemy-defeated`, and `game:score-bonus`. It exposes `score`, `reset()`, and `dispose()`.
- `createComboSystem(bus, { windowSeconds, bonusPerStack })` counts positive-point collisions, pickups, and enemy defeats during a rolling time window. It emits `game:combo` and, after the first event in a streak, `game:score-bonus`. Call `update(deltaSeconds)` from the fixed-step update; exposes `count`, `multiplier`, `reset()`, and `dispose()`.
- `createLivesSystem(bus, { lives })` starts with a positive integer number of lives, consumes `game:damage` events, emits `game:lives`, then emits `game:lose` once at zero. `reset(optionalLives)` restores the configured or supplied positive integer.
- `createObjectiveSystem(bus, { target })` tracks `game:objective-complete` events (repeated IDs count once), emits `game:objectives`, and emits `game:objectives-complete` once at the target. An omitted ID counts as an individual completion.
- `createRoundRules(bus, { targetScore, targetObjectives })` emits `game:win` once when both configured thresholds are met. `targetObjectives` defaults to `0`, preserving score-only rounds; it marks itself ended on either `game:win` or `game:lose`. It exposes `ended`, `reset()`, and `dispose()`.
- `createPickup(bus, { id, points })` collects once through `collect()` or when a `game:collision` payload matches its `entityId`; it emits `game:pickup`. Exposes `collected` and `dispose()`.
- `createHazard(bus, { id, damage })` emits `game:damage` through `trigger()` or a matching collision; exposes `dispose()`.
- `createEnemy(bus, { id, health, damage, points })` attacks on a matching collision and takes hits from `game:enemy-hit` or `hit(amount)`. It emits `game:enemy-damaged`, then `game:enemy-defeated` once; exposes `health`, `defeated`, `attack()`, `hit()`, and `dispose()`.

## Event contracts

All events are namespaced. Existing `game:collision` remains the collision input; include `entityId` to activate a matching pickup, hazard, or enemy. Set `points: 0` on collisions with those archetypes when their own reward/damage behavior should be used, avoiding the legacy collision scorer's default one point.

| Event | Payload |
| --- | --- |
| `game:player-move` | `{ x, z, deltaSeconds }` velocity and update interval |
| `game:pickup` | `{ id, points }` |
| `game:damage` | `{ amount, source }` |
| `game:lives` | `{ lives }` |
| `game:lose` | `{ lives: 0, source }` |
| `game:combo` | `{ count, multiplier, remainingSeconds }` |
| `game:score-bonus` | `{ points, source }` |
| `game:objective-complete` | `{ id? }` input to the objective tracker |
| `game:objectives` | `{ completed, target, complete }` |
| `game:objectives-complete` | `{ completed, target }` |
| `game:enemy-hit` | `{ id, amount }` input to an enemy |
| `game:enemy-damaged` | `{ id, health, amount }` |
| `game:enemy-defeated` | `{ id, points }` |
| `game:win` | `{ score }` |

## Requests to other roles

- Collision producers should include the collided entity's `entityId` in `game:collision`; use `points: 0` when the gameplay archetype supplies its own reward. The starter demo and physics role are intentionally unchanged here.
- A HUD may subscribe to `game:lives`, `game:combo`, `game:objectives`, `game:win`, and `game:lose` if a game wants those states displayed.

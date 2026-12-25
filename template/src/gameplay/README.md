# Gameplay

Owns player intent, game rules, round outcomes, and scoring; it must not own drawing, collision math, sound, or level presentation.

- `createScoreSystem(bus)` listens for `game:collision` (payload may include `points`) and emits `game:score`; exposes `score`, `reset()`, and `dispose()`.
- `createRoundRules(bus, { targetScore })` listens for score updates and emits `game:win` once; exposes `ended`, `reset()`, and `dispose()`.
- `getPlayerMovement(input, yaw)` returns a normalized world-space `{ x, z }` movement intent from the documented input interface and camera yaw.

Gameplay signals cross module boundaries only as namespaced event-bus messages. Phase 2 should define player/rule payloads before adding mechanics.

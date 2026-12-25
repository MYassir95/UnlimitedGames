# Balance

Owns data-only tuning tables and deterministic difficulty curves. It must not mutate gameplay state, emit outcomes, or render.

- `DIFFICULTY` is an immutable starter tuning table.
- `getMovementTuning(level)` returns speed and target-score tuning for a positive integer level.

Gameplay/composition reads tuning and passes values through explicit configuration. Phase 2 should add playtest-derived tables here rather than hard-code balance values in systems.

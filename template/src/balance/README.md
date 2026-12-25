# Balance

Owns reusable tuning data, validation, deterministic difficulty helpers, and an optional browser tuning overlay. Balance helpers do not change gameplay state or emit outcomes. The overlay edits its own configuration copy and reports valid changes through a callback.

## Public API

- `DIFFICULTY` and `getMovementTuning(level)` preserve the starter movement and target-score tuning interface.
- `BALANCE_TABLES` is a deeply immutable starting set for player stats, grunt/elite stats, spawn rates (per second), and rewards.
- `BALANCE_SCHEMA` describes the required object shape and numeric constraints. `validateBalanceConfig(config)` returns `{ valid, errors }`, with each error containing a dotted `path` and message.
- `createBalanceConfig(overrides)` returns an editable deep copy with partial overrides applied. It throws `TypeError` when the result is invalid.
- `createDifficultyCurve({ type, from, to, ...options })` returns a function from normalized progress to a tuned value. Supported types are `linear`, `exponential` (`rate` controls growth), `stepped` (`steps` sets the number of intervals), and smoothstep `ease`.
- `simulateDifficultyCurve(curveOptions, { duration, stepSeconds, maxSamples })` returns deterministic `{ time, progress, value }` samples, including the exact endpoint. The default sample limit is 10,000.
- `createAdaptiveDifficulty(options)` accepts observed `{ successRate }` metrics in `update(metrics, deltaSeconds)` and exposes a bounded multiplier through `.value`; `.apply(value)` scales a value and `.reset()` restores neutral tuning. It does not subscribe to events or mutate gameplay state.
- `createBalanceTuningOverlay({ parent, values, toggleKey, onChange })` creates a fixed-position DOM panel, hidden until the `b` key is pressed. Numeric edits are validated immediately; valid changes update the overlay's config and call `onChange(values, changedPath)`. The returned handle provides `getValues()`, `setValues(values)`, `visible`, `element`, and `dispose()`. It is optional and safe to import in headless contexts; only creating it requires a DOM.

Example:

```js
import { createBalanceConfig, createBalanceTuningOverlay } from "../balance/index.js";

const tuning = createBalanceConfig({ player: { movementSpeed: 6 } });
const overlay = createBalanceTuningOverlay({
  values: tuning,
  onChange(nextValues) {
    // Pass nextValues to the game-specific systems that consume tuning.
  },
});

// On game shutdown:
overlay.dispose();
```

## Requests to other roles

- **Composition root (`template/src/main.js`)**: optionally create this overlay, route `onChange` values to the game systems that consume tuning, and call `dispose()` during shutdown. This role does not add events or edit the composition root.

# Rhythm

Owns beat-chart validation, song-time note scheduling, judgement, and replay helpers. This module does not import core or other roles.

## Chart format

Charts are JSON-compatible objects. Beats are zero-based; `offset` is seconds added to every chart event and note time. BPM changes are ordered and the first entry must begin at beat zero.

```js
const chart = {
  bpmMap: [{ beat: 0, bpm: 120 }, { beat: 16, bpm: 150 }],
  offset: 0,
  lanes: ["left", "down", "up", "right"],
  notes: [
    { id: "n1", type: "tap", beat: 1, lane: "left" },
    { id: "n2", type: "hold", beat: 2, endBeat: 4, lane: "down" },
    { id: "n3", type: "slide", beat: 5, endBeat: 6, lane: "up", endLane: "right" },
  ],
  events: [{ beat: 8, type: "section", payload: { name: "chorus" } }],
};
```

`validateChart(chart)` returns `true` or throws for malformed charts. `beatToSeconds(chart, beat)` converts beat positions through the BPM map. `buildChart({ bpm, bpmMap, offset, lanes, patterns, beatsPerStep, events })` builds IDs and beat positions from arrays of pattern steps; a step may be a lane name, an array of simultaneous lane/note descriptors, or `null` for a rest. Long-note descriptors use `type`, `lane`, and `lengthBeats`; slides also use `endLane`.

## Runtime

```js
const rhythm = createRhythmSystem(bus, chart, {
  audio, // createAudioSystem(bus)
  inputMap: { KeyA: "left", KeyS: "down" }, // action -> chart lane; lane names map to themselves by default
  windows: { perfect: 0.045, great: 0.09, good: 0.15, miss: 0.18 },
});

rhythm.update(audio.getSongTime()); // call from the game update loop
rhythm.handleInput({ action: "KeyA", timeStamp: event.timeStamp, type: "down" });
rhythm.snapshot(); // score, combo, maxCombo, hits, misses, accuracy, per-note state
```

Input events must use exactly the contract `{ action, timeStamp, type: 'down'|'up' }`; `timeStamp` is milliseconds in the same time base as `performance.now()`. The rhythm system maps it through `audio.getSongTimeAt()` and applies the persisted calibration offset. Keyboard/button `down` and `up` edges should be forwarded individually; fixed-frame polling is not precise enough for judgement.

`createNoteScheduler(chart, { spawnLeadSeconds, missWindow })` returns notes as they enter the song-time look-ahead, active notes, and expired note IDs from `update(songTime)`. The system exposes its scheduler for render integrations. Judgement windows are seconds and must satisfy `0 <= perfect <= great <= good < miss`; default hit scores are 1000/750/500. Holds score on the head and fail if released early; slides require a matching `down` on `endLane` near `endBeat`.

`createAutoPlayEvents(chart, audio, { now, inputMap })` produces timestamped input events aligned to the audio clock and calibration offset. `createReplayRecorder()` records the same input contract, returns copies with `getEvents()`, rebases timestamps with `rebase({ timeOrigin, speed })`, or schedules them through `replay(handler, options)`. Replay returns a cancellation function; timer functions can be injected for deterministic tests.

`createTestChart({ bpm, lanes, beats })` and the audio module's `audio.createTestSong({ bpm, beats })` provide an asset-free test pair.

## Events

| Event | Payload |
| --- | --- |
| `rhythm:hit` | `{ noteId, lane, judgement, stage, timingError, score, combo, accuracy }`; `timingError` is seconds. |
| `rhythm:miss` | `{ noteId, lane, reason, score, misses, accuracy }`. |
| `rhythm:combo` | `{ combo, maxCombo, score, accuracy }`. |
| `rhythm:event` | `{ type, beat, time, data }` for chart-authored events. |
| `rhythm:end` | Final `{ score, combo, maxCombo, hits, misses, accuracy }`, emitted once after chart completion. |

## Requests to other roles

- **Core input:** expose timestamped `down`/`up` input edges as `{ action, timeStamp, type }`, with `timeStamp` in the `performance.now()` time base. The rhythm module consumes this contract but does not modify core input.
- **Composition root:** pass the shared audio system into `createRhythmSystem`, call `rhythm.update(audio.getSongTime())` during updates, and forward each timestamped input edge to `rhythm.handleInput()`. No composition-root changes are made by this module.

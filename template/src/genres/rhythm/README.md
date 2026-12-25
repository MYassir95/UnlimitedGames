# Rhythm genre kit

An optional browser-game composition layer built over the template's documented `audio/`, `rhythm/`, `graphics2d/`, `ui/`, and timestamped input APIs. It does not change those modules or add dependencies.

```js
import { createAudioSystem } from "../../audio/index.js";
import { createEventBus } from "../../core/event-bus.js";
import { createRhythmGame, loadChart } from "./index.js";
import "./rhythm.css";

const chart = await loadChart("./chart.json");
const bus = createEventBus();
const audio = createAudioSystem(bus);
const game = createRhythmGame({
  canvas: document.querySelector("canvas"),
  overlay: document.querySelector("#overlay"),
  chart,
  audio,
  bus,
});
```

`loadChart(source, { fetchImpl })` accepts a validated chart object or a URL and rejects failed requests and invalid chart data. `createRhythmGame()` renders a note highway and score HUD, forwards keyboard edges with their browser event timestamps, flashes hit/miss lanes, and provides start, pause/resume (`Escape` or `P`), calibration, and results/replay screens. It creates a synthesized click track with `audio.createTestSong()` after the player starts; pass a custom decoded audio buffer as `song` when creating the game to use another track. Generated click tracks use the first chart BPM; provide a matching song when the chart has tempo changes.

`inputMap` maps keyboard `event.code` values to chart lane names; its default maps the first four lanes to `A`, `S`, `K`, and `L`. For other input devices, forward `{ action, timeStamp, type }` edges to the exposed `game.rhythm.handleInput()` using the same `performance.now()` timestamp base. `game.dispose()` removes its own UI, listeners, and bus subscriptions; audio and bus remain owned by the caller.

`createRhythmRenderer(context, chart, options)` can be used without the game UI. `createCalibrationScreen({ audio, bpm, taps, parent, onComplete, onCancel })` returns a disposable screen that uses the audio system's synthesized click track and persists the resulting latency offset. The kit re-exports `createAutoPlayEvents`, `createNoteScheduler`, `createReplayRecorder`, `createRhythmSystem`, and chart validation/conversion helpers from the rhythm foundation.

Serve the repository root over HTTP to run [`games/rhythm-example/`](../../../../games/rhythm-example/). The example has no binary audio assets.

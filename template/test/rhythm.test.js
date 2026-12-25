import test from "node:test";
import assert from "node:assert/strict";
import { createEventBus } from "../src/core/event-bus.js";
import {
  beatToSeconds,
  buildChart,
  createAutoPlayEvents,
  createNoteScheduler,
  createReplayRecorder,
  createRhythmSystem,
  createTestChart,
  validateChart,
} from "../src/rhythm/index.js";

function makeChart(notes, options = {}) {
  return {
    bpmMap: [{ beat: 0, bpm: 120 }],
    offset: 0,
    lanes: ["left", "right"],
    notes,
    ...options,
  };
}

function makeAudio({ calibration = 0 } = {}) {
  return {
    getSongTimeAt(timeStamp) { return timeStamp / 1000; },
    getSongTime() { return 0.2; },
    getLatencyOffset() { return calibration; },
  };
}

test("chart validation and beat conversion support ordered BPM changes", () => {
  const chart = makeChart([], { bpmMap: [{ beat: 0, bpm: 120 }, { beat: 4, bpm: 60 }] });
  assert.equal(validateChart(chart), true);
  assert.equal(beatToSeconds(chart, 6), 4);
  assert.throws(() => validateChart({ ...chart, bpmMap: [{ beat: 1, bpm: 120 }] }), /start at beat zero/);
  assert.throws(() => validateChart(makeChart([{ id: "x", type: "hold", beat: 1, lane: "left", endBeat: 1 }])), /end after/);
});

test("pattern builder creates taps and long notes with stable IDs and timing", () => {
  const chart = buildChart({
    bpm: 120,
    lanes: ["left", "right"],
    beatsPerStep: 0.5,
    patterns: [
      ["left", null, { lane: "right", type: "hold", lengthBeats: 2 }],
      ["left"],
    ],
  });
  assert.deepEqual(chart.notes.map(({ id, type, beat, endBeat }) => ({ id, type, beat, endBeat })), [
    { id: "note-1", type: "tap", beat: 0, endBeat: undefined },
    { id: "note-2", type: "hold", beat: 1, endBeat: 3 },
    { id: "note-3", type: "tap", beat: 1.5, endBeat: undefined },
  ]);
  assert.equal(createTestChart({ beats: 4 }).notes.length, 4);
});

test("note scheduler spawns by song-time look-ahead and expires missed notes", () => {
  const scheduler = createNoteScheduler(makeChart([
    { id: "tap", type: "tap", beat: 2, lane: "left" },
  ]), { spawnLeadSeconds: 0.75 });
  assert.equal(scheduler.update(0.3).spawned.length, 1);
  assert.equal(scheduler.update(1.18).expired.length, 0);
  assert.deepEqual(scheduler.update(1.19).expired, ["tap"]);
  scheduler.reset();
  assert.equal(scheduler.update(0.3).spawned.length, 1);
});

test("timestamped inputs use calibrated audio time and emit hit, combo, and end events", () => {
  const bus = createEventBus();
  const events = [];
  for (const name of ["rhythm:hit", "rhythm:miss", "rhythm:combo", "rhythm:end"]) {
    bus.on(name, (payload) => events.push({ name, payload }));
  }
  const chart = makeChart([{ id: "tap", type: "tap", beat: 1, lane: "left" }]);
  const rhythm = createRhythmSystem(bus, chart, { audio: makeAudio({ calibration: 50 }) });

  assert.deepEqual(rhythm.handleInput({ action: "left", timeStamp: 550, type: "down" }), {
    noteId: "tap",
    judgement: "perfect",
  });
  assert.equal(rhythm.snapshot().score, 1000);
  assert.equal(rhythm.snapshot().accuracy, 1);
  assert.equal(rhythm.update(0.69).ended, true);
  assert.deepEqual(events.map(({ name }) => name), ["rhythm:hit", "rhythm:combo", "rhythm:end"]);
});

test("custom judgement windows and action mappings classify input", () => {
  const bus = createEventBus();
  let hit;
  bus.on("rhythm:hit", (payload) => { hit = payload; });
  const rhythm = createRhythmSystem(bus, makeChart([
    { id: "tap", type: "tap", beat: 1, lane: "left" },
  ]), {
    audio: makeAudio(),
    inputMap: { KeyA: "left" },
    windows: { perfect: 0.01, great: 0.03, good: 0.05, miss: 0.1 },
  });
  assert.equal(rhythm.handleInput({ action: "KeyA", timeStamp: 540, type: "down" }).judgement, "good");
  assert.equal(hit.judgement, "good");
  assert.equal(rhythm.snapshot().score, 500);
  assert.equal(rhythm.snapshot().accuracy, 0.5);
});

test("hold and slide notes require their end conditions and broken holds miss", () => {
  const holdBus = createEventBus();
  const hold = createRhythmSystem(holdBus, makeChart([
    { id: "hold", type: "hold", beat: 1, endBeat: 2, lane: "left" },
  ]), { audio: makeAudio() });
  hold.handleInput({ action: "left", timeStamp: 500, type: "down" });
  assert.equal(hold.snapshot().notes[0].state, "holding");
  hold.handleInput({ action: "left", timeStamp: 600, type: "up" });
  assert.equal(hold.snapshot().notes[0].state, "missed");
  assert.equal(hold.snapshot().score, 0);

  const slide = createRhythmSystem(createEventBus(), makeChart([
    { id: "slide", type: "slide", beat: 1, endBeat: 2, lane: "left", endLane: "right" },
  ]), { audio: makeAudio() });
  slide.handleInput({ action: "left", timeStamp: 500, type: "down" });
  assert.equal(slide.snapshot().notes[0].state, "sliding");
  slide.handleInput({ action: "right", timeStamp: 1000, type: "down" });
  assert.equal(slide.snapshot().notes[0].state, "complete");
});

test("replay recordings can be rebased and autoplay generates calibrated lane events", () => {
  const recorder = createReplayRecorder();
  recorder.record({ action: "left", type: "down", timeStamp: 120 });
  recorder.record({ action: "left", type: "up", timeStamp: 220 });
  assert.deepEqual(recorder.rebase({ timeOrigin: 1000 }), [
    { action: "left", type: "down", timeStamp: 1000 },
    { action: "left", type: "up", timeStamp: 1100 },
  ]);
  const timers = [];
  const played = [];
  const cancelReplay = recorder.replay((event) => played.push(event), {
    timeOrigin: 1000,
    now: () => 1000,
    setTimer(callback, delay) {
      const timer = { callback, delay };
      timers.push(timer);
      return timer;
    },
    clearTimer(timer) { timer.cancelled = true; },
  });
  assert.deepEqual(timers.map(({ delay }) => delay), [0, 100]);
  timers.forEach(({ callback }) => callback());
  assert.deepEqual(played, recorder.rebase({ timeOrigin: 1000 }));
  cancelReplay();

  const chart = makeChart([{ id: "tap", type: "tap", beat: 1, lane: "left" }]);
  const autoplay = createAutoPlayEvents(chart, makeAudio({ calibration: 50 }), {
    now: 200,
    inputMap: { KeyA: "left" },
  });
  assert.deepEqual(autoplay, [{ action: "KeyA", type: "down", timeStamp: 550 }]);
});

test("chart events are emitted once at their song time and input is validated", () => {
  const bus = createEventBus();
  const chartEvents = [];
  bus.on("rhythm:event", (payload) => chartEvents.push(payload));
  const chart = makeChart([], { events: [{ beat: 1, type: "camera", payload: { zoom: 2 } }] });
  const rhythm = createRhythmSystem(bus, chart, { audio: makeAudio() });
  rhythm.update(0.5);
  rhythm.update(0.6);
  assert.equal(chartEvents.length, 1);
  assert.deepEqual(chartEvents[0].data, { zoom: 2 });
  assert.throws(() => rhythm.handleInput({ action: "left", timeStamp: NaN, type: "down" }), /Input event/);
});

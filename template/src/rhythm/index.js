const NOTE_TYPES = new Set(["tap", "hold", "slide"]);
const DEFAULT_WINDOWS = Object.freeze({ perfect: 0.045, great: 0.09, good: 0.15, miss: 0.18 });
const DEFAULT_SCORES = Object.freeze({ perfect: 1000, great: 750, good: 500 });
const TIME_EPSILON = 1e-9;

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function validateWindows(windows) {
  const merged = { ...DEFAULT_WINDOWS, ...windows };
  if (Object.values(merged).some((value) => !Number.isFinite(value) || value < 0)
    || merged.perfect > merged.great || merged.great > merged.good || merged.good >= merged.miss) {
    throw new RangeError("Judgement windows must satisfy 0 <= perfect <= great <= good < miss");
  }
  return merged;
}

export function validateChart(chart) {
  if (!isRecord(chart)) throw new TypeError("Chart must be an object");
  if (!Array.isArray(chart.bpmMap) || chart.bpmMap.length === 0) {
    throw new TypeError("Chart bpmMap must contain a BPM entry at beat zero");
  }
  let previousBeat = -1;
  for (const [index, entry] of chart.bpmMap.entries()) {
    if (!isRecord(entry) || !Number.isFinite(entry.beat) || entry.beat < 0
      || !Number.isFinite(entry.bpm) || entry.bpm <= 0 || entry.beat <= previousBeat
      || (index === 0 && entry.beat !== 0)) {
      throw new RangeError("Chart BPM entries must be positive, ordered, and start at beat zero");
    }
    previousBeat = entry.beat;
  }
  if (!Array.isArray(chart.lanes) || chart.lanes.length === 0
    || chart.lanes.some((lane) => typeof lane !== "string" || lane.length === 0)
    || new Set(chart.lanes).size !== chart.lanes.length) {
    throw new TypeError("Chart lanes must be a non-empty array of unique lane names");
  }
  if (chart.offset !== undefined && (!Number.isFinite(chart.offset))) {
    throw new TypeError("Chart offset must be a finite number of seconds");
  }
  if (!Array.isArray(chart.notes)) throw new TypeError("Chart notes must be an array");
  const ids = new Set();
  for (const note of chart.notes) {
    if (!isRecord(note) || typeof note.id !== "string" || note.id.length === 0 || ids.has(note.id)) {
      throw new TypeError("Each chart note must have a unique non-empty id");
    }
    ids.add(note.id);
    if (!NOTE_TYPES.has(note.type) || !Number.isFinite(note.beat) || note.beat < 0
      || !chart.lanes.includes(note.lane)) {
      throw new RangeError(`Invalid note "${note.id}"`);
    }
    if (note.type !== "tap" && (!Number.isFinite(note.endBeat) || note.endBeat <= note.beat)) {
      throw new RangeError(`Long note "${note.id}" must end after its start beat`);
    }
    if (note.type === "slide" && !chart.lanes.includes(note.endLane)) {
      throw new RangeError(`Slide note "${note.id}" must have an endLane in chart lanes`);
    }
  }
  if (chart.events !== undefined && (!Array.isArray(chart.events)
    || chart.events.some((event) => !isRecord(event) || !Number.isFinite(event.beat) || event.beat < 0
      || typeof event.type !== "string" || event.type.length === 0))) {
    throw new TypeError("Chart events must contain a non-negative beat and non-empty type");
  }
  return true;
}

function normalizeChart(chart) {
  validateChart(chart);
  return {
    ...chart,
    offset: chart.offset ?? 0,
    bpmMap: chart.bpmMap.map((entry) => ({ ...entry })),
    lanes: [...chart.lanes],
    notes: chart.notes.map((note) => ({ ...note })),
    events: (chart.events ?? []).map((event) => ({ ...event })),
  };
}

function beatSeconds(chart, beat) {
  let elapsed = 0;
  let segmentBeat = 0;
  let bpm = chart.bpmMap[0].bpm;
  for (let index = 1; index < chart.bpmMap.length && chart.bpmMap[index].beat < beat; index += 1) {
    const change = chart.bpmMap[index];
    elapsed += (change.beat - segmentBeat) * 60 / bpm;
    segmentBeat = change.beat;
    bpm = change.bpm;
  }
  return elapsed + (beat - segmentBeat) * 60 / bpm;
}

export function beatToSeconds(chart, beat) {
  if (!Number.isFinite(beat) || beat < 0) throw new RangeError("Beat must be a finite non-negative number");
  return beatSeconds(normalizeChart(chart), beat);
}

export function buildChart({
  bpm = 120,
  bpmMap = [{ beat: 0, bpm }],
  offset = 0,
  lanes,
  patterns = [],
  pattern,
  beatsPerStep = 1,
  events = [],
} = {}) {
  if (!Array.isArray(lanes) || lanes.length === 0) throw new TypeError("Chart builder requires lanes");
  if (!Number.isFinite(beatsPerStep) || beatsPerStep <= 0) {
    throw new RangeError("beatsPerStep must be a finite positive number");
  }
  const patternList = pattern === undefined ? patterns : [pattern];
  if (!Array.isArray(patternList) || patternList.some((sequence) => !Array.isArray(sequence))) {
    throw new TypeError("patterns must be an array of step arrays");
  }
  const notes = [];
  let stepIndex = 0;
  for (const sequence of patternList) {
    for (const step of sequence) {
      if (step !== null && step !== undefined && step !== false) {
        const descriptors = Array.isArray(step) ? step : [step];
        for (const descriptor of descriptors) {
          const note = typeof descriptor === "string" ? { lane: descriptor } : descriptor;
          if (!isRecord(note)) throw new TypeError("Pattern steps must be lane names or note descriptors");
          const beat = stepIndex * beatsPerStep;
          const type = note.type ?? "tap";
          const built = { id: note.id ?? `note-${notes.length + 1}`, type, beat, lane: note.lane };
          if (type !== "tap") {
            const length = note.lengthBeats ?? beatsPerStep;
            built.endBeat = note.endBeat ?? beat + length;
          }
          if (type === "slide") built.endLane = note.endLane;
          notes.push(built);
        }
      }
      stepIndex += 1;
    }
  }
  const chart = { bpmMap, offset, lanes, notes, events };
  validateChart(chart);
  return chart;
}

export function createNoteScheduler(chart, { spawnLeadSeconds = 2, missWindow = DEFAULT_WINDOWS.miss } = {}) {
  const normalized = normalizeChart(chart);
  if (!Number.isFinite(spawnLeadSeconds) || spawnLeadSeconds < 0
    || !Number.isFinite(missWindow) || missWindow < 0) {
    throw new RangeError("Scheduler lead and miss window must be finite non-negative seconds");
  }
  const noteTimes = normalized.notes.map((note) => ({
    note,
    time: normalized.offset + beatSeconds(normalized, note.beat),
    endTime: note.type === "tap" ? null : normalized.offset + beatSeconds(normalized, note.endBeat),
  }));
  const spawnedIds = new Set();
  const expiredIds = new Set();
  const active = new Map();

  return {
    update(songTime) {
      if (!Number.isFinite(songTime)) throw new TypeError("Song time must be finite seconds");
      const spawned = [];
      const expired = [];
      for (const item of noteTimes) {
        const { note, time, endTime } = item;
        if (expiredIds.has(note.id)) continue;
        if (songTime > time + missWindow + TIME_EPSILON) {
          expiredIds.add(note.id);
          active.delete(note.id);
          expired.push(note.id);
        } else if (!spawnedIds.has(note.id) && time <= songTime + spawnLeadSeconds + TIME_EPSILON) {
          spawnedIds.add(note.id);
          active.set(note.id, { ...note, time, endTime });
          spawned.push(active.get(note.id));
        }
      }
      return { spawned, expired, active: [...active.values()] };
    },
    reset() {
      spawnedIds.clear();
      expiredIds.clear();
      active.clear();
    },
    dismiss(noteId) {
      active.delete(noteId);
      expiredIds.add(noteId);
    },
    get active() {
      return [...active.values()];
    },
  };
}

export function createReplayRecorder() {
  const events = [];
  function validateInputEvent(event) {
    if (!isRecord(event) || typeof event.action !== "string" || event.action.length === 0
      || !Number.isFinite(event.timeStamp) || !["down", "up"].includes(event.type)) {
      throw new TypeError("Input event must be { action, timeStamp, type: 'down'|'up' }");
    }
  }
  function rebaseEvents({ timeOrigin, speed = 1 } = {}) {
    if (!Number.isFinite(timeOrigin) || !Number.isFinite(speed) || speed <= 0) {
      throw new RangeError("Replay requires a finite timeOrigin and positive speed");
    }
    const firstTime = events.length ? events[0].timeStamp : 0;
    return events.map((event) => ({
      ...event,
      timeStamp: timeOrigin + (event.timeStamp - firstTime) / speed,
    }));
  }
  return {
    record(event) {
      validateInputEvent(event);
      events.push({ action: event.action, timeStamp: event.timeStamp, type: event.type });
      return events.length;
    },
    getEvents() {
      return events.map((event) => ({ ...event }));
    },
    rebase: rebaseEvents,
    replay(handler, {
      timeOrigin = globalThis.performance?.now?.(),
      speed = 1,
      now = () => globalThis.performance?.now?.(),
      setTimer = globalThis.setTimeout,
      clearTimer = globalThis.clearTimeout,
    } = {}) {
      if (typeof handler !== "function" || typeof now !== "function"
        || typeof setTimer !== "function" || typeof clearTimer !== "function") {
        throw new TypeError("Replay requires a handler and timer functions");
      }
      const rebased = rebaseEvents({ timeOrigin, speed });
      const timers = rebased.map((event) => setTimer(
        () => handler(event),
        Math.max(0, event.timeStamp - now()),
      ));
      return () => timers.forEach((timer) => clearTimer(timer));
    },
    clear() {
      events.length = 0;
    },
  };
}

export function createAutoPlayEvents(chart, audio, { now = globalThis.performance?.now?.(), inputMap = {} } = {}) {
  const normalized = normalizeChart(chart);
  if (!audio || typeof audio.getSongTimeAt !== "function" || typeof audio.getSongTime !== "function"
    || typeof audio.getLatencyOffset !== "function" || !Number.isFinite(now)) {
    throw new TypeError("Auto-play requires an audio clock and a performance.now() timestamp");
  }
  const songNow = audio.getSongTimeAt(now);
  const calibratedOffset = audio.getLatencyOffset() / 1000;
  const actionForLane = (lane) => Object.entries(inputMap).find(([, mappedLane]) => mappedLane === lane)?.[0] ?? lane;
  const generated = [];
  const push = (note, lane, type, time) => generated.push({
    action: actionForLane(lane),
    type,
    timeStamp: now + (time + calibratedOffset - songNow) * 1000,
  });

  for (const note of normalized.notes) {
    const start = normalized.offset + beatSeconds(normalized, note.beat);
    push(note, note.lane, "down", start);
    if (note.type === "hold") push(note, note.lane, "up", normalized.offset + beatSeconds(normalized, note.endBeat));
    if (note.type === "slide") push(note, note.endLane, "down", normalized.offset + beatSeconds(normalized, note.endBeat));
  }
  return generated.sort((a, b) => a.timeStamp - b.timeStamp);
}

export function createTestChart({ bpm = 120, lanes = ["left", "right"], beats = 8 } = {}) {
  if (!Number.isInteger(beats) || beats <= 0) throw new RangeError("Test chart beats must be a positive integer");
  const pattern = Array.from({ length: beats }, (_, index) => lanes[index % lanes.length]);
  return buildChart({ bpm, lanes, pattern });
}

export function createRhythmSystem(bus, chart, {
  audio,
  windows = {},
  scores = {},
  inputMap = {},
  spawnLeadSeconds = 2,
  recorder = null,
} = {}) {
  if (!bus || typeof bus.emit !== "function") throw new TypeError("Rhythm system requires an event bus");
  if (!audio || typeof audio.getSongTimeAt !== "function" || typeof audio.getLatencyOffset !== "function") {
    throw new TypeError("Rhythm system requires an audio clock with getSongTimeAt and getLatencyOffset");
  }
  const normalized = normalizeChart(chart);
  const judgementWindows = validateWindows(windows);
  const scoreValues = { ...DEFAULT_SCORES, ...scores };
  if (Object.values(scoreValues).some((value) => !Number.isFinite(value) || value < 0 || value > 1000)
    || scoreValues.perfect < scoreValues.great || scoreValues.great < scoreValues.good) {
    throw new RangeError("Scores must satisfy 1000 >= perfect >= great >= good >= 0");
  }
  const lanesByAction = Object.fromEntries(normalized.lanes.map((lane) => [lane, lane]));
  for (const [action, lane] of Object.entries(inputMap)) {
    if (typeof action !== "string" || action.length === 0 || !normalized.lanes.includes(lane)) {
      throw new RangeError(`Invalid input mapping for action "${action}"`);
    }
    lanesByAction[action] = lane;
  }
  const scheduler = createNoteScheduler(normalized, { spawnLeadSeconds, missWindow: judgementWindows.miss });
  const noteStates = new Map(normalized.notes.map((note) => [note.id, "pending"]));
  const noteScores = new Map();
  const chartEvents = normalized.events
    .map((event) => ({ event, time: normalized.offset + beatSeconds(normalized, event.beat) }))
    .sort((a, b) => a.time - b.time);
  const endTime = Math.max(
    0,
    ...normalized.notes.map((note) => normalized.offset + beatSeconds(normalized, note.type === "tap" ? note.beat : note.endBeat)),
    ...chartEvents.map(({ time }) => time),
  );
  let eventIndex = 0;
  let score = 0;
  let combo = 0;
  let maxCombo = 0;
  let hits = 0;
  let misses = 0;
  let ended = false;

  function getAccuracy() {
    const maxScore = normalized.notes.length * 1000;
    return maxScore === 0 ? 1 : score / maxScore;
  }

  function emitCombo() {
    bus.emit("rhythm:combo", { combo, maxCombo, score, accuracy: getAccuracy() });
  }

  function missNote(note, reason = "timing") {
    const state = noteStates.get(note.id);
    if (state === "missed" || state === "complete") return;
    const previousScore = noteScores.get(note.id) ?? 0;
    score -= previousScore;
    noteScores.delete(note.id);
    noteStates.set(note.id, "missed");
    scheduler.dismiss(note.id);
    misses += 1;
    combo = 0;
    bus.emit("rhythm:miss", { noteId: note.id, lane: note.lane, reason, score, misses, accuracy: getAccuracy() });
    emitCombo();
  }

  function classify(error) {
    const absolute = Math.abs(error);
    if (absolute <= judgementWindows.perfect + TIME_EPSILON) return "perfect";
    if (absolute <= judgementWindows.great + TIME_EPSILON) return "great";
    if (absolute <= judgementWindows.good + TIME_EPSILON) return "good";
    return null;
  }

  function registerHit(note, timingError, stage = "head") {
    const judgement = classify(timingError);
    if (!judgement) return false;
    if (stage === "head") {
      const points = scoreValues[judgement];
      noteScores.set(note.id, points);
      score += points;
      combo += 1;
      maxCombo = Math.max(maxCombo, combo);
      hits += 1;
    }
    bus.emit("rhythm:hit", {
      noteId: note.id, lane: note.lane, judgement, stage, timingError,
      score, combo, accuracy: getAccuracy(),
    });
    if (stage === "head") emitCombo();
    return true;
  }

  function update(songTime) {
    if (!Number.isFinite(songTime)) throw new TypeError("Song time must be finite seconds");
    const scheduled = scheduler.update(songTime);
    const firedEvents = [];
    while (eventIndex < chartEvents.length && chartEvents[eventIndex].time <= songTime) {
      const { event, time } = chartEvents[eventIndex];
      const payload = { type: event.type, beat: event.beat, time, data: event.payload };
      firedEvents.push(payload);
      bus.emit("rhythm:event", payload);
      eventIndex += 1;
    }
    for (const note of normalized.notes) {
      const state = noteStates.get(note.id);
      const noteTime = normalized.offset + beatSeconds(normalized, note.beat);
      const noteEndTime = note.type === "tap" ? noteTime : normalized.offset + beatSeconds(normalized, note.endBeat);
      if (state === "pending" && songTime > noteTime + judgementWindows.miss + TIME_EPSILON) missNote(note, "late");
      else if (state === "holding" && songTime + TIME_EPSILON >= noteEndTime) {
        noteStates.set(note.id, "complete");
        scheduler.dismiss(note.id);
      }
      else if (state === "sliding" && songTime > noteEndTime + judgementWindows.miss + TIME_EPSILON) missNote(note, "slide-end");
    }
    if (!ended && songTime + TIME_EPSILON >= endTime + judgementWindows.miss
      && [...noteStates.values()].every((state) => state === "complete" || state === "missed")) {
      ended = true;
      bus.emit("rhythm:end", { score, combo, maxCombo, hits, misses, accuracy: getAccuracy() });
    }
    return { ...scheduled, firedEvents, score, combo, maxCombo, hits, misses, accuracy: getAccuracy(), ended };
  }

  function handleInput(event) {
    if (!isRecord(event) || typeof event.action !== "string" || !Number.isFinite(event.timeStamp)
      || !["down", "up"].includes(event.type)) {
      throw new TypeError("Input event must be { action, timeStamp, type: 'down'|'up' }");
    }
    if (recorder) recorder.record(event);
    const lane = lanesByAction[event.action];
    if (!lane) return false;
    const inputSongTime = audio.getSongTimeAt(event.timeStamp) - audio.getLatencyOffset() / 1000;
    update(inputSongTime);

    if (event.type === "down") {
      for (const note of normalized.notes) {
        if (noteStates.get(note.id) !== "sliding" || note.endLane !== lane) continue;
        const endTime = normalized.offset + beatSeconds(normalized, note.endBeat);
        if (registerHit(note, inputSongTime - endTime, "slide-end")) {
          noteStates.set(note.id, "complete");
          scheduler.dismiss(note.id);
          return { noteId: note.id, stage: "slide-end" };
        }
      }
      const candidates = normalized.notes
        .filter((note) => noteStates.get(note.id) === "pending" && note.lane === lane)
        .map((note) => ({ note, time: normalized.offset + beatSeconds(normalized, note.beat) }))
        .sort((a, b) => Math.abs(inputSongTime - a.time) - Math.abs(inputSongTime - b.time));
      const candidate = candidates.find(({ time }) => Math.abs(inputSongTime - time) <= judgementWindows.good);
      if (!candidate || !registerHit(candidate.note, inputSongTime - candidate.time)) return false;
      noteStates.set(candidate.note.id, candidate.note.type === "hold" ? "holding"
        : candidate.note.type === "slide" ? "sliding" : "complete");
      if (candidate.note.type === "tap") scheduler.dismiss(candidate.note.id);
      return { noteId: candidate.note.id, judgement: classify(inputSongTime - candidate.time) };
    }

    const held = normalized.notes.find((note) => noteStates.get(note.id) === "holding" && note.lane === lane);
    if (!held) return false;
    const endTime = normalized.offset + beatSeconds(normalized, held.endBeat);
    if (inputSongTime < endTime - judgementWindows.good - TIME_EPSILON) missNote(held, "hold-release");
    else if (inputSongTime <= endTime + judgementWindows.miss + TIME_EPSILON) {
      noteStates.set(held.id, "complete");
      scheduler.dismiss(held.id);
    }
    return { noteId: held.id, released: true };
  }

  function snapshot() {
    return {
      score, combo, maxCombo, hits, misses, accuracy: getAccuracy(), ended,
      notes: normalized.notes.map((note) => ({ ...note, state: noteStates.get(note.id) })),
    };
  }

  return {
    update,
    handleInput,
    snapshot,
    reset() {
      scheduler.reset();
      for (const note of normalized.notes) noteStates.set(note.id, "pending");
      noteScores.clear();
      eventIndex = 0;
      score = 0;
      combo = 0;
      maxCombo = 0;
      hits = 0;
      misses = 0;
      ended = false;
      return snapshot();
    },
    get scheduler() {
      return scheduler;
    },
  };
}

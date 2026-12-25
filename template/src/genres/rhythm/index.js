import {
  beatToSeconds,
  createAutoPlayEvents,
  createNoteScheduler,
  createReplayRecorder,
  createRhythmSystem,
  validateChart,
} from "../../rhythm/index.js";
import { createRhythmTrack, drawRhythmTrack } from "../../graphics2d/index.js";
import { createButton, createUiStack } from "../../ui/index.js";

const DEFAULT_KEYS = ["KeyA", "KeyS", "KeyK", "KeyL"];
const HIT_FLASH = "rgba(34, 197, 94, 0.24)";
const MISS_FLASH = "rgba(244, 63, 94, 0.3)";

export async function loadChart(source, { fetchImpl = globalThis.fetch } = {}) {
  let chart = source;
  if (typeof source === "string" || source instanceof URL) {
    if (typeof fetchImpl !== "function") throw new Error("Chart loading requires fetch()");
    const response = await fetchImpl(source);
    if (!response.ok) throw new Error(`Chart request failed with HTTP ${response.status}`);
    chart = await response.json();
  }
  validateChart(chart);
  return chart;
}

export function createRhythmRenderer(context, chart, {
  x = 0,
  y = 0,
  width,
  height,
  hitLineY,
  laneColors,
  noteHeight = 18,
  now = () => globalThis.performance?.now?.() ?? 0,
} = {}) {
  validateChart(chart);
  if (!context || typeof context.fillRect !== "function") {
    throw new TypeError("Rhythm renderer requires a Canvas2D context");
  }
  const resolvedHitLineY = hitLineY ?? y + height * 0.82;
  const trackOptions = {
    x,
    y,
    width,
    height,
    laneCount: chart.lanes.length,
    hitLineY: resolvedHitLineY,
    noteHeight,
  };
  if (laneColors !== undefined) trackOptions.laneColors = laneColors;
  const track = createRhythmTrack(trackOptions);
  const laneIndices = new Map(chart.lanes.map((lane, index) => [lane, index]));
  const flashes = new Map();

  return {
    draw({ notes = [], currentTime = 0, travelTime = 2 } = {}) {
      const drawn = drawRhythmTrack(context, track, {
        notes: notes.map((note) => {
          const lane = laneIndices.get(note.lane);
          if (lane === undefined) throw new RangeError(`Unknown rhythm lane "${note.lane}"`);
          return { lane, time: note.time, color: note.color };
        }),
        currentTime,
        travelTime,
      });
      const timestamp = now();
      const laneWidth = width / chart.lanes.length;
      context.save();
      try {
        for (const [lane, flash] of flashes) {
          if (flash.until <= timestamp) {
            flashes.delete(lane);
            continue;
          }
          context.fillStyle = flash.kind === "hit" ? HIT_FLASH : MISS_FLASH;
          context.fillRect(x + laneIndices.get(lane) * laneWidth, y, laneWidth, height);
        }
      } finally {
        context.restore();
      }
      return drawn;
    },
    flashLane(lane, kind, duration = 180) {
      if (!laneIndices.has(lane)) throw new RangeError(`Unknown rhythm lane "${lane}"`);
      if (!["hit", "miss"].includes(kind) || !Number.isFinite(duration) || duration <= 0) {
        throw new RangeError("Lane feedback needs kind 'hit' or 'miss' and a positive duration");
      }
      flashes.set(lane, { kind, until: now() + duration });
    },
    get track() {
      return track;
    },
  };
}

function makeScreen(title, message) {
  const element = document.createElement("section");
  element.className = "rhythm-screen";
  element.tabIndex = -1;
  const heading = document.createElement("h1");
  heading.textContent = title;
  const detail = document.createElement("p");
  detail.textContent = message;
  element.append(heading, detail);
  return element;
}

export function createCalibrationScreen({
  audio,
  bpm = 120,
  taps = 8,
  parent,
  onComplete,
  onCancel,
} = {}) {
  if (!audio || typeof audio.createTestSong !== "function"
    || typeof audio.playMusic !== "function" || typeof audio.getSongTime !== "function"
    || typeof audio.calibrateLatency !== "function") {
    throw new TypeError("Calibration requires the audio system's song clock and calibration APIs");
  }
  if (!Number.isFinite(bpm) || bpm <= 0 || !Number.isInteger(taps) || taps < 2) {
    throw new RangeError("Calibration requires a positive BPM and at least two taps");
  }
  if (onComplete !== undefined && typeof onComplete !== "function") {
    throw new TypeError("onComplete must be a function");
  }
  if (onCancel !== undefined && typeof onCancel !== "function") {
    throw new TypeError("onCancel must be a function");
  }

  const element = makeScreen("Audio calibration", "Start, then tap the button in time with each click.");
  const status = document.createElement("p");
  status.className = "rhythm-calibration__status";
  status.setAttribute("aria-live", "polite");
  element.appendChild(status);
  let frame = null;
  let running = false;
  let nextBeat = 1;
  const tapTimes = [];
  const beatTimes = [];
  const startButton = createButton({
    label: "Start calibration",
    parent: element,
    onClick: async () => {
      if (running) {
        if (beatTimes.length <= tapTimes.length) {
          status.textContent = "Wait for the next click before tapping.";
          return;
        }
        tapTimes.push(globalThis.performance.now());
        status.textContent = `Recorded ${tapTimes.length} of ${taps} taps.`;
        if (tapTimes.length === taps) {
          running = false;
          if (frame !== null) cancelAnimationFrame(frame);
          const offset = audio.calibrateLatency(tapTimes, beatTimes);
          audio.pauseMusic();
          startButton.element.textContent = `Calibration complete: ${Math.round(offset)} ms`;
          startButton.setDisabled(true);
          status.textContent = "Calibration saved.";
          onComplete?.(offset);
        }
        return;
      }
      running = true;
      tapTimes.length = 0;
      beatTimes.length = 0;
      nextBeat = 1;
      startButton.element.textContent = "Tap with each click";
      try {
        const song = audio.createTestSong({ bpm, beats: taps + 2 });
        await audio.playMusic(song, { offset: 0, loop: false });
        const captureBeats = () => {
          if (!running) return;
          const songTime = audio.getSongTime();
          while (nextBeat * 60 / bpm <= songTime && beatTimes.length < taps) {
            beatTimes.push(globalThis.performance.now());
            nextBeat += 1;
          }
          frame = requestAnimationFrame(captureBeats);
        };
        frame = requestAnimationFrame(captureBeats);
        status.textContent = "Tap once for each click.";
      } catch (error) {
        running = false;
        status.textContent = `Could not start calibration: ${error.message}`;
        startButton.element.textContent = "Retry calibration";
      }
    },
  });
  const cancelButton = createButton({
    label: "Cancel",
    parent: element,
    onClick: () => {
      running = false;
      if (frame !== null) cancelAnimationFrame(frame);
      audio.pauseMusic();
      onCancel?.();
    },
  });

  if (parent) parent.appendChild(element);
  return {
    element,
    dispose() {
      if (running) audio.pauseMusic();
      running = false;
      if (frame !== null) cancelAnimationFrame(frame);
      startButton.dispose();
      cancelButton.dispose();
      element.remove();
    },
  };
}

export function createRhythmGame({
  canvas,
  overlay,
  chart,
  audio,
  bus,
  song,
  inputMap,
  bpm = chart?.bpmMap?.[0]?.bpm ?? 120,
  travelTime = 2,
  onResults,
} = {}) {
  validateChart(chart);
  if (!canvas || typeof canvas.getContext !== "function") {
    throw new TypeError("Rhythm game requires a canvas");
  }
  if (!overlay || typeof overlay.appendChild !== "function") {
    throw new TypeError("Rhythm game requires a DOM overlay root");
  }
  if (!audio || typeof audio.getSongTime !== "function" || typeof audio.playMusic !== "function"
    || typeof audio.pauseMusic !== "function" || typeof audio.resumeMusic !== "function"
    || typeof audio.createTestSong !== "function") {
    throw new TypeError("Rhythm game requires the audio system");
  }
  if (!bus || typeof bus.emit !== "function" || typeof bus.on !== "function") {
    throw new TypeError("Rhythm game requires an event bus");
  }
  if (!Number.isFinite(travelTime) || travelTime <= 0) {
    throw new RangeError("Travel time must be positive seconds");
  }

  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas2D is unavailable");
  const width = canvas.clientWidth || canvas.width;
  const height = canvas.clientHeight || canvas.height;
  const keys = inputMap ?? Object.fromEntries(
    chart.lanes.map((lane, index) => [DEFAULT_KEYS[index] ?? `Digit${index + 1}`, lane]),
  );
  const renderer = createRhythmRenderer(context, chart, { width, height });
  const rhythm = createRhythmSystem(bus, chart, { audio, inputMap: keys });
  const ui = createUiStack({ root: overlay });
  const hud = document.createElement("div");
  hud.className = "rhythm-hud";
  hud.setAttribute("aria-live", "polite");
  overlay.appendChild(hud);
  const actions = new Map(Object.entries(keys));
  const heldKeys = new Set();
  let state = "ready";
  let animation = null;
  let songBuffer = null;
  let calibration = null;
  let pauseScreen = null;
  const lastResult = { score: 0, accuracy: 1, maxCombo: 0, hits: 0, misses: 0 };

  function updateHud(snapshot) {
    hud.textContent = `Score ${snapshot.score}  ·  Combo ${snapshot.combo}  ·  Accuracy ${(snapshot.accuracy * 100).toFixed(1)}%`;
  }

  function pushScreen(element, onExit) {
    ui.push({ element, onExit });
  }

  function showReady() {
    const screen = makeScreen("Rhythm kit", "Use the lane keys to hit each note at the line.");
    createButton({
      label: "Start game",
      parent: screen,
      onClick: () => { void start(); },
    });
    createButton({
      label: "Calibrate audio",
      parent: screen,
      onClick: () => {
        calibration = createCalibrationScreen({
          audio,
          bpm,
          onComplete: () => ui.pop(),
          onCancel: () => ui.pop(),
        });
        pushScreen(calibration.element, () => calibration?.dispose());
      },
    });
    pushScreen(screen);
  }

  function showResults(result) {
    Object.assign(lastResult, result);
    onResults?.({ ...lastResult });
    const screen = makeScreen("Song complete", `Score ${result.score} · ${result.hits} hits · ${result.misses} misses`);
    const accuracy = document.createElement("p");
    accuracy.textContent = `Accuracy ${(result.accuracy * 100).toFixed(1)}% · Best combo ${result.maxCombo}`;
    screen.appendChild(accuracy);
    createButton({
      label: "Play again",
      parent: screen,
      onClick: () => {
        while (ui.pop()) {}
        state = "ready";
        rhythm.reset();
        updateHud(rhythm.snapshot());
        showReady();
      },
    });
    state = "results";
    hud.hidden = true;
    pushScreen(screen);
  }

  async function start() {
    if (state === "running") return;
    if (state === "paused") {
      await resume();
      return;
    }
    try {
      if (!songBuffer) {
        const lastBeat = Math.max(0, ...chart.notes.map((note) => note.type === "tap" ? note.beat : note.endBeat));
        const chartDuration = (chart.offset ?? 0) + beatToSeconds(chart, lastBeat);
        songBuffer = song ?? audio.createTestSong({
          bpm,
          beats: Math.max(1, Math.ceil((chartDuration + 2) * bpm / 60)),
        });
      }
      await audio.playMusic(songBuffer, { offset: 0, loop: false });
      state = "running";
      hud.hidden = false;
      updateHud(rhythm.snapshot());
      if (ui) while (ui.pop()) {}
    } catch (error) {
      const screen = makeScreen("Audio unavailable", error.message);
      createButton({ label: "Back", parent: screen, onClick: () => ui.pop() });
      pushScreen(screen);
    }
  }

  async function pause() {
    if (state !== "running") return false;
    audio.pauseMusic();
    state = "paused";
    pauseScreen = makeScreen("Paused", "Resume when you are ready.");
    createButton({ label: "Resume", parent: pauseScreen, onClick: () => ui.pop() });
    pushScreen(pauseScreen, () => {
      if (state === "paused") void resume();
    });
    return true;
  }

  async function resume() {
    if (state !== "paused") return false;
    state = "resuming";
    if (pauseScreen?.isConnected) ui.pop();
    pauseScreen = null;
    try {
      if (!await audio.resumeMusic()) throw new Error("Audio could not be resumed");
    } catch (error) {
      state = "paused";
      const screen = makeScreen("Audio unavailable", error.message);
      createButton({
        label: "Retry",
        parent: screen,
        onClick: () => {
          ui.pop();
          void resume();
        },
      });
      pushScreen(screen);
      return false;
    }
    state = "running";
    hud.hidden = false;
    return true;
  }

  function handleKeyboard(event, type) {
    if (type === "down" && !event.repeat && (event.code === "Escape" || event.code === "KeyP")) {
      if (state === "running") {
        event.preventDefault();
        void pause();
      } else if (state === "paused") {
        event.preventDefault();
        ui.pop();
      }
      return;
    }
    const lane = actions.get(event.code);
    if (!lane) return;
    if (type === "down" && event.repeat) return;
    if (type === "down" && state !== "running") return;
    event.preventDefault();
    if (type === "down") heldKeys.add(event.code);
    else heldKeys.delete(event.code);
    bus.emit("input:interaction", { kind: "keyboard", key: event.code, timeStamp: event.timeStamp });
    if (state === "running" || (state === "paused" && type === "up")) {
      rhythm.handleInput({ action: event.code, timeStamp: event.timeStamp, type });
    }
  }

  const onKeyDown = (event) => handleKeyboard(event, "down");
  const onKeyUp = (event) => handleKeyboard(event, "up");
  globalThis.window?.addEventListener("keydown", onKeyDown);
  globalThis.window?.addEventListener("keyup", onKeyUp);

  const unsubscribeHit = bus.on("rhythm:hit", ({ lane, judgement }) => {
    renderer.flashLane(lane, "hit");
    hud.dataset.feedback = judgement;
  });
  const unsubscribeMiss = bus.on("rhythm:miss", ({ lane }) => {
    renderer.flashLane(lane, "miss");
    hud.dataset.feedback = "miss";
  });
  const unsubscribeCombo = bus.on("rhythm:combo", () => updateHud(rhythm.snapshot()));
  const unsubscribeEnd = bus.on("rhythm:end", (result) => {
    if (state !== "running") return;
    audio.pauseMusic();
    showResults(result);
  });

  function render() {
    if (state === "running") {
      const songTime = audio.getSongTime();
      const scheduled = rhythm.update(songTime);
      updateHud(rhythm.snapshot());
      context.clearRect(0, 0, width, height);
      renderer.draw({ notes: scheduled.active, currentTime: songTime, travelTime });
    }
    animation = requestAnimationFrame(render);
  }

  showReady();
  animation = requestAnimationFrame(render);
  return {
    start,
    pause,
    resume,
    get state() {
      return state;
    },
    get rhythm() {
      return rhythm;
    },
    dispose() {
      if (animation !== null) cancelAnimationFrame(animation);
      globalThis.window?.removeEventListener("keydown", onKeyDown);
      globalThis.window?.removeEventListener("keyup", onKeyUp);
      unsubscribeHit();
      unsubscribeMiss();
      unsubscribeCombo();
      unsubscribeEnd();
      calibration?.dispose();
      ui.dispose();
      hud.remove();
      heldKeys.clear();
    },
  };
}

export {
  beatToSeconds,
  createAutoPlayEvents,
  createNoteScheduler,
  createReplayRecorder,
  createRhythmSystem,
  validateChart,
};

import test from "node:test";
import assert from "node:assert/strict";
import { createEventBus } from "../src/core/event-bus.js";
import { createAudioSystem } from "../src/audio/index.js";

class FakeAudioParam {
  value = 1;

  setValueAtTime(value) {
    this.value = value;
  }

  linearRampToValueAtTime(value) {
    this.value = value;
  }

  exponentialRampToValueAtTime(value) {
    this.value = value;
  }

  setTargetAtTime(value) {
    this.value = value;
  }

  cancelScheduledValues() {}
}

class FakeNode {
  connections = [];

  connect(destination) {
    this.connections.push(destination);
  }

  disconnect() {}
}

class FakeAudioContext {
  state = "suspended";
  currentTime = 1;
  sampleRate = 8000;
  destination = new FakeNode();
  gains = [];
  oscillators = [];
  sources = [];
  resumeCalls = 0;
  suspendCalls = 0;
  closeCalls = 0;

  createGain() {
    const gain = new FakeNode();
    gain.gain = new FakeAudioParam();
    this.gains.push(gain);
    return gain;
  }

  createOscillator() {
    const oscillator = new FakeNode();
    oscillator.frequency = new FakeAudioParam();
    oscillator.startCalls = [];
    oscillator.stopCalls = [];
    oscillator.start = (...args) => { oscillator.startCalls.push(args); };
    oscillator.stop = (...args) => { oscillator.stopCalls.push(args); };
    this.oscillators.push(oscillator);
    return oscillator;
  }

  createBufferSource() {
    const source = new FakeNode();
    source.playbackRate = new FakeAudioParam();
    source.startCalls = 0;
    source.stopCalls = 0;
    source.start = (...args) => {
      source.startCalls += 1;
      source.startArguments = args;
    };
    source.stop = () => { source.stopCalls += 1; };
    this.sources.push(source);
    return source;
  }

  createDynamicsCompressor() {
    const compressor = new FakeNode();
    for (const name of ["threshold", "knee", "ratio", "attack", "release"]) compressor[name] = new FakeAudioParam();
    this.compressor = compressor;
    return compressor;
  }

  createBuffer(_channels, length) {
    const samples = new Float32Array(length);
    return { getChannelData: () => samples };
  }

  decodeAudioData() {
    return Promise.resolve({ duration: 1 });
  }

  resume() {
    this.resumeCalls += 1;
    this.state = "running";
    return Promise.resolve();
  }

  suspend() {
    this.suspendCalls += 1;
    this.state = "suspended";
    return Promise.resolve();
  }

  close() {
    this.closeCalls += 1;
    this.state = "closed";
    return Promise.resolve();
  }
}

class FakeDocument {
  hidden = false;
  listeners = new Map();

  addEventListener(name, listener) {
    const listeners = this.listeners.get(name) ?? new Set();
    listeners.add(listener);
    this.listeners.set(name, listeners);
  }

  removeEventListener(name, listener) {
    this.listeners.get(name)?.delete(listener);
  }

  dispatch(name) {
    for (const listener of this.listeners.get(name) ?? []) listener();
  }
}

function setAudioEnvironment(t) {
  const originalAudioContext = globalThis.AudioContext;
  const originalDocument = globalThis.document;
  const contexts = [];
  const document = new FakeDocument();
  globalThis.AudioContext = class extends FakeAudioContext {
    constructor() {
      super();
      contexts.push(this);
    }
  };
  globalThis.document = document;
  t.after(() => {
    if (originalAudioContext === undefined) delete globalThis.AudioContext;
    else globalThis.AudioContext = originalAudioContext;
    if (originalDocument === undefined) delete globalThis.document;
    else globalThis.document = originalDocument;
  });
  return { contexts, document };
}

async function flushPromises() {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

test("audio unlocks on interaction and plays synthesized game events", async (t) => {
  const { contexts } = setAudioEnvironment(t);
  const bus = createEventBus();
  const audio = createAudioSystem(bus);

  bus.emit("game:collision");
  assert.equal(contexts.length, 0);

  bus.emit("input:interaction", { kind: "pointer" });
  assert.equal(contexts[0].resumeCalls, 1);
  await flushPromises();
  bus.emit("game:collision");
  bus.emit("game:score");
  assert.equal(contexts[0].oscillators.length, 3);

  audio.dispose();
  bus.emit("game:collision");
  assert.equal(contexts[0].oscillators.length, 3);
  assert.equal(contexts[0].closeCalls, 1);
});

test("channel volume, mute, and master enable controls update gains", (t) => {
  const { contexts } = setAudioEnvironment(t);
  const bus = createEventBus();
  const audio = createAudioSystem(bus);
  audio.setVolume("sfx", 0.4);
  audio.setMuted("music", true);
  audio.setEnabled(false);
  bus.emit("input:interaction");
  const context = contexts[0];
  assert.equal(context.gains[0].gain.value, 0);
  assert.equal(context.gains[1].gain.value, 0.4);
  assert.equal(context.gains[2].gain.value, 0);
  assert.throws(() => audio.setVolume("other", 1), RangeError);
  assert.throws(() => audio.setVolume("sfx", 2), RangeError);
  audio.dispose();
});

test("generated music is opt-in and starts as a loop after unlock", async (t) => {
  const { contexts } = setAudioEnvironment(t);
  const bus = createEventBus();
  const audio = createAudioSystem(bus, { music: true });
  bus.emit("input:interaction");
  await flushPromises();
  assert.equal(contexts[0].sources.length, 1);
  assert.equal(contexts[0].sources[0].loop, true);
  assert.equal(contexts[0].sources[0].startCalls, 1);

  contexts[0].sources[0].onended();
  audio.setMusicEnabled(true);
  assert.equal(contexts[0].sources.length, 2);
  audio.setMusicEnabled(false);
  assert.equal(contexts[0].sources[1].stopCalls, 1);
  audio.dispose();
});

test("generated music stays off by default until enabled", async (t) => {
  const { contexts } = setAudioEnvironment(t);
  const bus = createEventBus();
  const audio = createAudioSystem(bus);
  bus.emit("input:interaction");
  await flushPromises();
  assert.equal(contexts[0].sources.length, 0);

  audio.setMusicEnabled(true);
  assert.equal(contexts[0].sources.length, 1);
  audio.dispose();
});

test("configured assets use the loader and visibility changes suspend and resume audio", async (t) => {
  const { contexts, document } = setAudioEnvironment(t);
  let loadCalls = 0;
  const bus = createEventBus();
  const audio = createAudioSystem(bus, {
    assets: {
      async loadAudio(url) {
        loadCalls += 1;
        assert.equal(url, "/collision.ogg");
        return new ArrayBuffer(8);
      },
    },
    sounds: { collision: "/collision.ogg" },
  });
  bus.emit("input:interaction");
  await flushPromises();
  bus.emit("game:collision");
  await flushPromises();
  assert.equal(loadCalls, 1);
  assert.equal(contexts[0].sources[0].startCalls, 1);
  await audio.playSound("collision");
  assert.equal(loadCalls, 1);
  assert.equal(contexts[0].sources.length, 2);

  document.hidden = true;
  document.dispatch("visibilitychange");
  await flushPromises();
  assert.equal(contexts[0].suspendCalls, 1);
  document.hidden = false;
  document.dispatch("visibilitychange");
  await flushPromises();
  assert.equal(contexts[0].resumeCalls, 2);

  audio.dispose();
  assert.equal(document.listeners.get("visibilitychange").size, 0);
});

test("song clock follows audible time and preserves pause, resume, and seek positions", async (t) => {
  const { contexts } = setAudioEnvironment(t);
  const bus = createEventBus();
  const audio = createAudioSystem(bus);
  bus.emit("input:interaction");
  await flushPromises();
  const context = contexts[0];
  context.outputLatency = 0.1;

  assert.equal(await audio.playMusic({ duration: 10 }), true);
  assert.deepEqual(context.sources[0].startArguments, [1, 0]);
  context.currentTime = 3;
  assert.ok(Math.abs(audio.getSongTime() - 1.9) < 1e-9);
  assert.ok(Math.abs(audio.getSongTimeAt(globalThis.performance.now() - 250) - 1.65) < 0.02);

  const pausedAt = audio.pauseMusic();
  assert.ok(Math.abs(pausedAt - 1.9) < 1e-9);
  context.currentTime = 5;
  assert.ok(Math.abs(audio.getSongTime() - pausedAt) < 1e-9);
  assert.equal(await audio.resumeMusic(), true);
  assert.ok(Math.abs(audio.getSongTime() - pausedAt) < 1e-9);

  audio.seekMusic(4);
  assert.equal(audio.getSongTime(), 4);
  assert.equal(context.sources.length, 3);
  audio.stopMusic();
  assert.equal(audio.getSongTime(), 0);
  audio.dispose();
});

test("scheduled sounds use absolute AudioContext time and calibration persists its mean offset", async (t) => {
  const { contexts } = setAudioEnvironment(t);
  const values = new Map([["rhythm-latency", "25"]]);
  const storage = {
    getItem(key) { return values.get(key) ?? null; },
    setItem(key, value) { values.set(key, value); },
  };
  const bus = createEventBus();
  const audio = createAudioSystem(bus, { calibrationStorage: storage, calibrationKey: "rhythm-latency" });
  bus.emit("input:interaction");
  await flushPromises();
  const context = contexts[0];
  assert.equal(audio.getLatencyOffset(), 25);

  assert.equal(audio.scheduleSound("collision", context.currentTime + 0.75), true);
  assert.equal(context.oscillators[0].startCalls[0][0], context.currentTime + 0.75);
  assert.equal(audio.calibrateLatency([1100, 2102], [1000, 2000]), 101);
  assert.equal(values.get("rhythm-latency"), "101");
  assert.throws(() => audio.calibrateLatency([], []), TypeError);
  audio.dispose();
});

test("music tracks load through the audio asset loader and decode once", async (t) => {
  const { contexts } = setAudioEnvironment(t);
  let loadCalls = 0;
  const bus = createEventBus();
  const audio = createAudioSystem(bus, {
    assets: {
      async loadAudio(url) {
        loadCalls += 1;
        assert.equal(url, "/song.ogg");
        return new ArrayBuffer(8);
      },
    },
  });
  bus.emit("input:interaction");
  await flushPromises();

  await audio.loadMusic("/song.ogg");
  await audio.loadMusic("/song.ogg");
  assert.equal(loadCalls, 1);
  assert.equal(contexts[0].decodeAudioData instanceof Function, true);
  audio.dispose();
});

test("asset-backed SFX can be scheduled at an absolute audio time", async (t) => {
  const { contexts } = setAudioEnvironment(t);
  const bus = createEventBus();
  const audio = createAudioSystem(bus, {
    assets: { async loadAudio() { return new ArrayBuffer(8); } },
    sounds: { hit: "/hit.ogg" },
  });
  bus.emit("input:interaction");
  await flushPromises();

  const scheduled = audio.scheduleSound("hit", 2.5);
  assert.equal(typeof scheduled.then, "function");
  assert.equal(await scheduled, true);
  assert.deepEqual(contexts[0].sources[0].startArguments, [2.5]);
  audio.dispose();
});

test("music tracks can start at a future AudioContext time", async (t) => {
  const { contexts } = setAudioEnvironment(t);
  const audio = createAudioSystem(createEventBus());
  assert.equal(await audio.playMusic({ duration: 4 }, { when: 2.5 }), true);
  assert.deepEqual(contexts[0].sources[0].startArguments, [2.5, 0]);
  assert.equal(audio.getSongTime(), 0);
  audio.dispose();
});

test("procedural test song needs no asset and contains synthesized samples", (t) => {
  const { contexts } = setAudioEnvironment(t);
  const audio = createAudioSystem(createEventBus());
  const buffer = audio.createTestSong({ bpm: 120, beats: 4 });
  const samples = buffer.getChannelData(0);
  assert.ok(samples.some((sample) => sample !== 0));
  assert.ok(samples.length > 0);
  audio.dispose();
});

test("decoded buffers play as overlapping voices that can fade, stop, and loop", async (t) => {
  const { contexts } = setAudioEnvironment(t);
  const bus = createEventBus();
  const audio = createAudioSystem(bus);
  assert.equal(audio.playBuffer({ duration: 1 }), null);
  assert.equal(await audio.unlock(), true);
  let ended = 0;
  const first = audio.playBuffer({ duration: 1 }, { gain: 0.5, offset: 0.1, delay: 0.2, onEnded: () => { ended += 1; } });
  const second = audio.playBuffer({ duration: 1 }, { channel: "music", loop: true, loopStart: 0.1, loopEnd: 0.9 });
  const [one, two] = contexts[0].sources;
  assert.deepEqual(one.startArguments, [1.2, 0.1]);
  assert.equal(one.connections[0].gain.value, 0.5);
  assert.deepEqual([two.loop, two.loopStart, two.loopEnd], [true, 0.1, 0.9]);
  assert.notEqual(one.connections[0].connections[0], two.connections[0].connections[0]);
  second.setGain(0.25, 1);
  assert.equal(two.connections[0].gain.value, 0.25);
  first.stop();
  first.stop();
  assert.equal(one.stopCalls, 1);
  one.onended();
  assert.equal(ended, 1);
  audio.dispose();
  assert.equal(two.stopCalls, 1);
  assert.equal(audio.playBuffer({ duration: 1 }), null);
});

test("voices that ask for it ring in the room that was set, and the room can change", async (t) => {
  const { contexts } = setAudioEnvironment(t);
  const audio = createAudioSystem(createEventBus());
  audio.setEcho({ seconds: 0.5, level: 0.3 });
  assert.equal(contexts.length, 0, "a room alone needs no audio context");
  const convolvers = [];
  FakeAudioContext.prototype.createConvolver = () => {
    const convolver = Object.assign(new FakeNode(), { disconnect() { this.connections = []; } });
    convolvers.push(convolver);
    return convolver;
  };
  t.after(() => { delete FakeAudioContext.prototype.createConvolver; });
  await audio.unlock();
  const [context] = contexts, targets = (source) => source.connections[0].connections;
  audio.playBuffer({ duration: 1 }, { echo: true });
  audio.playBuffer({ duration: 1 });
  assert.ok(targets(context.sources[0]).includes(convolvers[0]));
  assert.equal(targets(context.sources[1]).length, 1);
  assert.equal(convolvers[0].buffer.getChannelData(0).length, context.sampleRate * 0.5);
  assert.equal(convolvers[0].connections[0].gain.value, 0.3);
  audio.setEcho({ seconds: 2, level: 0.4 });
  assert.equal(convolvers[0].connections.length, 0);
  assert.equal(convolvers[1].buffer.getChannelData(0).length, context.sampleRate * 2);
  audio.setEcho();
  audio.playBuffer({ duration: 1 }, { echo: true });
  assert.equal(targets(context.sources[2]).length, 1);
  assert.throws(() => audio.setEcho({ seconds: -1 }), RangeError);
  audio.dispose();
});

test("a released track is decoded again when it is next needed", async (t) => {
  setAudioEnvironment(t);
  let loads = 0;
  const audio = createAudioSystem(createEventBus(), { assets: { loadAudio: async () => { loads += 1; return new ArrayBuffer(8); } } });
  await audio.unlock();
  await audio.loadMusic("/song.mp3");
  await audio.loadMusic("/song.mp3");
  assert.equal(loads, 1);
  audio.releaseMusic("/song.mp3");
  await audio.loadMusic("/song.mp3");
  assert.equal(loads, 2);
  audio.dispose();
});

test("the optional limiter sits between the mix and the output", async (t) => {
  const { contexts } = setAudioEnvironment(t);
  const audio = createAudioSystem(createEventBus(), { limiter: true });
  await audio.unlock();
  const [context] = contexts;
  assert.equal(context.gains[0].connections[0], context.compressor);
  assert.equal(context.compressor.connections[0].connections[0], context.destination);
  assert.ok(context.compressor.connections[0].gain.value < 1);
  audio.dispose();
});

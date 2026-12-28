const CHANNELS = new Set(["sfx", "music"]);
const SYNTH_SOUNDS = new Set(["collision", "score", "win"]);
const MUSIC_NOTES = [220, 261.63, 329.63, 293.66, 261.63, 329.63, 392, 329.63];

export function createAudioSystem(bus, options = {}) {
  const {
    assets = null,
    sounds = {},
    volumes = {},
    muted = {},
    music = false,
    limiter = false,
  } = options;
  const AudioContextClass = globalThis.AudioContext ?? globalThis.webkitAudioContext;
  const documentRef = globalThis.document;
  const channelState = {
    sfx: { volume: readVolume("sfx"), muted: Boolean(muted.sfx), gain: null },
    music: { volume: readVolume("music"), muted: Boolean(muted.music), gain: null },
  };
  let context = null;
  let masterGain = null;
  let echoSettings = null;
  let echo = null;
  const voices = new Set();
  let enabled = true;
  let musicEnabled = Boolean(music);
  let generatedMusicSource = null;
  let songSource = null;
  let songBuffer = null;
  let songLoop = false;
  let songOffset = 0;
  let songAnchor = 0;
  let songState = "stopped";
  let calibrationOffset = 0;
  let unlocked = false;
  let disposed = false;
  const decodedSounds = new Map();
  const pendingSounds = new Map();
  const decodedMusic = new Map();
  const pendingMusic = new Map();
  const calibrationKey = options.calibrationKey ?? "unlimited-games-audio-latency";
  let calibrationStorage = options.calibrationStorage;

  function getCalibrationStorage() {
    if (calibrationStorage !== undefined) return calibrationStorage;
    try {
      calibrationStorage = globalThis.window?.localStorage ?? null;
    } catch (error) {
      calibrationStorage = null;
      emitError(error, { operation: "read-latency-calibration" });
    }
    return calibrationStorage;
  }

  function restoreCalibration() {
    const storage = getCalibrationStorage();
    if (!storage) return;
    try {
      const value = Number(storage.getItem(calibrationKey));
      if (Number.isFinite(value)) calibrationOffset = value / 1000;
    } catch (error) {
      emitError(error, { operation: "read-latency-calibration" });
    }
  }

  function persistCalibration() {
    const storage = getCalibrationStorage();
    if (!storage) return;
    try {
      storage.setItem(calibrationKey, String(calibrationOffset * 1000));
    } catch (error) {
      emitError(error, { operation: "write-latency-calibration" });
    }
  }

  function readVolume(channel) {
    const volume = volumes[channel] ?? 1;
    if (typeof volume !== "number" || !Number.isFinite(volume) || volume < 0 || volume > 1) {
      throw new RangeError(`${channel} volume must be a number between 0 and 1`);
    }
    return volume;
  }

  function emitError(error, details = {}) {
    bus.emit("audio:error", { error, ...details });
  }

  function applyGain(gain, value) {
    if (gain) gain.gain.value = value;
  }

  function applyChannelGain(channel) {
    const state = channelState[channel];
    applyGain(state.gain, state.muted ? 0 : state.volume);
  }

  function ensureContext() {
    if (disposed || !AudioContextClass) return null;
    if (context) return context;
    try {
      context = new AudioContextClass();
      masterGain = context.createGain();
      masterGain.gain.value = enabled ? 1 : 0;
      masterGain.connect(limiter ? createLimiter(context) : context.destination);
      for (const channel of CHANNELS) {
        const gain = context.createGain();
        channelState[channel].gain = gain;
        applyChannelGain(channel);
        gain.connect(masterGain);
      }
      buildEcho();
    } catch (error) {
      const failedContext = context;
      context = null;
      masterGain = null;
      echo = null;
      for (const channel of CHANNELS) channelState[channel].gain = null;
      if (failedContext) {
        try {
          Promise.resolve(failedContext.close()).catch((closeError) => emitError(closeError));
        } catch (closeError) {
          emitError(closeError);
        }
      }
      emitError(error);
      return null;
    }
    return context;
  }

  function createLimiter(audioContext) {
    const compressor = audioContext.createDynamicsCompressor();
    compressor.threshold.value = -6;
    compressor.knee.value = 0;
    compressor.ratio.value = 12;
    compressor.attack.value = 0.002;
    compressor.release.value = 0.12;
    // Web Audio always adds make-up gain, (1 / gain at full scale) ^ 0.6; undo it so quiet sound passes unchanged.
    const makeUp = audioContext.createGain();
    makeUp.gain.value = 10 ** ((-6 * (1 - 1 / 12) * 0.6) / 20);
    compressor.connect(makeUp);
    makeUp.connect(audioContext.destination);
    return compressor;
  }

  /** An echo is noise that dies away. Its high notes go first, as they do in a real room. */
  function createImpulse(seconds, tone) {
    const { sampleRate } = context;
    const frameCount = Math.max(1, Math.ceil(sampleRate * seconds));
    const impulse = context.createBuffer(2, frameCount, sampleRate);
    const follow = 1 - Math.exp((-2 * Math.PI * tone) / sampleRate);
    for (let channel = 0; channel < 2; channel += 1) {
      const samples = impulse.getChannelData(channel);
      let smooth = 0;
      for (let frame = 0; frame < frameCount; frame += 1) {
        const share = frame / frameCount;
        smooth += follow * (1 - 0.8 * share) * (Math.random() * 2 - 1 - smooth);
        samples[frame] = smooth * 10 ** (-3 * share) * Math.min(1, frame / (sampleRate * 0.012));
      }
    }
    return impulse;
  }

  function buildEcho() {
    echo?.convolver.disconnect();
    echo?.wet.disconnect();
    echo = null;
    if (!echoSettings || typeof context.createConvolver !== "function") return;
    const convolver = context.createConvolver();
    const wet = context.createGain();
    convolver.buffer = createImpulse(echoSettings.seconds, echoSettings.tone);
    wet.gain.value = echoSettings.level;
    convolver.connect(wet);
    wet.connect(channelState.sfx.gain);
    echo = { convolver, wet };
  }

  function setEcho({ seconds = 0, level = 0, tone = 3000 } = {}) {
    if (![seconds, level, tone].every((value) => Number.isFinite(value) && value >= 0)) {
      throw new RangeError("Echo seconds, level and tone must be numbers of at least 0");
    }
    echoSettings = seconds > 0 && level > 0 ? { seconds, level, tone } : null;
    if (context && !disposed) buildEcho();
  }

  function createMusicBuffer() {
    const sampleRate = context.sampleRate;
    const noteLength = 0.25;
    const duration = MUSIC_NOTES.length * noteLength;
    const frameCount = Math.ceil(sampleRate * duration);
    const buffer = context.createBuffer(1, frameCount, sampleRate);
    const samples = buffer.getChannelData(0);

    for (let frame = 0; frame < frameCount; frame += 1) {
      const time = frame / sampleRate;
      const noteIndex = Math.min(MUSIC_NOTES.length - 1, Math.floor(time / noteLength));
      const noteTime = time - noteIndex * noteLength;
      const edge = Math.min(1, noteTime / 0.02, (noteLength - noteTime) / 0.025);
      const envelope = Math.max(0, edge);
      samples[frame] = Math.sin(2 * Math.PI * MUSIC_NOTES[noteIndex] * noteTime) * 0.045 * envelope;
    }
    return buffer;
  }

  function createTestSong({ bpm = 120, beats = 16, frequency = 440 } = {}) {
    const audioContext = ensureContext();
    if (!audioContext) throw new Error("Web Audio is not supported");
    if (!Number.isFinite(bpm) || bpm <= 0 || !Number.isInteger(beats) || beats <= 0
      || !Number.isFinite(frequency) || frequency <= 0) {
      throw new RangeError("Test song requires a positive BPM, beat count, and frequency");
    }
    const beatDuration = 60 / bpm;
    const frameCount = Math.ceil(audioContext.sampleRate * beatDuration * beats);
    const buffer = audioContext.createBuffer(1, frameCount, audioContext.sampleRate);
    const samples = buffer.getChannelData(0);
    const clickDuration = Math.min(0.16, beatDuration * 0.8);
    const clickFrames = Math.ceil(audioContext.sampleRate * clickDuration);

    for (let beat = 0; beat < beats; beat += 1) {
      const beatStart = Math.round(beat * beatDuration * audioContext.sampleRate);
      const tone = beat % 4 === 0 ? frequency * 1.5 : frequency;
      for (let frame = 0; frame < clickFrames && beatStart + frame < frameCount; frame += 1) {
        const time = frame / audioContext.sampleRate;
        const envelope = Math.exp(-time * 24);
        samples[beatStart + frame] += Math.sin(2 * Math.PI * tone * time) * 0.14 * envelope;
      }
    }
    return buffer;
  }

  function stopMusic() {
    if (!generatedMusicSource) return;
    const source = generatedMusicSource;
    generatedMusicSource = null;
    source.onended = null;
    source.stop();
    source.disconnect();
  }

  function startMusic() {
    if (!musicEnabled || !context || context.state !== "running" || generatedMusicSource || disposed) return;
    let source;
    try {
      source = context.createBufferSource();
      source.buffer = createMusicBuffer();
      source.loop = true;
      source.connect(channelState.music.gain);
      source.onended = () => {
        if (generatedMusicSource === source) generatedMusicSource = null;
      };
      generatedMusicSource = source;
      source.start();
    } catch (error) {
      if (generatedMusicSource === source) generatedMusicSource = null;
      source?.disconnect();
      emitError(error, { channel: "music" });
    }
  }

  function resumeContext() {
    const audioContext = ensureContext();
    if (!audioContext || documentRef?.hidden) return Promise.resolve(false);
    if (audioContext.state === "running") {
      unlocked = true;
      startMusic();
      return Promise.resolve(true);
    }

    let resumeResult;
    try {
      resumeResult = audioContext.resume();
    } catch (error) {
      emitError(error);
      return Promise.resolve(false);
    }
    return Promise.resolve(resumeResult)
      .then(() => {
        unlocked = true;
        startMusic();
        return audioContext.state === "running";
      })
      .catch((error) => {
        emitError(error);
        return false;
      });
  }

  function onInteraction() {
    resumeContext();
  }

  function onVisibilityChange() {
    if (!context || !unlocked || disposed) return;
    const audioContext = context;
    const operation = documentRef?.hidden ? "suspend" : "resume";
    if (operation === "suspend" && songState === "playing") {
      songOffset = getSongTime();
      stopSongSource();
    }
    Promise.resolve()
      .then(() => audioContext[operation]())
      .then(() => {
        if (!documentRef?.hidden) {
          startMusic();
          if (songState === "playing") startSongSource();
        }
      })
      .catch((error) => emitError(error));
  }

  function playTone(frequency, duration, {
    type = "sine",
    endFrequency = frequency,
    peak = 0.08,
    offset = 0,
    startAt = null,
  } = {}) {
    if (!enabled || !context || context.state !== "running" || channelState.sfx.muted || channelState.sfx.volume === 0) {
      return false;
    }
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    const start = (startAt ?? context.currentTime) + offset;
    const end = start + duration;
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    if (endFrequency !== frequency) oscillator.frequency.exponentialRampToValueAtTime(endFrequency, end);
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.linearRampToValueAtTime(peak, start + Math.min(0.01, duration / 4));
    envelope.gain.exponentialRampToValueAtTime(0.0001, end);
    oscillator.connect(envelope);
    envelope.connect(channelState.sfx.gain);
    oscillator.start(start);
    oscillator.stop(end);
    return true;
  }

  function playSynth(name) {
    if (!SYNTH_SOUNDS.has(name)) throw new RangeError(`Unknown audio sound "${name}"`);
    if (name === "collision") return playTone(520, 0.12, { type: "triangle", endFrequency: 260 });
    if (name === "score") {
      const first = playTone(660, 0.14, { peak: 0.055 });
      playTone(880, 0.18, { peak: 0.055, offset: 0.12 });
      return first;
    }
    const first = playTone(523.25, 0.18, { peak: 0.05 });
    playTone(659.25, 0.2, { peak: 0.05, offset: 0.16 });
    playTone(783.99, 0.28, { peak: 0.05, offset: 0.32 });
    return first;
  }

  function playSynthAt(name, startAt) {
    if (!SYNTH_SOUNDS.has(name)) throw new RangeError(`Unknown audio sound "${name}"`);
    if (name === "collision") return playTone(520, 0.12, { type: "triangle", endFrequency: 260, startAt });
    if (name === "score") {
      const first = playTone(660, 0.14, { peak: 0.055, startAt });
      playTone(880, 0.18, { peak: 0.055, startAt: startAt + 0.12 });
      return first;
    }
    const first = playTone(523.25, 0.18, { peak: 0.05, startAt });
    playTone(659.25, 0.2, { peak: 0.05, startAt: startAt + 0.16 });
    playTone(783.99, 0.28, { peak: 0.05, startAt: startAt + 0.32 });
    return first;
  }

  async function loadSound(name) {
    if (decodedSounds.has(name)) return decodedSounds.get(name);
    if (pendingSounds.has(name)) return pendingSounds.get(name);
    const url = sounds[name];
    if (!url || typeof assets?.loadAudio !== "function") {
      throw new Error(`No audio asset configured for "${name}"`);
    }
    const audioContext = ensureContext();
    if (!audioContext) return null;

    const pending = Promise.resolve()
      .then(() => assets.loadAudio(url))
      .then((bytes) => audioContext.decodeAudioData(bytes.slice(0)))
      .then((buffer) => {
        decodedSounds.set(name, buffer);
        pendingSounds.delete(name);
        return buffer;
      })
      .catch((error) => {
        pendingSounds.delete(name);
        throw error;
      });
    pendingSounds.set(name, pending);
    return pending;
  }

  async function loadMusic(url) {
    if (typeof url !== "string" || url.length === 0) throw new TypeError("Music URL must be a non-empty string");
    if (decodedMusic.has(url)) return decodedMusic.get(url);
    if (pendingMusic.has(url)) return pendingMusic.get(url);
    if (typeof assets?.loadAudio !== "function") throw new Error("Music playback requires assets.loadAudio");
    const audioContext = ensureContext();
    if (!audioContext) throw new Error("Web Audio is not supported");

    const pending = Promise.resolve()
      .then(() => assets.loadAudio(url))
      .then((bytes) => audioContext.decodeAudioData(bytes.slice(0)))
      .then((buffer) => {
        decodedMusic.set(url, buffer);
        pendingMusic.delete(url);
        return buffer;
      })
      .catch((error) => {
        pendingMusic.delete(url);
        emitError(error, { track: url });
        throw error;
      });
    pendingMusic.set(url, pending);
    return pending;
  }

  function stopSongSource() {
    if (!songSource) return;
    const source = songSource;
    songSource = null;
    source.onended = null;
    source.stop();
    source.disconnect();
  }

  function startSongSource(when = context?.currentTime) {
    if (disposed || !context || context.state !== "running" || !songBuffer || songState !== "playing") return false;
    stopSongSource();
    try {
      const source = context.createBufferSource();
      source.buffer = songBuffer;
      source.loop = songLoop;
      source.connect(channelState.music.gain);
      source.onended = () => {
        if (songSource !== source) return;
        songSource = null;
        if (!source.loop) {
          songOffset = songBuffer.duration;
          songState = "stopped";
        }
      };
      songSource = source;
      songAnchor = when;
      source.start(when, songOffset);
      return true;
    } catch (error) {
      songSource = null;
      songState = "paused";
      emitError(error, { channel: "music", operation: "start-track" });
      return false;
    }
  }

  function getOutputContextTime(performanceTime = null) {
    if (!context) return 0;
    if (context.state !== "running") return context.currentTime;
    if (typeof context.getOutputTimestamp === "function" && typeof globalThis.performance?.now === "function") {
      try {
        const timestamp = context.getOutputTimestamp();
        if (Number.isFinite(timestamp.contextTime) && Number.isFinite(timestamp.performanceTime)) {
          const targetPerformanceTime = performanceTime ?? globalThis.performance.now();
          return Math.min(context.currentTime, Math.max(0, timestamp.contextTime
            + (targetPerformanceTime - timestamp.performanceTime) / 1000));
        }
      } catch (error) {
        emitError(error, { operation: "read-output-timestamp" });
      }
    }
    const latency = Number.isFinite(context.outputLatency)
      ? context.outputLatency
      : Number.isFinite(context.baseLatency) ? context.baseLatency : 0;
    const elapsed = performanceTime !== null && typeof globalThis.performance?.now === "function"
      ? (performanceTime - globalThis.performance.now()) / 1000
      : 0;
    return Math.max(0, context.currentTime - latency + elapsed);
  }

  function songTimeAtOutputContextTime(outputContextTime) {
    if (!songBuffer) return 0;
    if (songState !== "playing" || !context || context.state !== "running") return songOffset;
    if (outputContextTime < songAnchor) return songOffset;
    const position = songOffset + outputContextTime - songAnchor;
    if (songLoop && songBuffer.duration > 0) return ((position % songBuffer.duration) + songBuffer.duration) % songBuffer.duration;
    return Math.min(songBuffer.duration, Math.max(0, position));
  }

  function getSongTime() {
    return songTimeAtOutputContextTime(getOutputContextTime());
  }

  function getSongTimeAt(performanceTimeStamp) {
    if (typeof performanceTimeStamp !== "number" || !Number.isFinite(performanceTimeStamp)) {
      throw new TypeError("Input timestamp must be a finite performance.now() timestamp");
    }
    return songTimeAtOutputContextTime(getOutputContextTime(performanceTimeStamp));
  }

  function setSongPosition(seconds) {
    if (typeof seconds !== "number" || !Number.isFinite(seconds) || seconds < 0) {
      throw new RangeError("Song position must be a finite non-negative number");
    }
    if (songBuffer) {
      songOffset = songLoop && songBuffer.duration > 0
        ? seconds % songBuffer.duration
        : Math.min(seconds, songBuffer.duration);
    } else {
      songOffset = seconds;
    }
    if (songState === "playing") startSongSource();
    return songOffset;
  }

  function scheduleAsset(name, when) {
    return loadSound(name).then((buffer) => {
      if (!buffer || !context || context.state !== "running" || !enabled || channelState.sfx.muted || channelState.sfx.volume === 0) {
        return false;
      }
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(channelState.sfx.gain);
      source.start(Math.max(context.currentTime, when));
      return true;
    }).catch((error) => {
      emitError(error, { sound: name });
      return false;
    });
  }

  async function playAsset(name) {
    try {
      const buffer = await loadSound(name);
      if (!buffer || !context || context.state !== "running" || !enabled || channelState.sfx.muted || channelState.sfx.volume === 0) {
        return false;
      }
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(channelState.sfx.gain);
      source.start();
      return true;
    } catch (error) {
      emitError(error, { sound: name });
      return false;
    }
  }

  function playBuffer(buffer, {
    channel = "sfx",
    gain = 1,
    rate = 1,
    pan = 0,
    loop = false,
    loopStart = 0,
    loopEnd = 0,
    offset = 0,
    delay = 0,
    fadeIn = 0,
    echo: echoed = false,
    onEnded = null,
  } = {}) {
    if (!CHANNELS.has(channel)) throw new RangeError(`Unknown audio channel "${channel}"`);
    if (disposed || !buffer || !context || context.state !== "running") return null;
    const audioContext = context;
    let source = null;
    let level = null;
    let panner = null;
    const release = () => {
      voices.delete(voice);
      source?.disconnect();
      level?.disconnect();
      panner?.disconnect();
    };
    const voice = {
      startedAt: audioContext.currentTime + delay,
      setGain(value, seconds = 0.05) {
        level.gain.setTargetAtTime(value, audioContext.currentTime, Math.max(0.001, seconds / 3));
      },
      setPan(value) {
        if (panner) panner.pan.value = Math.max(-1, Math.min(1, value));
      },
      stop(fade = 0.02) {
        if (!voices.has(voice)) return;
        voices.delete(voice);
        level.gain.cancelScheduledValues(audioContext.currentTime);
        level.gain.setTargetAtTime(0, audioContext.currentTime, Math.max(0.001, fade / 5));
        source.stop(audioContext.currentTime + fade);
      },
    };
    try {
      source = audioContext.createBufferSource();
      level = audioContext.createGain();
      source.buffer = buffer;
      source.playbackRate.value = rate;
      source.loop = Boolean(loop);
      if (loop && loopEnd > loopStart) {
        source.loopStart = loopStart;
        source.loopEnd = loopEnd;
      }
      level.gain.setValueAtTime(fadeIn > 0 ? 0 : gain, audioContext.currentTime);
      if (fadeIn > 0) level.gain.setTargetAtTime(gain, voice.startedAt, fadeIn / 3);
      if (typeof audioContext.createStereoPanner === "function") {
        panner = audioContext.createStereoPanner();
        voice.setPan(pan);
        level.connect(panner);
      }
      source.connect(level);
      (panner ?? level).connect(channelState[channel].gain);
      if (echoed && echo) (panner ?? level).connect(echo.convolver);
      source.onended = () => {
        release();
        onEnded?.();
      };
      voices.add(voice);
      source.start(voice.startedAt, offset);
      return voice;
    } catch (error) {
      release();
      emitError(error, { channel, operation: "play-buffer" });
      return null;
    }
  }

  function scheduleSound(name, contextTime) {
    if (typeof contextTime !== "number" || !Number.isFinite(contextTime)) {
      throw new TypeError("Scheduled audio time must be a finite AudioContext time");
    }
    if (Object.hasOwn(sounds, name)) return scheduleAsset(name, contextTime);
    return playSynthAt(name, contextTime);
  }

  function playSound(name) {
    if (Object.hasOwn(sounds, name)) return playAsset(name);
    return playSynth(name);
  }

  async function playMusic(track, { offset = 0, loop = false, when = null } = {}) {
    const buffer = typeof track === "string" ? await loadMusic(track) : track;
    if (!buffer || !Number.isFinite(buffer.duration) || buffer.duration <= 0) {
      throw new TypeError("Music track must be a URL or a decoded AudioBuffer");
    }
    const audioContext = ensureContext();
    if (!audioContext) throw new Error("Web Audio is not supported");
    if (when !== null && (!Number.isFinite(when) || when < 0)) {
      throw new RangeError("Scheduled music time must be a finite non-negative AudioContext time");
    }
    if (!await resumeContext()) throw new Error("AudioContext could not be resumed");

    stopSongSource();
    songBuffer = buffer;
    songLoop = Boolean(loop);
    songOffset = 0;
    songState = "paused";
    setSongPosition(offset);
    songState = "playing";
    if (!startSongSource(when ?? audioContext.currentTime)) return false;
    return true;
  }

  function pauseMusic() {
    if (songState !== "playing") return getSongTime();
    songOffset = getSongTime();
    songState = "paused";
    stopSongSource();
    return songOffset;
  }

  async function resumeMusic() {
    if (!songBuffer || songState !== "paused") return false;
    if (!await resumeContext()) return false;
    songState = "playing";
    return startSongSource();
  }

  function stopTrack() {
    stopSongSource();
    songOffset = 0;
    songState = "stopped";
    return true;
  }

  function getLatencyOffset() {
    return calibrationOffset * 1000;
  }

  function setLatencyOffset(milliseconds) {
    if (typeof milliseconds !== "number" || !Number.isFinite(milliseconds)) {
      throw new TypeError("Latency offset must be a finite number of milliseconds");
    }
    calibrationOffset = milliseconds / 1000;
    persistCalibration();
    return getLatencyOffset();
  }

  function calibrateLatency(tapTimeStamps, beatTimeStamps) {
    if (!Array.isArray(tapTimeStamps) || !Array.isArray(beatTimeStamps)
      || tapTimeStamps.length === 0 || tapTimeStamps.length !== beatTimeStamps.length
      || [...tapTimeStamps, ...beatTimeStamps].some((value) => !Number.isFinite(value))) {
      throw new TypeError("Calibration requires matching non-empty arrays of performance timestamps");
    }
    const offset = tapTimeStamps.reduce((total, tap, index) => total + tap - beatTimeStamps[index], 0)
      / tapTimeStamps.length;
    return setLatencyOffset(offset);
  }

  restoreCalibration();

  const unbindInteraction = bus.on("input:interaction", onInteraction);
  const unbindSounds = ["collision", "score", "win"].map((name) =>
    bus.on(`game:${name}`, () => {
      if (Object.hasOwn(sounds, name)) {
        void playAsset(name);
      } else {
        try {
          playSynth(name);
        } catch (error) {
          emitError(error, { sound: name });
        }
      }
    }),
  );
  documentRef?.addEventListener?.("visibilitychange", onVisibilityChange);

  return {
    setEnabled(value) {
      enabled = Boolean(value);
      applyGain(masterGain, enabled ? 1 : 0);
    },
    setVolume(channel, volume) {
      if (!CHANNELS.has(channel)) throw new RangeError(`Unknown audio channel "${channel}"`);
      if (typeof volume !== "number" || !Number.isFinite(volume) || volume < 0 || volume > 1) {
        throw new RangeError("Audio volume must be a number between 0 and 1");
      }
      channelState[channel].volume = volume;
      applyChannelGain(channel);
    },
    setMuted(channel, value) {
      if (!CHANNELS.has(channel)) throw new RangeError(`Unknown audio channel "${channel}"`);
      channelState[channel].muted = Boolean(value);
      applyChannelGain(channel);
    },
    setMusicEnabled(value) {
      musicEnabled = Boolean(value);
      if (musicEnabled) startMusic();
      else stopMusic();
    },
    unlock: resumeContext,
    getTime: () => context?.currentTime ?? 0,
    playSound,
    playBuffer,
    scheduleSound,
    createTestSong,
    loadMusic,
    releaseMusic(url) {
      decodedMusic.delete(url);
    },
    setEcho,
    playMusic,
    pauseMusic,
    resumeMusic,
    stopMusic: stopTrack,
    seekMusic: setSongPosition,
    getSongTime,
    getSongTimeAt,
    getLatencyOffset,
    setLatencyOffset,
    calibrateLatency,
    dispose() {
      if (disposed) return;
      disposed = true;
      unbindInteraction();
      for (const unbind of unbindSounds) unbind();
      documentRef?.removeEventListener?.("visibilitychange", onVisibilityChange);
      stopMusic();
      stopSongSource();
      for (const voice of [...voices]) voice.stop(0);
      songState = "stopped";
      const audioContext = context;
      context = null;
      if (audioContext) {
        try {
          Promise.resolve(audioContext.close()).catch((error) => emitError(error));
        } catch (error) {
          emitError(error);
        }
      }
      decodedSounds.clear();
      pendingSounds.clear();
      decodedMusic.clear();
      pendingMusic.clear();
    },
  };
}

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
  } = options;
  const AudioContextClass = globalThis.AudioContext ?? globalThis.webkitAudioContext;
  const documentRef = globalThis.document;
  const channelState = {
    sfx: { volume: readVolume("sfx"), muted: Boolean(muted.sfx), gain: null },
    music: { volume: readVolume("music"), muted: Boolean(muted.music), gain: null },
  };
  let context = null;
  let masterGain = null;
  let enabled = true;
  let musicEnabled = Boolean(music);
  let musicSource = null;
  let unlocked = false;
  let disposed = false;
  const decodedSounds = new Map();
  const pendingSounds = new Map();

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
      masterGain.connect(context.destination);
      for (const channel of CHANNELS) {
        const gain = context.createGain();
        channelState[channel].gain = gain;
        applyChannelGain(channel);
        gain.connect(masterGain);
      }
    } catch (error) {
      const failedContext = context;
      context = null;
      masterGain = null;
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

  function stopMusic() {
    if (!musicSource) return;
    const source = musicSource;
    musicSource = null;
    source.onended = null;
    source.stop();
    source.disconnect();
  }

  function startMusic() {
    if (!musicEnabled || !context || context.state !== "running" || musicSource || disposed) return;
    let source;
    try {
      source = context.createBufferSource();
      source.buffer = createMusicBuffer();
      source.loop = true;
      source.connect(channelState.music.gain);
      source.onended = () => {
        if (musicSource === source) musicSource = null;
      };
      musicSource = source;
      source.start();
    } catch (error) {
      if (musicSource === source) musicSource = null;
      source?.disconnect();
      emitError(error, { channel: "music" });
    }
  }

  function resumeContext() {
    const audioContext = ensureContext();
    if (!audioContext || documentRef?.hidden) return;
    if (audioContext.state === "running") {
      unlocked = true;
      startMusic();
      return;
    }

    let resumeResult;
    try {
      resumeResult = audioContext.resume();
    } catch (error) {
      emitError(error);
      return;
    }
    Promise.resolve(resumeResult)
      .then(() => {
        unlocked = true;
        startMusic();
      })
      .catch((error) => emitError(error));
  }

  function onInteraction() {
    resumeContext();
  }

  function onVisibilityChange() {
    if (!context || !unlocked || disposed) return;
    const audioContext = context;
    const operation = documentRef?.hidden ? "suspend" : "resume";
    Promise.resolve()
      .then(() => audioContext[operation]())
      .then(() => {
        if (!documentRef?.hidden) startMusic();
      })
      .catch((error) => emitError(error));
  }

  function playTone(frequency, duration, {
    type = "sine",
    endFrequency = frequency,
    peak = 0.08,
    offset = 0,
  } = {}) {
    if (!enabled || !context || context.state !== "running" || channelState.sfx.muted || channelState.sfx.volume === 0) {
      return false;
    }
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    const start = context.currentTime + offset;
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

  function playSound(name) {
    if (Object.hasOwn(sounds, name)) return playAsset(name);
    return playSynth(name);
  }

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
    playSound,
    dispose() {
      if (disposed) return;
      disposed = true;
      unbindInteraction();
      for (const unbind of unbindSounds) unbind();
      documentRef?.removeEventListener?.("visibilitychange", onVisibilityChange);
      stopMusic();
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
    },
  };
}

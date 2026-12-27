import { createAudioSystem } from "../../template/src/audio/index.js";
import { createAssetLoader } from "../../template/src/core/assets.js";
import { cameraGroundBasis } from "../../template/src/graphics/camera.js";
import { FALL_LANDS } from "./effects.mjs";

export const AUDIO_DEFAULTS = Object.freeze({ musicVolume: 0.8, effectsVolume: 0.8, muted: false });
export const VOICE_LIMIT = 24;

const LIBRARY = new URL("./assets/audio/", import.meta.url).href;
const TORCH_RANGE = 10;
const TORCH_VOICES = 3;
const HEARING = 11;
const MENU_LEVEL = 0.3;
const MIN_GAP = 0.03;

/**
 * One-shot sounds. `clips` is the number of recorded variants, `voices` how many may overlap, and `vary` the
 * random pitch range. Every clip is mastered to a similar loudness, so `gain` alone sets the mix.
 */
export const CUES = Object.freeze({
  ui: { clips: 2, gain: 0.22, voices: 2, vary: 0.03 },
  swing: { clips: 4, gain: 0.42, voices: 2, vary: 0.07 },
  draw: { clips: 3, gain: 0.2, voices: 2, vary: 0.06 },
  bow: { clips: 3, gain: 0.5, voices: 2, vary: 0.06 },
  cast: { clips: 3, gain: 0.5, voices: 2, vary: 0.06 },
  hit: { clips: 5, gain: 0.72, voices: 4, vary: 0.08 },
  arrowhit: { clips: 3, gain: 0.7, voices: 4, vary: 0.08 },
  bolthit: { clips: 3, gain: 0.66, voices: 4, vary: 0.08 },
  kill: { clips: 3, gain: 0.85, voices: 3, vary: 0.05 },
  hurt: { clips: 4, gain: 0.8, voices: 2, vary: 0.05 },
  dodge: { clips: 4, gain: 0.3, voices: 1, vary: 0.07 },
  raise: { clips: 4, gain: 0.2, voices: 1, vary: 0.07 },
  block: { clips: 5, gain: 0.75, voices: 2, vary: 0.07 },
  timed: { clips: 3, gain: 0.9, voices: 1, vary: 0.025 },
  guardbreak: { clips: 2, gain: 0.95, voices: 1, vary: 0.04 },
  counter: { clips: 3, gain: 1, voices: 1, vary: 0.04 },
  windup: { clips: 4, gain: 0.42, voices: 3, vary: 0.1 },
  bosswindup: { clips: 2, gain: 0.8, voices: 1, vary: 0.04 },
  death: { clips: 4, gain: 0.5, voices: 3, vary: 0.09 },
  fall: { clips: 2, gain: 0.45, voices: 3, vary: 0.08 },
  step: { clips: 6, gain: 0.22, voices: 3, vary: 0.07 },
  gold: { clips: 3, gain: 0.2, voices: 2, vary: 0.05 },
  item: { gain: 0.6, voices: 1 },
  levelup: { gain: 0.55, voices: 1 },
  bossdeath: { gain: 1, voices: 1 },
  seal: { gain: 0.9, voices: 1 },
  portal: { gain: 0.7, voices: 1 },
  victory: { gain: 0.8, voices: 1, quiet: 6 },
  fallen: { gain: 0.8, voices: 1, quiet: 5 },
});

/** Loops hold extra sound on both sides of the loop points, so MP3 padding never reaches the seam. */
const LOOP_START = 0.1;
export const LOOPS = Object.freeze({
  ambience: { length: 44, gain: 1.1 },
  torch: { length: 12, gain: 0.9 },
  "music-explore": { length: 92, gain: 1.35, channel: "music", fadeIn: 4, fadeOut: 1.5 },
  "music-boss": { length: 5443201 / 44100, gain: 0.6, channel: "music", fadeIn: 0.8, fadeOut: 4 },
});

const clipNames = Object.entries(CUES).map(([cue, { clips }]) => clips
  ? Array.from({ length: clips }, (_, index) => `${cue}-${index + 1}`) : [cue]);
export const CLIP_FILES = Object.freeze([...clipNames.flat(), ...Object.keys(LOOPS)]);

/** Encoded files start with a little silence that differs by browser; skip it so impacts are not late. */
export function findOnset(buffer) {
  const samples = buffer.getChannelData(0);
  const limit = Math.min(samples.length, Math.round(buffer.sampleRate * 0.15));
  for (let index = 0; index < limit; index += 1) {
    if (Math.abs(samples[index]) > 0.004) return index / buffer.sampleRate;
  }
  return 0;
}

const clamp = (value) => Math.max(0, Math.min(1, value));
const level = (value, fallback) => Number.isFinite(value) ? clamp(value) : fallback;

/** Fills in sound settings that are missing or unusable, as in saves made before the game had sound. */
export function readAudioSettings(saved = {}) {
  return { musicVolume: level(saved.musicVolume, AUDIO_DEFAULTS.musicVolume),
    effectsVolume: level(saved.effectsVolume, AUDIO_DEFAULTS.effectsVolume), muted: saved.muted === true };
}

/**
 * Plays the game's sound from its events. poseOf(id) returns an animated pose; actorOf(id) returns position and
 * boss or elite flags; stepsOf() counts the feet the drawn hero has put down. Every failure leaves the game silent rather than stopped.
 */
export function createGameAudio({ bus, poseOf, actorOf, stepsOf = () => null, random = Math.random, assets = createAssetLoader(),
  target = globalThis.window, now = () => performance.now() }) {
  const system = createAudioSystem(bus, { assets, limiter: true });
  const buffers = new Map();
  const onsets = new Map();
  const voices = [];
  const lastVariant = new Map();
  const lastPlayed = new Map();
  const beds = new Map();
  const torchVoices = new Map();
  const falling = new Map();
  let torches = [];
  let listener = { x: 0, z: 0, right: { x: 1, z: 0 } };
  let sealed = null;
  let foot = null;
  let quietUntil = 0;
  let requested = false;
  let interfaceReady = null;
  let warned = false;
  let disposed = false;

  function load() {
    if (requested || disposed) return;
    requested = true;
    // Fetch only: creating an AudioContext before a click makes browsers log a warning.
    for (const name of CLIP_FILES) assets.loadAudio(`${LIBRARY}${name}.mp3`).catch(() => {});
  }

  async function read(name) {
    try {
      const buffer = await system.loadMusic(`${LIBRARY}${name}.mp3`);
      if (disposed) return;
      if (!LOOPS[name]) onsets.set(name, findOnset(buffer));
      buffers.set(name, buffer);
    } catch { /* Already reported on the bus; this one sound stays silent. */ }
  }

  /** Decodes everything once, shortest first. Resolves when the interface sounds are ready. */
  function decode() {
    if (!requested || disposed) return Promise.resolve();
    if (!interfaceReady) {
      interfaceReady = Promise.all(["ui-1", "ui-2"].map(read));
      void interfaceReady.then(() => Promise.all(clipNames.flat().filter((name) => !buffers.has(name)).map(read)))
        .then(async () => { for (const name of Object.keys(LOOPS)) await read(name); });
    }
    return interfaceReady;
  }

  async function unlock() {
    const running = await system.unlock();
    if (running) void decode();
    return running;
  }

  function chooseVariant(cue, count) {
    if (!count) return cue;
    let index = Math.min(count - 1, Math.floor(random() * count));
    if (count > 1 && index === lastVariant.get(cue)) index = (index + 1) % count;
    lastVariant.set(cue, index);
    return `${cue}-${index + 1}`;
  }

  function placed({ x, z }) {
    const dx = x - listener.x, dz = z - listener.z;
    return { gain: 1 / (1 + (Math.hypot(dx, dz) / HEARING) ** 2),
      pan: Math.max(-0.6, Math.min(0.6, (dx * listener.right.x + dz * listener.right.z) / 14)) };
  }

  function drop(voice) {
    const index = voices.indexOf(voice);
    if (index >= 0) voices.splice(index, 1);
  }

  /** Plays one cue. `at` places it in the world; without it the sound is centred. */
  function play(cue, { at = null, gain = 1, rate = 1, delay = 0 } = {}) {
    const settings = CUES[cue];
    if (!settings) throw new RangeError(`Unknown sound "${cue}"`);
    const time = system.getTime();
    if (time - (lastPlayed.get(cue) ?? -1) < MIN_GAP) return false;
    const name = chooseVariant(cue, settings.clips);
    const buffer = buffers.get(name);
    if (!buffer) return false;
    const place = at ? placed(at) : { gain: 1, pan: 0 };
    const spread = settings.vary ?? 0;
    const same = voices.filter((voice) => voice.cue === cue);
    const oldest = same.length >= settings.voices ? same[0] : voices.length >= VOICE_LIMIT ? voices[0] : null;
    if (oldest) {
      oldest.handle.stop();
      drop(oldest);
    }
    const voice = { cue, handle: null };
    voice.handle = system.playBuffer(buffer, { gain: settings.gain * gain * place.gain * (1 - random() * spread * 2),
      rate: rate * (1 + (random() * 2 - 1) * spread), pan: place.pan, offset: onsets.get(name) ?? 0, delay,
      onEnded: () => drop(voice) });
    if (!voice.handle) return false;
    voices.push(voice);
    lastPlayed.set(cue, time);
    if (settings.quiet) quietUntil = time + settings.quiet;
    return true;
  }

  const seenAt = (id, fallback = null) => poseOf(id) ?? actorOf(id) ?? fallback;
  const pitchOf = (id) => {
    const actor = actorOf(id);
    return actor?.boss ? 0.8 : actor?.elite ? 0.9 : 1;
  };

  const unsubscribe = [
    bus.on("audio:error", ({ error }) => {
      if (!warned) console.warn("Some sound is unavailable; the game continues without it.", error);
      warned = true;
    }),
    bus.on("vault:attack:start", ({ attackerId, classId, boss }) => {
      if (attackerId === "hero") {
        if (classId === "warden") play("swing");
        else if (classId === "ranger") play("draw");
        return;
      }
      play(boss ? "bosswindup" : "windup", { at: seenAt(attackerId), rate: boss ? 1 : pitchOf(attackerId) });
    }),
    bus.on("vault:projectile:spawn", ({ kind }) => play(kind === "ranger" ? "bow" : "cast")),
    bus.on("vault:dodge:start", () => play("dodge")),
    bus.on("vault:guard:raise", () => play("raise")),
    bus.on("vault:guard:block", () => play("block")),
    bus.on("vault:guard:timed", () => play("timed")),
    bus.on("vault:guard:break", () => play("guardbreak")),
    bus.on("vault:impact", ({ targetId, amount, x, z, killing, projectileKind, blocked, counter }) => {
      if (targetId === "hero") {
        // The shield has already sounded; the ordinary hurt would only blur it.
        if (blocked && !killing) return;
        play("hurt", { gain: killing ? 1.2 : 1, rate: killing ? 0.85 : 1 });
        if (killing) play("fallen", { delay: 0.35 });
        return;
      }
      const at = seenAt(targetId, { x, z }), heavy = amount >= 25;
      if (counter) {
        // One sound for the whole strike, even when it reaches several enemies.
        play("counter", { at });
        if (killing) play("kill", { at, rate: pitchOf(targetId), gain: 0.5 });
        return;
      }
      const cue = projectileKind === "ranger" ? "arrowhit" : projectileKind === "arcanist" ? "bolthit" : "hit";
      play(cue, { at, rate: pitchOf(targetId) * (heavy ? 0.94 : 1), gain: killing ? 0.75 : heavy ? 1.15 : 1 });
      if (killing) play("kill", { at, rate: pitchOf(targetId) });
    }),
    bus.on("vault:enemy:death", ({ id, x, z }) => {
      const boss = Boolean(actorOf(id)?.boss);
      falling.set(id, { x, z, boss });
      play(boss ? "bossdeath" : "death", { at: { x, z }, rate: boss ? 1 : pitchOf(id), delay: 0.04 });
      play("gold", { delay: 0.3, gain: boss ? 1.6 : 1 });
    }),
    bus.on("rpg:level:up", ({ ownerId }) => { if (ownerId === "hero") play("levelup", { delay: 0.2 }); }),
  ];

  function startLoop(name, options) {
    const { length, gain, channel = "sfx" } = LOOPS[name];
    const buffer = buffers.get(name);
    if (!buffer) return null;
    return system.playBuffer(buffer, { channel, loop: true, loopStart: LOOP_START, loopEnd: LOOP_START + length,
      offset: LOOP_START, ...options, gain: gain * options.gain });
  }

  function setBed(name, amount) {
    const settings = LOOPS[name];
    const bed = beds.get(name);
    if (!bed) {
      if (amount <= 0) return;
      const voice = startLoop(name, { gain: amount, fadeIn: settings.fadeIn ?? 1.5 });
      if (voice) beds.set(name, { voice, amount });
    } else if (amount <= 0) {
      bed.voice.stop(settings.fadeOut ?? 1);
      beds.delete(name);
    } else if (bed.amount !== amount) {
      bed.voice.setGain(settings.gain * amount, 0.6);
      bed.amount = amount;
    }
  }

  function updateTorches(scale) {
    const audible = torches.map((torch) => {
      const dx = torch.x - listener.x, dz = torch.z - listener.z;
      return { torch, gain: clamp(1 - Math.hypot(dx, dz) / TORCH_RANGE) ** 2 * scale, pan: placed(torch).pan };
    }).filter(({ gain }) => gain > 0.004).sort((a, b) => b.gain - a.gain).slice(0, TORCH_VOICES);
    for (const [torch, { voice }] of torchVoices) {
      if (audible.some((entry) => entry.torch === torch)) continue;
      voice.stop(0.4);
      torchVoices.delete(torch);
    }
    for (const { torch, gain, pan } of audible) {
      const current = torchVoices.get(torch);
      if (!current) {
        const offset = LOOP_START + random() * (LOOPS.torch.length - 1);
        const voice = startLoop("torch", { gain, pan, offset, fadeIn: 0.6 });
        if (voice) torchVoices.set(torch, { voice, gain, pan });
        continue;
      }
      // Skip changes too small to hear, so the browser is not handed an automation event every frame.
      if (Math.abs(current.gain - gain) > 0.01 * scale) {
        current.voice.setGain(LOOPS.torch.gain * gain, 0.15);
        current.gain = gain;
      }
      if (Math.abs(current.pan - pan) > 0.02) {
        current.voice.setPan(pan);
        current.pan = pan;
      }
    }
  }

  function updateSteps() {
    const pose = poseOf("hero");
    if (!pose) { foot = null; return; }
    const next = stepsOf();
    if (foot !== null && next !== null && next !== foot && pose.speed > 0.4) play("step");
    foot = next;
  }

  function updateFalls() {
    for (const [id, { x, z, boss }] of falling) {
      const pose = poseOf(id);
      if (pose && pose.death < FALL_LANDS) continue;
      falling.delete(id);
      if (pose) play("fall", { at: { x, z }, rate: boss ? 0.75 : pitchOf(id), gain: boss ? 2 : 1 });
    }
  }

  const buttonOf = (event) => event.target?.closest?.("button:not(:disabled):not([aria-disabled='true'])");
  async function onGesture(event) {
    const pressed = event.type === "click" && buttonOf(event) ? now() : null;
    if (buffers.has("ui-1") && pressed !== null && play("ui")) return;
    if (!await unlock() || pressed === null) return;
    // The click that starts the sound still gets its own, unless decoding takes long enough to feel late.
    await decode();
    if (now() - pressed < 200) play("ui");
  }
  const gestures = ["pointerdown", "click", "keydown", "touchend"];
  for (const type of gestures) target?.addEventListener?.(type, onGesture, { capture: true, passive: true });

  return {
    load,
    unlock,
    play,
    /** Applies { musicVolume, effectsVolume, muted }; volumes run from 0 to 1. */
    apply(saved) {
      const { musicVolume, effectsVolume, muted } = readAudioSettings(saved);
      // Squared, so the slider follows how loud it sounds.
      system.setVolume("music", musicVolume ** 2);
      system.setVolume("sfx", effectsVolume ** 2);
      system.setEnabled(!muted);
    },
    /** Starts a zone with its torch positions; forgets everything tied to the last one. */
    enterZone(places) {
      torches = places;
      for (const { voice } of torchVoices.values()) voice.stop(0.4);
      torchVoices.clear();
      falling.clear();
      sealed = null;
      foot = null;
    },
    /** Call once per drawn frame, including while paused or during hit-stop. */
    frame({ x, z, yaw, boss = false, paused = false }) {
      listener = { x, z, right: cameraGroundBasis(yaw).right };
      if (sealed === false && boss) play("seal");
      sealed = boss;
      const scale = paused ? MENU_LEVEL : 1;
      const music = system.getTime() < quietUntil ? 0 : scale;
      setBed("ambience", scale);
      setBed("music-boss", boss ? music : 0);
      setBed("music-explore", boss ? 0 : music);
      updateTorches(scale);
      if (!paused) {
        updateSteps();
        updateFalls();
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const type of gestures) target?.removeEventListener?.(type, onGesture, { capture: true });
      for (const stop of unsubscribe) stop();
      system.dispose();
      voices.length = 0;
      beds.clear();
      torchVoices.clear();
      buffers.clear();
    },
    get voiceCount() { return voices.length; },
  };
}

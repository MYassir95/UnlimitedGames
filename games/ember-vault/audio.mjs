import { createAudioSystem } from "../../template/src/audio/index.js";
import { createAssetLoader } from "../../template/src/core/assets.js";
import { cameraGroundBasis } from "../../template/src/graphics/camera.js";
import { FALL_LANDS } from "./effects.mjs";
import { createFightSignals } from "./fight-signals.mjs";
import { AREA_SOUNDS, clipsOf, CUES, filesOf, FOE_SOUNDS, LOOP_START, LOOPS, PLACES, SHARED_FILES, SKILL_SOUNDS } from "./sound-library.mjs";

export const AUDIO_DEFAULTS = Object.freeze({ musicVolume: 0.8, effectsVolume: 0.8, muted: false });
export const VOICE_LIMIT = 24;

const LIBRARY = new URL("./assets/audio/", import.meta.url).href;
const TORCH_RANGE = 10;
const TORCH_VOICES = 3;
const HEARING = 11;
const MENU_LEVEL = 0.3;
const MIN_GAP = 0.03;
/** The music's share while a heavy blow is heard. */
const DUCKED = 0.65;
/** While an enemy begins a blow, less important effects fall to this share for this many seconds. */
const YIELD = { share: 0.6, seconds: 0.4 };
/** An enemy's warning is never quieter than this share, however far he stands. */
const WARNING_FLOOR = 0.6;
/** What gives way when too much sounds at once: the lowest first. */
const RANK = { little: 0, plain: 1, warning: 2 };
/** Seconds the drums play on after the last enemy is gone, so a fight between two rooms stays one fight. */
const CALM_AFTER = 4;
/** Below this share of health the heartbeat is heard. */
const FAINT = 0.3;
/** Seconds between sounds from somewhere out of sight. */
const FAR = { first: 8, least: 14, spread: 20 };

/** Encoded files start with a little silence that differs by browser; skip it so impacts are not late. */
export function findOnset(buffer) {
  const samples = buffer.getChannelData(0);
  const limit = Math.min(samples.length, Math.round(buffer.sampleRate * 0.15));
  for (let index = 0; index < limit; index += 1) {
    if (Math.abs(samples[index]) > 0.004) return index / buffer.sampleRate;
  }
  return 0;
}

/** Seconds between two refusals, since a held key asks again and again. */
const REFUSED_GAP = 0.35;
/** A trap is heard from this many metres away. */
const TRAP_RANGE = 15;
/** Every guardian turns with the same roar, from a body of its own size. */
const TURN_RATES = { "hollow-king": 1.14, "vault-heart": 0.84 };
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
  const traps = new Map();
  let torches = [];
  let listener = { x: 0, z: 0, right: { x: 1, z: 0 } };
  let sealed = null;
  let foot = null;
  let quietUntil = 0;
  let duckUntil = 0;
  let place = PLACES[0];
  let calmAt = 0;
  let yieldUntil = 0;
  let refusedAt = -Infinity;
  let inView = null;
  let heat = 0;
  /** A guardian is being shown: silence under the camera, and his music waits for the blow with which he greets. */
  let greeting = false;
  let farAt = FAR.first;
  let requested = false;
  let settled = null;
  let interfaceReady = null;
  let warned = false;
  let disposed = false;

  function load() {
    if (requested || disposed) return;
    requested = true;
    // Fetch only: creating an AudioContext before a click makes browsers log a warning.
    fetchAhead([...SHARED_FILES, ...filesOf(place)]);
  }

  const urlOf = (name) => `${LIBRARY}${name}.mp3`;
  function fetchAhead(names) {
    for (const name of names) assets.loadAudio(urlOf(name)).catch(() => {});
  }

  async function read(name) {
    try {
      const buffer = await system.loadMusic(urlOf(name));
      if (disposed) return;
      // The hero may have moved on while this was being decoded.
      if (!SHARED_FILES.includes(name) && !filesOf(place).includes(name)) { system.releaseMusic(urlOf(name)); return; }
      if (!LOOPS[name]) onsets.set(name, findOnset(buffer));
      buffers.set(name, buffer);
    } catch { /* Already reported on the bus; this one sound stays silent. */ }
  }

  /** Decodes everything once, shortest first. Resolves when the interface sounds are ready. */
  function decode() {
    if (!requested || disposed) return Promise.resolve();
    if (!interfaceReady) {
      interfaceReady = Promise.all(["ui-1", "ui-2"].map(read));
      settled = interfaceReady.then(() => Promise.all(SHARED_FILES.filter((name) => !buffers.has(name)).map(read)));
      void settled.then(bringPlace);
    }
    return interfaceReady;
  }

  /** Decodes what belongs to this place, one file after the other: long music would otherwise stall a slow computer. */
  async function bringPlace() {
    const here = place;
    for (const name of filesOf(here)) {
      if (place !== here || disposed) return;
      if (!buffers.has(name)) await read(name);
    }
  }

  /** Decoded music is large, about ten times its file, so only one place is held at a time. */
  function moveTo(next) {
    if (next === place) return;
    for (const name of filesOf(place)) {
      buffers.delete(name);
      onsets.delete(name);
      system.releaseMusic(urlOf(name));
    }
    place = next;
    if (requested) fetchAhead(filesOf(place));
    if (settled) void settled.then(bringPlace);
  }

  async function unlock() {
    const running = await system.unlock();
    if (running) void decode();
    return running;
  }

  function chooseVariant(cue) {
    const names = clipsOf(cue), count = names.length;
    let index = Math.min(count - 1, Math.floor(random() * count));
    if (count > 1 && index === lastVariant.get(cue)) index = (index + 1) % count;
    lastVariant.set(cue, index);
    return names[index];
  }

  function placed({ x, z }, side = 0.6) {
    const dx = x - listener.x, dz = z - listener.z, aside = dx * listener.right.x + dz * listener.right.z;
    return { gain: 1 / (1 + (Math.hypot(dx, dz) / HEARING) ** 2), pan: Math.max(-side, Math.min(side, aside * side / 8.4)) };
  }

  function drop(voice) {
    const index = voices.indexOf(voice);
    if (index >= 0) voices.splice(index, 1);
  }

  /** The voice that ends so another can begin: the oldest of the least important, or null if all matter more. */
  function leastOf(rank) {
    const lowest = Math.min(...voices.map((voice) => voice.rank));
    return lowest <= rank ? voices.find((voice) => voice.rank === lowest) : null;
  }

  /** For a moment everything less important steps back, so an enemy's warning is heard in the middle of a fight. */
  function stepBack(time) {
    if (time >= yieldUntil) for (const { handle, rank, gain } of voices) if (rank < RANK.warning) handle.setGain(gain * YIELD.share, 0.06);
    yieldUntil = time + YIELD.seconds;
  }
  function comeBack(time) {
    if (!yieldUntil || time < yieldUntil) return;
    yieldUntil = 0;
    for (const { handle, rank, gain } of voices) if (rank < RANK.warning) handle.setGain(gain, 0.25);
  }

  /**
   * Plays one cue. `at` places it in the world; without it the sound is centred. `warns` marks an enemy's warning, which
   * others make room for. Signals keep their loudness at any distance.
   */
  function play(cue, { at = null, gain = 1, rate = 1, delay = 0, warns = false } = {}) {
    const settings = CUES[cue];
    if (!settings) throw new RangeError(`Unknown sound "${cue}"`);
    const time = system.getTime();
    if (time - (lastPlayed.get(cue) ?? -1) < MIN_GAP) return false;
    const name = chooseVariant(cue);
    const buffer = buffers.get(name);
    if (!buffer) return false;
    const rank = warns || settings.signal ? RANK.warning : RANK[settings.rank ?? "plain"];
    const place = at ? placed(at, settings.signal ? 0.95 : 0.6) : { gain: 1, pan: 0 };
    if (settings.signal) place.gain = 1;
    else if (warns) place.gain = Math.max(WARNING_FLOOR, place.gain);
    const spread = settings.vary ?? 0;
    const same = voices.filter((voice) => voice.cue === cue && voice.rank <= rank), full = voices.length >= VOICE_LIMIT;
    const least = same.length >= settings.voices ? same[0] : full ? leastOf(rank) : null;
    if (full && !least) return false;
    if (least) {
      least.handle.stop();
      drop(least);
    }
    if (rank === RANK.warning) stepBack(time);
    const own = settings.gain * gain * place.gain * (1 - random() * spread * 2);
    const voice = { cue, rank, gain: own, handle: null };
    voice.handle = system.playBuffer(buffer, { gain: rank < RANK.warning && time < yieldUntil ? own * YIELD.share : own,
      rate: rate * (1 + (random() * 2 - 1) * spread), pan: place.pan, offset: onsets.get(name) ?? 0, delay, echo: !settings.dry,
      onEnded: () => drop(voice) });
    if (!voice.handle) return false;
    voices.push(voice);
    lastPlayed.set(cue, time);
    if (settings.quiet) quietUntil = Math.max(quietUntil, time + settings.quiet);
    if (settings.duck) duckUntil = Math.max(duckUntil, time + settings.duck);
    return true;
  }

  /** The guardian's music comes in at once, on his first blow. */
  function meet() {
    greeting = false;
    setBed(`guardian-${place.name}`, 1, { fadeIn: 0.12 });
  }

  const signals = createFightSignals(play);
  const seenAt = (id, fallback = null) => poseOf(id) ?? actorOf(id) ?? fallback;
  const pitchOf = (id) => {
    const actor = actorOf(id);
    return actor?.boss ? 0.8 : actor?.elite ? 0.9 : 1;
  };

  const playOwn = ([cue, gain, rate], at, id, warns = false) => play(cue, { at, gain, rate: rate * pitchOf(id), warns });

  /** Several traps may move in one step. Only the nearest is heard, and none from another room. */
  function hearTrap(cue, points) {
    for (const at of points) {
      const far = Math.hypot(at.x - listener.x, at.z - listener.z);
      if (far < Math.min(TRAP_RANGE, traps.get(cue)?.far ?? Infinity)) traps.set(cue, { at, far });
    }
  }
  function updateTraps() {
    for (const [cue, { at, far }] of traps) play(cue, { at, gain: 1 - (far / TRAP_RANGE) ** 2 });
    traps.clear();
  }

  const unsubscribe = [
    bus.on("audio:error", ({ error }) => {
      if (!warned) console.warn("Some sound is unavailable; the game continues without it.", error);
      warned = true;
    }),
    bus.on("vault:attack:start", ({ attackerId, classId, boss, attack, again, x, z }) => {
      if (attackerId === "hero") {
        if (classId === "warden") play("swing");
        else if (classId === "ranger") play("draw");
        return;
      }
      // What lies on the ground after its owner has fallen warns from where it lies.
      const at = seenAt(attackerId, { x, z }), own = boss ? null : FOE_SOUNDS[attack]?.start;
      if (inView && !inView(at)) play("flank", { at });
      if (again) play("echo", { at, warns: true });
      else if (own) playOwn(own, at, attackerId, true);
      else play(boss ? "bosswindup" : "windup", { at, rate: boss ? 1 : pitchOf(attackerId), warns: true });
    }),
    bus.on("vault:attack:strike", ({ attackerId, boss, area, attack }) => {
      if (boss && greeting) meet();
      const at = area ?? seenAt(attackerId), elite = Boolean(actorOf(attackerId)?.elite), own = FOE_SOUNDS[attack];
      if (boss) play("slam", { at });
      else if (own) { if (own.strike) playOwn(own.strike, at, attackerId); }
      else if (elite) play("slam", { at, gain: 0.5, rate: 1.25 });
      else play("swing", { at, rate: 0.85 });
    }),
    bus.on("vault:dodge:start", () => play("dodge")),
    // A block has its own sound, and the shield's edge rings louder than the hush of a near miss.
    bus.on("vault:evaded", ({ blocked } = {}) => { if (!blocked) play("evade"); }),
    bus.on("vault:shield:raise", () => play("raise")),
    bus.on("vault:shield:block", () => play("block")),
    bus.on("vault:shield:timed", () => play("timed")),
    bus.on("vault:shield:break", () => play("guardbreak")),
    bus.on("vault:stagger", ({ targetId }) => play("stagger", { at: seenAt(targetId), rate: pitchOf(targetId) })),
    bus.on("vault:ward:raised", () => play("ward")),
    bus.on("vault:shell:raised", () => play("ward", { rate: 0.8 })),
    bus.on("vault:ward:struck", ({ broken }) => play(broken ? "shatter" : "wardhit")),
    bus.on("vault:shell:broken", () => { play("shatter"); play("gold", { delay: 0.1 }); }),
    bus.on("vault:gold:lost", () => play("gold", { delay: 0.08, rate: 0.72 })),
    bus.on("vault:last-stand", () => play("laststand")),
    bus.on("vault:skill:refused", ({ reason } = {}) => {
      const time = system.getTime();
      if (time - refusedAt < REFUSED_GAP) return;
      refusedAt = time;
      if (reason === "focus") signals.refusedForFocus(time);
      play(reason === "focus" ? "drained" : "refuse");
    }),
    bus.on("vault:zone:entered", () => play("arrive", { delay: 0.25 })),
    bus.on("vault:projectile:spawn", ({ kind, charge, attack, team, x, z }) => {
      if (team === "enemy") {
        play(kind === "ranger" ? "bow" : "cast", { at: { x, z }, rate: 0.9 });
        return;
      }
      // The arrows of a skill leave with the sound of the skill.
      if (!SKILL_SOUNDS[attack]) play(charge === 1 ? "loose" : kind === "ranger" ? "bow" : "cast");
    }),
    ...["cast", "land"].map((moment) => bus.on(`vault:skill:${moment}`, ({ skill }) => {
      const cue = SKILL_SOUNDS[skill]?.[moment];
      if (cue) play(cue);
    })),
    ...["created", "tick", "burst"].map((moment) => bus.on(`vault:area:${moment}`, ({ kind, x, z, charged, lit }) => {
      const at = { x, z }, cue = lit ? "orbburst" : AREA_SOUNDS[kind]?.[moment];
      if (cue) play(cue, { at });
      if (charged && moment === "created") play("orbarm", { at, delay: charged.arm });
    })),
    bus.on("vault:pinned", ({ id, x, z, crash }) => {
      const at = { x, z };
      if (crash) { play("reel", { at }); return; }
      play("pinwall", { at });
      // A guardian strikes the wall like anyone else, but nothing holds him there.
      if (!actorOf(id)?.boss) play("pinned", { at, delay: 0.12, rate: pitchOf(id) });
    }),
    bus.on("vault:impact", ({ targetId, amount, x, z, killing, projectileKind, blocked, counter }) => {
      if (targetId === "hero") {
        // The shield has already sounded.
        if (blocked === "block" && !killing) return;
        play("hurt", { gain: killing ? 1.2 : 1, rate: killing ? 0.85 : 1 });
        if (killing) play("fallen", { delay: 0.35 });
        return;
      }
      const at = seenAt(targetId, { x, z }), heavy = amount >= 25;
      const cue = projectileKind === "ranger" ? "arrowhit" : projectileKind === "arcanist" ? "bolthit" : "hit";
      if (counter) play("counter", { at, rate: pitchOf(targetId) });
      else play(cue, { at, rate: pitchOf(targetId) * (heavy ? 0.94 : 1), gain: killing ? 0.75 : heavy ? 1.15 : 1 });
      if (killing) play("kill", { at, rate: pitchOf(targetId) });
    }),
    bus.on("vault:enemy:death", ({ id, x, z }) => {
      const boss = Boolean(actorOf(id)?.boss);
      falling.set(id, { x, z, boss });
      play(boss ? "bossdeath" : "death", { at: { x, z }, rate: boss ? 1 : pitchOf(id), delay: 0.04 });
      play("gold", { delay: 0.3, gain: boss ? 1.6 : 1 });
    }),
    bus.on("rpg:level:up", ({ ownerId }) => { if (ownerId === "hero") play("levelup", { delay: 0.2 }); }),
    bus.on("vault:event:start", ({ kind, x, z }) => play(kind === "champion" || kind === "bell" ? "wake" : "unseal", { at: { x, z } })),
    bus.on("vault:event:end", ({ kind, x, z, lost }) => { if (lost) play("shatter", { at: { x, z } }); else if (kind !== "shrine") play("chest", { at: { x, z }, delay: 0.5 }); }),
    bus.on("vault:enemy:block", ({ ward, x, z }) => play(ward ? "shatter" : "clang", { at: { x, z } })),
    bus.on("vault:enemy:heal", ({ x, z }) => play("leech", { at: { x, z } })),
    bus.on("vault:guardian:phase", ({ id }) => play("turn", { at: seenAt(id), rate: TURN_RATES[actorOf(id)?.kind] ?? 1 })),
    // Raised by its leader, it first lies where it fell; its own fall is over by then.
    bus.on("vault:enemy:join", ({ id, x, z }) => actorOf(id)?.returned ? play("regrave", { at: { x, z }, delay: 0.45 }) : play("rise", { at: { x, z } })),
    // After the burst or the wall that earned it, or nobody would hear it.
    bus.on("vault:focus:returned", () => play("refund", { delay: 0.22 })),
    bus.on("vault:oath", () => play("oath")),
    bus.on("vault:hazard:warn", ({ kind, points }) => hearTrap(`${kind}-warn`, points)),
    bus.on("vault:hazard:strike", ({ kind, points }) => hearTrap(kind, points)),
  ];

  function startLoop(name, options) {
    const { length, gain, channel = "sfx" } = LOOPS[name];
    const buffer = buffers.get(name);
    if (!buffer) return null;
    return system.playBuffer(buffer, { channel, loop: true, loopStart: LOOP_START, loopEnd: LOOP_START + length,
      offset: LOOP_START, ...options, gain: gain * options.gain });
  }

  /** Plays exactly these loops, each at its level. Whatever else is playing fades out, within `fadeOut` seconds if given. */
  function setBeds(wanted, { fadeOut = Infinity } = {}) {
    for (const name of [...beds.keys()]) if (!(name in wanted)) setBed(name, 0);
    for (const name in wanted) setBed(name, wanted[name], LOOPS[name].channel === "music" ? { fadeOut: Math.min(fadeOut, LOOPS[name].fadeOut) } : {});
  }

  /** The second drum of a guardian's fight starts in step with his music, whenever that began. */
  function inStep(name) {
    const { length, follows } = LOOPS[name], lead = follows && beds.get(follows);
    return lead ? LOOP_START + Math.max(0, system.getTime() - lead.voice.startedAt) % length : LOOP_START;
  }

  function setBed(name, amount, fades = {}) {
    const settings = { ...LOOPS[name], ...fades };
    const bed = beds.get(name);
    if (!bed) {
      if (amount <= 0) return;
      const voice = startLoop(name, { gain: amount, offset: inStep(name), fadeIn: settings.fadeIn ?? 1.5 });
      if (voice) beds.set(name, { voice, amount });
    } else if (amount <= 0) {
      bed.voice.stop(settings.fadeOut ?? 1);
      beds.delete(name);
    } else if (bed.amount !== amount) {
      bed.voice.setGain(settings.gain * amount, amount < bed.amount ? 0.15 : 0.9);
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

  /** Now and then something moves out of sight. A fight has enough to listen to. */
  function updateFar(time, busy) {
    if (busy) farAt = Math.max(farAt, time + FAR.first);
    if (time < farAt) return;
    const angle = random() * Math.PI * 2;
    play(`far-${place.name}`, { at: { x: listener.x + Math.cos(angle) * 9, z: listener.z + Math.sin(angle) * 9 }, gain: 0.7 + random() * 0.6 });
    farAt = time + FAR.least + random() * FAR.spread;
  }

  /** How hard the drums play: a straggler alone is no battle, an elite is. They never ease off before the fight is over. */
  function updateHeat(time, foes, boss) {
    if (boss) heat = 0;
    else if (foes.length) {
      calmAt = time + CALM_AFTER;
      heat = Math.max(heat, Math.min(1, 0.45 + 0.15 * foes.length + (foes.some(({ elite }) => elite) ? 0.3 : 0)));
    } else if (time >= calmAt) heat = 0;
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
    enterZone(positions, floor = 1) {
      moveTo(PLACES[Math.min(PLACES.length, Math.max(1, floor)) - 1]);
      system.setEcho(place.echo);
      torches = positions;
      heat = 0;
      farAt = system.getTime() + FAR.first;
      for (const { voice } of torchVoices.values()) voice.stop(0.4);
      torchVoices.clear();
      falling.clear();
      traps.clear();
      sealed = null;
      greeting = false;
      foot = null;
    },
    /**
     * Call once per drawn frame, including while paused or during hit-stop. `foes` are the enemies close enough to
     * fight and `health` is the hero's share of it. `world` holds the rules of the fight, and `seen` tells whether a
     * point is in the picture. `scene` is the name of the staged moment on the screen, if any.
     */
    frame({ x, z, yaw, boss = false, paused = false, foes = [], health = 1, world = null, seen = null, scene = null }) {
      inView = seen;
      listener = { x, z, right: cameraGroundBasis(yaw).right };
      if (sealed === false && boss) {
        play("seal");
        greeting = scene === "guardian";
        if (greeting) play("dread");
      } else if (greeting && scene !== "guardian") {
        // Cut short by the player, or his blow never came.
        voices.find(({ cue }) => cue === "dread")?.handle.stop(0.15);
        meet();
      }
      sealed = boss;
      const scale = paused ? MENU_LEVEL : 1;
      const time = system.getTime(), music = time < quietUntil ? 0 : time < duckUntil ? scale * DUCKED : scale;
      if (!paused) updateHeat(time, foes, boss);
      const { name } = place, second = foes.some((foe) => foe.boss && foe.phase === 2), silent = greeting || time < quietUntil;
      const guardian = boss && !greeting ? music : 0;
      comeBack(time);
      setBeds({ [`ambience-${name}`]: scale, [`music-${name}`]: boss ? 0 : music,
        [`fight-${name}`]: boss ? 0 : music * heat, [`guardian-${name}`]: guardian * (second ? 1.15 : 1), [`turned-${name}`]: second ? guardian : 0,
        // In steps, so the browser is not handed a new level with every point of health.
        heartbeat: paused || health <= 0 || health >= FAINT ? 0 : 0.5 + Math.ceil((1 - health / FAINT) * 5) / 10 }, silent ? { fadeOut: 0.9 } : {});
      updateTorches(scale);
      if (!paused) {
        if (world) signals.update(world, { time, health, fighting: foes.length > 0 });
        updateTraps();
        updateSteps();
        updateFalls();
        updateFar(time, boss || heat > 0 || time < quietUntil);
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

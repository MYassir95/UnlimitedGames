/**
 * Measures how well enemy warnings are heard in the busiest fights. It fights by the game's own rules, records what the
 * game plays, and mixes that down from the real files. Needs ffmpeg.
 *
 *   node games/ember-vault/tools/sounds/mix.mjs [--save=folder]
 *
 * For each warning it compares its loudest octave with everything else in that octave, music included, over the first
 * 0.35 s. Around 0 dB it is as loud as all the rest together; below about -10 dB it is likely lost. The room's echo and
 * the limiter are left out, so peaks are what the limiter is given.
 */
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createRng } from "../../../../template/src/procgen/index.js";
import { createGameAudio } from "../../audio.mjs";
import { createEnemy } from "../../sim/enemies.mjs";
import { STEP } from "../../sim/world.mjs";
import { arena, plain } from "../builds.mjs";
import { band, decode, encode, RATE } from "./kit.mjs";

const LIBRARY = fileURLToPath(new URL("../../assets/audio/", import.meta.url)), SECONDS = 45, WINDOW = 0.35, LOST = -10;
const OCTAVES = [250, 500, 1000, 2000, 4000].map((middle) => [middle / Math.SQRT2, middle * Math.SQRT2]);
const db = (value) => 20 * Math.log10(value + 1e-9);
const files = new Map();
const clip = (name) => files.get(name) ?? files.set(name, decode(join(LIBRARY, `${name}.mp3`))).get(name);

/** An AudioContext that writes down what it is asked to play. */
function recorder() {
  const played = [], clock = { time: 0, warning: false };
  const node = (extra) => ({ connect(to) { this.to = to; }, disconnect() {}, ...extra });
  const param = (value) => ({ value, steps: [], setValueAtTime(to, at) { this.value = to; this.steps.push({ at, to, over: 0 }); },
    setTargetAtTime(to, at, over) { this.steps.push({ at, to, over }); }, cancelScheduledValues(from) { this.steps = this.steps.filter(({ at }) => at < from); } });
  class Context {
    state = "suspended"; sampleRate = RATE; destination = node({});
    get currentTime() { return clock.time; }
    createGain() { return node({ gain: param(1) }); }
    createStereoPanner() { return node({ pan: { value: 0 } }); }
    createDynamicsCompressor() { return node({ threshold: {}, knee: {}, ratio: {}, attack: {}, release: {} }); }
    createBufferSource() {
      return node({ playbackRate: { value: 1 }, start(at, offset) { played.push(Object.assign(this, { at, offset, end: Infinity, over: false, warning: clock.warning })); }, stop(at) { this.end = at; } });
    }
    async decodeAudioData(bytes) { const name = new TextDecoder().decode(bytes); return { name, sampleRate: RATE, getChannelData: () => clip(name) }; }
    async resume() { this.state = "running"; }
    async close() {}
  }
  return { played, clock, Context };
}

/** Everyone fights on without falling, a guardian through both his patterns, and the pack is refilled, so the noise never lets up. */
async function record({ classId, floor, pack }) {
  const world = arena(plain(classId), floor), { hero, zone, bus } = world, { played, clock, Context } = recorder(), rng = createRng("mix");
  const target = new EventTarget(), full = hero.hp;
  let steps = 0, walked = 0, joined = 0, asked = 0;
  globalThis.AudioContext = Context;
  // The game's own listener runs between these two.
  bus.on("vault:attack:start", ({ attackerId }) => { clock.warning = attackerId !== "hero"; asked += clock.warning; });
  const audio = createGameAudio({ bus, target, random: () => rng.next(), poseOf: (id) => id === "hero" ? { ...hero, speed: 4, death: 0 } : null, actorOf: (id) => world.actors.get(id), stepsOf: () => steps,
    assets: { loadAudio: async (url) => new TextEncoder().encode(url.match(/([^/]+)\.mp3$/)[1]).buffer } });
  bus.on("vault:attack:start", () => { clock.warning = false; });
  audio.apply({});
  audio.load();
  audio.enterZone([], floor);
  await audio.unlock();
  await new Promise((resolve) => { setTimeout(resolve, 300); });
  if (pack) Object.assign(zone, { arenaLocked: false, bossDefeated: true }), zone.boss.hp = 0;
  const refill = () => {
    const alive = world.enemies.filter(({ hp }) => hp > 0).length;
    for (let i = alive; i < pack; i++) {
      const angle = rng.next() * Math.PI * 2, kind = ["husk", "archer", "acolyte", "stalker", "bulwark"][joined % 5];
      world.join(createEnemy({ id: `foe-${joined++}`, kind, level: floor, point: { x: hero.x + Math.cos(angle) * 5, z: hero.z + Math.sin(angle) * 5 } }));
    }
  };
  for (let i = 0; i < SECONDS / STEP; i++) {
    if (pack && i % 60 === 0) refill();
    const from = { x: hero.x, z: hero.z }, distance = (foe) => Math.hypot(foe.x - hero.x, foe.z - hero.z);
    const foe = world.enemies.filter(({ hp }) => hp > 0).sort((a, b) => distance(a) - distance(b))[0], near = foe && distance(foe) < world.stats.range * 0.85;
    const due = i % 3 === 0 && [...world.enemyAttacks.values()].some(({ windup }) => windup > 0 && windup < 0.16);
    world.update(STEP, { cursor: foe, attack: true, dodge: due, skill: ["ultimate", "skill2", "skill1", "secondary"].find((slot) => world.skills.canCast(slot)), holdGround: near, walkTo: near || !foe ? null : { x: foe.x, z: foe.z } });
    hero.hp = Math.max(hero.hp, full * 0.6);
    hero.focus = Math.max(hero.focus, 40);
    if (!pack) zone.boss.hp = Math.max(zone.boss.hp, zone.boss.maxHp * (world.time < SECONDS / 2 ? 0.6 : 0.3));
    walked += Math.hypot(hero.x - from.x, hero.z - from.z);
    steps = Math.floor(walked / 0.9);
    clock.time = world.time;
    for (const source of played) if (!source.over && clock.time >= Math.min(source.end, source.loop ? Infinity : source.at + (clip(source.buffer.name).length / RATE - source.offset) / source.playbackRate.value)) { source.over = true; source.onended(); }
    audio.frame({ x: hero.x, z: hero.z, yaw: 0, boss: !pack, foes: world.enemies.filter(({ hp }) => hp > 0), health: hero.hp / full, world, seen: ({ x, z }) => Math.abs(x - hero.x) < 10 && Math.abs(z - hero.z) < 7 });
  }
  audio.dispose();
  world.dispose();
  return { played, asked };
}

/** One voice as the listener gets it: its samples from `at` on, before panning. */
function sound({ buffer: { name }, at, offset, end, loop, loopStart, loopEnd, playbackRate, to: level }) {
  const source = clip(name), rate = playbackRate.value, limit = Math.min(end, SECONDS) - at;
  const length = Math.max(0, Math.round(Math.min(limit, loop ? Infinity : (source.length / RATE - offset) / rate) * RATE)), out = new Float32Array(length);
  const steps = [...level.gain.steps].sort((a, b) => a.at - b.at);
  let gain = 0, next = 0, step = null;
  for (let i = 0; i < length; i++) {
    const time = at + i / RATE;
    while (next < steps.length && steps[next].at <= time + 1e-9) { step = steps[next++]; if (!step.over) gain = step.to; }
    if (step?.over) gain += (step.to - gain) * (1 - Math.exp(-1 / RATE / step.over));
    let place = offset + i / RATE * rate;
    if (loop && place >= loopEnd) place = loopStart + (place - loopStart) % (loopEnd - loopStart);
    out[i] = (source[Math.round(place * RATE)] ?? 0) * gain;
  }
  return out;
}
/** The volume of the music or effects channel and of the whole. */
function volumeOf({ to: level }) {
  let value = 1;
  for (let at = level.to; at; at = at.to) value *= at.gain && at.gain.steps.length === 0 ? at.gain.value : at.gain?.steps.at(-1).to ?? 1;
  return value;
}
const rms = (x, from, to) => { let sum = 0; for (let i = from; i < to; i++) sum += (x[i] ?? 0) ** 2; return Math.sqrt(sum / (to - from)); };

function measure({ played, asked }) {
  const total = new Float32Array(SECONDS * RATE), voices = played.map((source) => ({ name: source.buffer.name, warning: source.warning || /^(dodgenow|flank)$/.test(source.buffer.name),
    at: source.at, start: Math.round(source.at * RATE), loop: source.loop, end: source.end, signal: sound(source), source }));
  for (const voice of voices) {
    const volume = volumeOf(voice.source);
    voice.signal = voice.signal.map((value) => value * volume);
    voice.signal.forEach((value, i) => { if (voice.start + i < total.length) total[voice.start + i] += value; });
  }
  const bands = OCTAVES.map(([from, to]) => band(total, from, to)), span = Math.round(WINDOW * RATE), kinds = new Map();
  for (const { name, warning, at, start, signal } of voices) {
    if (!warning || at > SECONDS - 1) continue;
    const own = signal.slice(0, span), all = new Float32Array(span);
    all.set(own);
    const over = Math.max(...OCTAVES.map(([from, to], i) => {
      const mine = band(all, from, to), rest = bands[i].slice(start, start + span).map((value, at) => value - mine[at]);
      return db(rms(mine, 0, span)) - db(rms(rest, 0, span));
    }));
    const cue = /^(dodgenow|flank|echo)$/.test(name) ? name : "windup";
    kinds.set(cue, [...kinds.get(cue) ?? [], over]);
  }
  const blocks = Array.from({ length: SECONDS * 20 }, (_, i) => Math.max(...total.slice(i * RATE / 20, (i + 1) * RATE / 20).map(Math.abs)));
  const shots = voices.filter(({ loop }) => !loop), begun = voices.filter(({ warning, name }) => warning && !/^(dodgenow|flank)$/.test(name)).length;
  const cut = voices.filter(({ warning, end, at }) => warning && end - at < WINDOW).length;
  const texts = [...kinds].map(([cue, list]) => { const s = list.sort((a, b) => a - b), at = (share) => s[Math.floor(share * (s.length - 1))].toFixed(1); return `${cue} ${list.length}: middle ${at(0.5)} dB, worst tenth ${at(0.1)}, lost ${s.filter((value) => value < LOST).length}`; });
  return { total, text: `  ${(shots.length / SECONDS).toFixed(1)} sounds a second, ${begun} of ${asked} warnings played, ${cut} cut short\n  ${texts.join("\n  ")}\n`
    + `  peak ${db(Math.max(...blocks)).toFixed(1)} dB, loudness ${db(rms(total, 0, total.length)).toFixed(1)} dB, limiter busy ${(blocks.filter((value) => db(value) > -6).length / blocks.length * 100).toFixed(0)}% of the time` };
}

const save = process.argv.find((word) => word.startsWith("--save="))?.slice(7);
for (const fight of [...["warden", "ranger", "arcanist"].map((classId, i) => ({ classId, floor: i + 1, pack: 10 })), ...["warden", "ranger", "arcanist"].map((classId, i) => ({ classId, floor: i + 1, pack: 0 }))]) {
  const { total, text } = measure(await record(fight)), name = `${fight.classId}, floor ${fight.floor}, ${fight.pack ? `${fight.pack} enemies` : "guardian"}`;
  console.log(`${name}\n${text}`);
  if (save) encode(join(save, `mix-${fight.classId}-${fight.pack ? "pack" : "guardian"}.mp3`), total.map((value) => Math.max(-1, Math.min(1, value * 0.7))), 128);
}

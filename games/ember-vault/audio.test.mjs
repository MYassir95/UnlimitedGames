import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, statSync } from "node:fs";
import { createEventBus } from "../../template/src/core/event-bus.js";
import { VOICE_LIMIT, createGameAudio, findOnset, readAudioSettings } from "./audio.mjs";
import { AREA_SOUNDS, CLIP_FILES, CUES, FOE_SOUNDS, LOOPS, PLACES, SHARED_FILES, filesOf } from "./sound-library.mjs";
import { AFTERBURN, ENEMY_ATTACKS, SECOND_PHASE } from "./attacks.mjs";
import { createEnemyAttack } from "./combat.mjs";
import { SKILLS } from "./sim/skills.mjs";
import { createEnemy } from "./sim/enemies.mjs";
import { STEP } from "./sim/world.mjs";
import { arena, plain } from "./tools/builds.mjs";

const still = { x: 0, z: 0, yaw: 0, speed: 0, stride: 0, death: 0 };
const settle = async () => { for (let i = 0; i < 400; i += 1) await null; };

class Param {
  value = 1;
  setValueAtTime(value) { this.value = value; }
  setTargetAtTime(value) { this.value = value; }
  cancelScheduledValues() {}
}
const node = (extra = {}) => ({ connect(to) { this.to = to; }, disconnect() {}, ...extra });

function setup(t, { broken = () => false, world = null } = {}) {
  const original = globalThis.AudioContext;
  const played = [], contexts = [];
  globalThis.AudioContext = class {
    state = "suspended"; currentTime = 1; sampleRate = 48000; destination = node();
    constructor() { contexts.push(this); }
    createGain() { return node({ gain: new Param() }); }
    createStereoPanner() { return node({ pan: { value: 0 } }); }
    createDynamicsCompressor() {
      return node(Object.fromEntries(["threshold", "knee", "ratio", "attack", "release"].map((key) => [key, new Param()])));
    }
    createBufferSource() {
      const source = node({ playbackRate: new Param(),
        start: (when, offset) => { played.push(source); Object.assign(source, { when, offset, playing: true }); },
        stop: () => { source.playing = false; } });
      return source;
    }
    async decodeAudioData(bytes) {
      const name = new TextDecoder().decode(bytes);
      if (broken(name)) throw new Error("bad data");
      return { name, sampleRate: 48000, getChannelData: () => new Float32Array([0, 0, 0.5]) };
    }
    async resume() { this.state = "running"; }
    async suspend() { this.state = "suspended"; }
    async close() { this.state = "closed"; }
  };
  t.after(() => { if (original) globalThis.AudioContext = original; else delete globalThis.AudioContext; });
  t.mock.method(console, "warn", () => {});
  const bus = world?.bus ?? createEventBus(), target = new EventTarget();
  const actors = new Map([["foe", { id: "foe", x: 3, z: 0 }], ["boss", { id: "boss", x: 0, z: 3, boss: true }]]);
  const poses = new Map([["hero", { ...still }], ["foe", { ...still, x: 3 }], ["boss", { ...still, z: 3 }]]);
  const requests = [], feet = { steps: null };
  const audio = createGameAudio({ bus, target, random: () => 0.5, now: () => 0,
    poseOf: (id) => poses.get(id), actorOf: (id) => (world?.actors ?? actors).get(id), stepsOf: () => feet.steps,
    assets: { loadAudio: async (url) => { requests.push(url); return new TextEncoder().encode(url.match(/([^/]+)\.mp3$/)[1]).buffer; } } });
  const names = () => played.map(({ buffer }) => buffer.name);
  return { audio, bus, target, poses, feet, contexts, played, requests, names, cues: () => names().map((name) => name.replace(/-\d$/, "")),
    looping: () => played.filter((source) => source.loop && source.playing).map(({ buffer }) => buffer.name),
    advance: (seconds) => { contexts[0].currentTime += seconds; },
    async start() { audio.load(); target.dispatchEvent(new Event("keydown")); await settle(); },
    hit: (extra = {}) => bus.emit("vault:impact", { targetId: "foe", attackerId: "hero", amount: 10, x: 3, z: 0, killing: false, ...extra }),
    frame: (extra = {}) => audio.frame({ x: 0, z: 0, yaw: 0, ...extra }) };
}

test("every clip the game asks for is in the repository, and no floor needs a long download", () => {
  const folder = new URL("./assets/audio/", import.meta.url);
  const files = readdirSync(folder).filter((name) => name.endsWith(".mp3"));
  assert.deepEqual(files.sort(), CLIP_FILES.map((name) => `${name}.mp3`).sort());
  const size = (names) => names.reduce((sum, name) => sum + statSync(new URL(`${name}.mp3`, folder)).size, 0);
  assert.ok(size([...SHARED_FILES, ...filesOf(PLACES[0])]) <= 4.4e6, "the first floor");
  for (const place of PLACES.slice(1)) assert.ok(size(filesOf(place)) <= 3.5e6, place.name);
});

test("no audio context exists before the first click or key, and events before it are harmless", async (t) => {
  const { audio, contexts, target, requests, played, hit, frame } = setup(t);
  audio.load();
  hit();
  frame();
  await settle();
  assert.equal(contexts.length, 0);
  assert.equal(requests.length, SHARED_FILES.length + filesOf(PLACES[0]).length);
  target.dispatchEvent(new Event("pointerdown"));
  await settle();
  assert.equal(contexts.length, 1);
  assert.deepEqual(played, []);
});

test("attacks and hits sound different for each class, and kills add weight", async (t) => {
  const { bus, start, hit, cues, played, advance } = setup(t);
  await start();
  const heard = (act) => { played.length = 0; advance(1); act(); return cues(); };
  assert.deepEqual(heard(() => bus.emit("vault:attack:start", { attackerId: "hero", classId: "warden" })), ["swing"]);
  assert.deepEqual(heard(() => bus.emit("vault:projectile:spawn", { kind: "ranger" })), ["bow"]);
  assert.deepEqual(heard(() => bus.emit("vault:projectile:spawn", { kind: "arcanist" })), ["cast"]);
  assert.deepEqual(heard(() => hit()), ["hit"]);
  assert.deepEqual(heard(() => hit({ projectileKind: "ranger" })), ["arrowhit"]);
  assert.deepEqual(heard(() => hit({ projectileKind: "arcanist", killing: true })), ["bolthit", "kill"]);
  assert.deepEqual(heard(() => hit({ targetId: "hero", attackerId: "foe" })), ["hurt"]);
  assert.deepEqual(heard(() => bus.emit("vault:attack:start", { attackerId: "foe" })), ["windup"]);
  assert.deepEqual(heard(() => bus.emit("vault:attack:start", { attackerId: "boss", boss: true })), ["bosswindup"]);
});

test("an impact starts at once and past the silence the encoder adds", async (t) => {
  const { start, hit, played, contexts } = setup(t);
  await start();
  hit();
  assert.equal(played[0].when, contexts[0].currentTime);
  assert.equal(played[0].offset, 2 / 48000);
  assert.equal(findOnset({ sampleRate: 1000, getChannelData: () => new Float32Array(400) }), 0);
});

test("repeated sounds never use the same clip twice in a row, and a crowd stays within the voice limits", async (t) => {
  const { audio, bus, start, hit, names, played, advance } = setup(t);
  await start();
  for (let i = 0; i < 12; i += 1) { advance(0.05); hit(); }
  const used = names();
  assert.ok(used.every((name, index) => name !== used[index - 1]));
  assert.equal(played.filter(({ playing }) => playing).length, CUES.hit.voices);
  for (let i = 0; i < 40; i += 1) {
    advance(0.05);
    hit({ killing: true, projectileKind: ["ranger", "arcanist", undefined][i % 3] });
    hit({ targetId: "hero" });
    bus.emit("vault:enemy:death", { id: "foe", x: 3, z: 0 });
    bus.emit("vault:attack:start", { attackerId: "foe" });
    for (const classId of ["warden", "ranger"]) bus.emit("vault:attack:start", { attackerId: "hero", classId });
    for (const kind of ["arcanist", "ranger"]) bus.emit("vault:projectile:spawn", { kind });
  }
  assert.ok(audio.voiceCount <= VOICE_LIMIT);
  assert.ok(played.filter(({ playing }) => playing).length <= VOICE_LIMIT);
});

test("every skill and every area has a sound of its own, and a skill's arrows add none", async (t) => {
  const { bus, start, cues, played, advance } = setup(t);
  await start();
  const heard = (name, event) => { played.length = 0; advance(1); bus.emit(name, event); return cues(); };
  const own = [];
  for (const { basic, ...skills } of Object.values(SKILLS)) for (const { id } of Object.values(skills)) {
    const [cue] = [...heard("vault:skill:land", { skill: id }), ...heard("vault:skill:cast", { skill: id })];
    assert.ok(cue, id);
    own.push(cue);
  }
  assert.equal(new Set(own).size, own.length);
  for (const [kind, moments] of Object.entries(AREA_SOUNDS)) {
    for (const [moment, cue] of Object.entries(moments)) assert.deepEqual(heard(`vault:area:${moment}`, { kind, x: 2, z: 0 }), [cue]);
  }
  assert.deepEqual(heard("vault:projectile:spawn", { kind: "ranger", attack: "fan-of-arrows" }), []);
  assert.deepEqual(heard("vault:projectile:spawn", { kind: "ranger", charge: 1 }), ["loose"]);
});

test("the orb tells when it can be shot and whether it was, and only what is held to a wall strains against it", async (t) => {
  const { bus, start, cues, played, advance, contexts } = setup(t);
  await start();
  const heard = (name, event) => { played.length = 0; advance(1); bus.emit(name, event); return cues(); };
  const orb = { kind: "unstable-orb", x: 2, z: 0, charged: { arm: 0.35 } };
  assert.deepEqual(heard("vault:area:created", orb), ["orbarm"]);
  assert.ok(Math.abs(played[0].when - contexts[0].currentTime - 0.35) < 1e-9, "as it can be shot");
  assert.deepEqual(heard("vault:area:burst", { ...orb, lit: true }), ["orbburst"]);
  assert.deepEqual(heard("vault:area:burst", orb), ["orbfizzle"]);
  assert.deepEqual(heard("vault:pinned", { id: "foe", x: 3, z: 0 }), ["pinwall", "pinned"]);
  assert.deepEqual(heard("vault:pinned", { id: "boss", x: 0, z: 3 }), ["pinwall"]);
});

test("dodging, guards, wards and the ground itself are heard", async (t) => {
  const { bus, start, cues, played, advance } = setup(t);
  await start();
  const heard = (name, event = {}) => { played.length = 0; advance(1); bus.emit(name, event); return cues(); };
  assert.deepEqual(heard("vault:dodge:start"), ["dodge"]);
  assert.deepEqual(heard("vault:evaded"), ["evade"]);
  for (const [event, cue] of [["raise", "raise"], ["block", "block"], ["timed", "timed"], ["break", "guardbreak"]]) assert.deepEqual(heard(`vault:shield:${event}`), [cue]);
  assert.deepEqual(heard("vault:evaded", { blocked: true }), [], "a block has its own sound");
  assert.deepEqual(heard("vault:impact", { targetId: "hero", attackerId: "foe", amount: 4, blocked: "block" }), []);
  assert.deepEqual(heard("vault:impact", { targetId: "foe", attackerId: "hero", amount: 30, x: 3, z: 0, counter: true }), ["counter"]);
  assert.deepEqual(heard("vault:stagger", { targetId: "foe" }), ["stagger"]);
  assert.deepEqual(heard("vault:attack:strike", { attackerId: "foe", area: { x: 3, z: 0 } }), ["swing"]);
  assert.deepEqual(heard("vault:attack:strike", { attackerId: "boss", boss: true, area: { x: 0, z: 3 } }), ["slam"]);
  assert.deepEqual(heard("vault:ward:struck", { broken: false }), ["wardhit"]);
  assert.deepEqual(heard("vault:ward:struck", { broken: true }), ["shatter"]);
  assert.deepEqual(heard("vault:skill:refused"), ["refuse"]);
});

test("each kind of enemy warns in its own way, and an arrow is heard where it is shot", async (t) => {
  const { bus, start, cues, played, advance } = setup(t);
  await start();
  const heard = (name, event = {}) => { played.length = 0; advance(1); bus.emit(name, event); return cues(); };
  const attacks = [...Object.values(ENEMY_ATTACKS).flatMap(({ attacks }) => attacks), AFTERBURN].map(({ id }) => id);
  for (const [attack, { start: [warning], strike }] of Object.entries(FOE_SOUNDS)) {
    assert.ok(attacks.includes(attack), attack);
    assert.deepEqual(heard("vault:attack:start", { attackerId: "foe", attack }), [warning]);
    assert.deepEqual(heard("vault:attack:strike", { attackerId: "foe", attack, area: { x: 3, z: 0 } }), strike ? [strike[0]] : []);
  }
  // The heart's own "burst" is a guardian's blow like any other.
  assert.deepEqual(heard("vault:attack:strike", { attackerId: "boss", boss: true, attack: "burst", area: { x: 3, z: 0 } }), ["slam"]);
  assert.deepEqual(heard("vault:projectile:spawn", { kind: "ranger", team: "enemy", attack: "arrow", x: 6, z: 0 }), ["bow"]);
  assert.notEqual(played[0].to.pan?.value ?? played[0].to.to.pan.value, 0);
  assert.deepEqual(heard("vault:enemy:block", { id: "foe", ward: false, x: 3, z: 0 }), ["clang"]);
  assert.deepEqual(heard("vault:enemy:block", { id: "foe", ward: true, x: 3, z: 0 }), ["shatter"]);
  assert.deepEqual(heard("vault:enemy:heal", { id: "foe", amount: 4, x: 3, z: 0 }), ["leech"]);
  assert.deepEqual(heard("vault:guardian:phase", { id: "boss", phase: 2, floor: 1 }), ["turn"]);
});

test("an attack from outside the picture knocks from its side, and a held key does not nag", async (t) => {
  const { bus, start, frame, cues, played, advance } = setup(t);
  await start();
  const heard = (name, event = {}) => { played.length = 0; advance(1); bus.emit(name, event); return cues(); };
  const panOf = ({ to }) => (to.pan ?? to.to.pan).value;
  frame({ seen: ({ x }) => x < 5 });
  assert.deepEqual(heard("vault:attack:start", { attackerId: "foe" }), ["windup"]);
  assert.deepEqual(heard("vault:attack:start", { attackerId: "stranger", x: 12, z: 0 }), ["flank", "windup"]);
  assert.deepEqual([panOf(played[0]), panOf(played[1])], [-0.95, -0.6], "+x is on the left here");
  assert.deepEqual(heard("vault:skill:refused", { reason: "focus" }), ["drained"]);
  advance(0.2);
  bus.emit("vault:skill:refused", { reason: "cooldown" });
  assert.deepEqual(cues(), ["drained"]);
});

test("an enemy's warning is heard over the fight: others step back, make room and return", async (t) => {
  const { audio, bus, start, frame, hit, played, advance, cues } = setup(t);
  await start();
  const loud = (source) => source.to.gain.value, warn = (at) => { played.length = 0; bus.emit("vault:attack:start", { attackerId: "nobody", ...at }); return loud(played[0]); };
  const near = warn({ x: 1, z: 0 });
  advance(1);
  assert.ok(warn({ x: 60, z: 0 }) > near * 0.5, "from afar too");
  advance(1);
  frame();
  hit();
  const struck = played.at(-1), before = loud(struck);
  warn({ x: 1, z: 0 });
  assert.ok(loud(struck) < before * 0.7);
  advance(1);
  frame();
  assert.equal(loud(struck), before);
  // Everything that can sound at once does, and nothing ends here.
  for (const cue of ["gold", ...Object.keys(CUES).filter((name) => !name.startsWith("far-") && !["gold", "windup"].includes(name))].slice(0, VOICE_LIMIT + 8)) { advance(0.1); audio.play(cue); }
  assert.equal(audio.voiceCount, VOICE_LIMIT);
  warn({ x: 1, z: 0 });
  assert.deepEqual([audio.voiceCount, ...cues()], [VOICE_LIMIT, "windup"]);
});

test("drums join while enemies are near, grow with the threat and outlast the fight a little", async (t) => {
  const { start, frame, looping, played, advance } = setup(t);
  await start();
  const drums = () => played.find(({ buffer, playing }) => buffer.name === "fight-gate" && playing)?.to.gain.value ?? 0;
  frame();
  assert.equal(drums(), 0);
  frame({ foes: [{}] });
  const alone = drums();
  frame({ foes: [{}, {}, { elite: true }] });
  assert.ok(alone > 0 && drums() > alone);
  const height = drums();
  frame({ foes: [{}] });
  advance(3);
  frame();
  assert.equal(drums(), height, "a pause between two packs is not the end");
  advance(3);
  frame();
  assert.equal(drums(), 0);
  frame({ foes: [{ elite: true }] });
  frame({ foes: [{ boss: true }], boss: true });
  frame();
  assert.deepEqual(looping(), ["ambience-gate", "music-gate"], "the guardian's fall ends the fight at once");
});

test("low health is a heartbeat that grows stronger, and is silent in menus and in death", async (t) => {
  const { start, frame, played } = setup(t);
  await start();
  const beat = (health, extra) => { frame({ health, ...extra }); return played.find(({ buffer, playing }) => buffer.name === "heartbeat" && playing)?.to.gain.value ?? 0; };
  assert.equal(beat(0.5), 0);
  const faint = beat(0.28);
  assert.ok(faint > 0 && beat(0.05) > faint);
  assert.equal(beat(0.05, { paused: true }), 0);
  assert.equal(beat(0), 0);
});

test("each floor brings its own beds and lets go of the last one's", async (t) => {
  const { audio, start, frame, looping, requests } = setup(t);
  await start();
  frame();
  for (const [index, { name }] of PLACES.entries()) {
    audio.enterZone([], index + 1);
    await settle();
    frame();
    assert.deepEqual(looping(), [`ambience-${name}`, `music-${name}`]);
    frame({ boss: true });
    assert.ok(looping().includes(`guardian-${name}`));
    for (const file of filesOf(PLACES[index])) assert.ok(requests.some((url) => url.endsWith(`/${file}.mp3`)), file);
  }
  // Leaving before a floor's sound was ready must not bring it along.
  audio.enterZone([], 2);
  audio.enterZone([], 1);
  await settle();
  frame();
  assert.deepEqual(looping(), ["ambience-gate", "music-gate"]);
  for (const { name } of PLACES) for (const bed of ["ambience", "music", "fight", "guardian"]) assert.ok(LOOPS[`${bed}-${name}`], `${bed}-${name}`);
});

test("of several traps only the nearest is heard, and none from far off", async (t) => {
  const { audio, start, frame, cues, bus } = setup(t);
  await start();
  audio.enterZone([], 2);
  await settle();
  frame();
  const strike = (...points) => bus.emit("vault:hazard:strike", { kind: "blades", points }), heard = () => cues().filter((cue) => cue === "blades").length;
  strike({ x: 40, z: 0 });
  frame();
  assert.equal(heard(), 0);
  strike({ x: 9, z: 0 }, { x: 11, z: 0 });
  strike({ x: 3, z: 0 });
  frame();
  assert.equal(heard(), 1);
  frame();
  assert.equal(heard(), 1);
});

test("something moves out of sight now and then, but not during a fight", async (t) => {
  const { start, frame, cues, advance } = setup(t);
  await start();
  const far = () => cues().filter((cue) => cue === "far-gate").length;
  frame({ foes: [{}] });
  advance(20);
  frame({ foes: [{}] });
  assert.equal(far(), 0);
  for (let i = 0; i < 60; i += 1) { advance(1); frame(); }
  assert.ok(far() >= 1 && far() <= 4);
});

test("music changes when the arena seals and when the guardian dies", async (t) => {
  const { audio, start, frame, looping, cues } = setup(t);
  await start();
  frame();
  assert.deepEqual(looping(), ["ambience-gate", "music-gate"]);
  frame({ boss: true });
  assert.deepEqual(looping(), ["ambience-gate", "guardian-gate"]);
  assert.equal(cues().filter((cue) => cue === "seal").length, 1);
  frame();
  assert.deepEqual(looping(), ["ambience-gate", "music-gate"]);
  // A run restored inside a sealed arena resumes the fight without the gate closing again.
  audio.enterZone([]);
  frame({ boss: true });
  assert.equal(cues().filter((cue) => cue === "seal").length, 1);
});

test("a guardian is met in silence, and his music comes in on his first blow", async (t) => {
  const { bus, start, frame, looping, cues, played } = setup(t);
  await start();
  frame();
  frame({ boss: true, scene: "guardian" });
  assert.deepEqual(looping().filter((name) => name.startsWith("guardian")), []);
  assert.equal(cues().filter((cue) => cue === "dread").length, 1);
  bus.emit("vault:attack:strike", { attackerId: "boss", boss: true });
  assert.ok(looping().includes("guardian-gate"), "not a frame late");
  frame({ boss: true, scene: "guardian" });
  frame({ boss: true });
  assert.equal(played.filter(({ buffer }) => buffer.name === "guardian-gate").length, 1);
});

test("skipping the meeting starts the music and cuts the rise short", async (t) => {
  const { start, frame, looping, played } = setup(t);
  await start();
  frame();
  frame({ boss: true, scene: "guardian" });
  frame({ boss: true });
  assert.ok(looping().includes("guardian-gate"));
  assert.equal(played.find(({ buffer }) => buffer.name === "dread").playing, false);
});

test("a guardian's second half adds drums in step with his music, and his death a silence", async (t) => {
  const { bus, start, frame, looping, played, advance } = setup(t), boss = { id: "boss", boss: true, x: 0, z: 3 };
  await start();
  frame();
  frame({ boss: true, foes: [{ ...boss, phase: 1 }] });
  advance(31.5);
  frame({ boss: true, foes: [{ ...boss, phase: 1 }] });
  assert.ok(!looping().includes("turned-gate"));
  frame({ boss: true, foes: [{ ...boss, phase: 2 }] });
  const { offset } = played.find(({ buffer }) => buffer.name === "turned-gate");
  assert.ok(Math.abs(offset - 0.1 - 7.5) < 0.05, `${offset}`);
  bus.emit("vault:enemy:death", { id: "boss", x: 0, z: 3 });
  frame();
  assert.deepEqual(looping(), ["ambience-gate"]);
  advance(4);
  frame();
  assert.deepEqual(looping(), ["ambience-gate", "music-gate"]);
});

test("menus quieten the loops, and stingers hold the music back", async (t) => {
  const { audio, start, frame, played, looping, advance } = setup(t);
  await start();
  frame();
  const levels = () => played.filter(({ loop, playing }) => loop && playing).map((source) => source.to.gain.value);
  const open = levels();
  frame({ paused: true });
  levels().forEach((value, index) => assert.ok(value < open[index] * 0.5));
  frame();
  audio.play("victory");
  frame();
  assert.deepEqual(looping(), ["ambience-gate"]);
  advance(10);
  frame();
  assert.deepEqual(looping(), ["ambience-gate", "music-gate"]);
});

test("the music steps back for a heavy blow and returns", async (t) => {
  const { start, frame, hit, played, advance } = setup(t);
  await start();
  const music = () => { frame(); return played.find(({ buffer, playing }) => buffer.name === "music-gate" && playing).to.gain.value; };
  const open = music();
  hit();
  assert.equal(music(), open, "ordinary hits leave it alone");
  hit({ targetId: "hero" });
  assert.ok(music() < open);
  advance(1);
  assert.equal(music(), open);
});

test("torches fade with distance and only the nearest are heard", async (t) => {
  const { audio, start, frame, played } = setup(t);
  await start();
  audio.enterZone([{ x: 1, z: 0 }, { x: 3, z: 0 }, { x: 5, z: 0 }, { x: 6, z: 0 }, { x: 40, z: 0 }]);
  frame();
  const burning = () => played.filter(({ buffer, playing }) => buffer.name === "torch" && playing);
  const levels = burning().map((source) => source.to.gain.value);
  assert.equal(levels.length, 3);
  assert.ok(levels[0] > levels[1] && levels[1] > levels[2]);
  frame({ x: 200 });
  assert.equal(burning().length, 0);
});

test("steps follow the drawn feet, and a body lands when it reaches the ground", async (t) => {
  const { bus, start, frame, poses, feet, cues, advance } = setup(t);
  await start();
  const walk = () => { for (const steps of [0, 0, 1, 1, 2, 3, 3, 4]) { feet.steps = steps; advance(0.2); frame(); } };
  walk();
  assert.ok(!cues().includes("step"), "a figure still easing to a stop is silent");
  poses.get("hero").speed = 4;
  feet.steps = null;
  frame();
  walk();
  assert.equal(cues().filter((cue) => cue === "step").length, 4);
  bus.emit("vault:enemy:death", { id: "foe", x: 3, z: 0 });
  poses.get("foe").death = 0.3;
  frame();
  assert.ok(!cues().includes("fall"));
  poses.get("foe").death = 0.6;
  frame();
  frame();
  assert.equal(cues().filter((cue) => cue === "fall").length, 1);
});

test("files that fail to load or decode only silence themselves", async (t) => {
  const { start, hit, frame, cues, looping, advance, bus } = setup(t, { broken: (name) => name.startsWith("hit") || name.startsWith("music") || name.startsWith("guardian") });
  await start();
  frame();
  assert.deepEqual(looping(), ["ambience-gate"]);
  advance(1);
  hit();
  hit({ killing: true });
  bus.emit("vault:attack:start", { attackerId: "hero", classId: "warden" });
  assert.deepEqual(cues().filter((cue) => cue !== "ambience-gate"), ["kill", "swing"]);
});

test("the game runs without Web Audio, and disposing stops every listener", async (t) => {
  const { audio, bus, target, start, hit, frame, played } = setup(t);
  await start();
  audio.dispose();
  const before = played.length;
  hit();
  target.dispatchEvent(new Event("click"));
  await settle();
  assert.equal(played.length, before);
  delete globalThis.AudioContext;
  const silent = createGameAudio({ bus, target, poseOf: () => null, actorOf: () => null, assets: { loadAudio: async () => new ArrayBuffer(8) } });
  silent.load();
  target.dispatchEvent(new Event("click"));
  await settle();
  assert.doesNotThrow(() => { hit(); silent.frame({ x: 0, z: 0, yaw: 0 }); silent.play("ui"); });
});

test("saves without sound settings, or with unusable ones, get defaults", () => {
  const defaults = readAudioSettings({ classId: "ranger" });
  assert.deepEqual(readAudioSettings({ musicVolume: "loud", effectsVolume: null, muted: "yes" }), defaults);
  assert.deepEqual(readAudioSettings({ musicVolume: 0, effectsVolume: 4, muted: true }), { musicVolume: 0, effectsVolume: 1, muted: true });
});

/** A real fight with a guardian, and the sound it makes. */
async function bout(t, floor, classId = "ranger") {
  const world = arena(plain(classId), floor), sound = setup(t, { world }), { boss } = world.zone;
  await sound.start();
  sound.audio.enterZone([], floor);
  await settle();
  const frame = (extra) => sound.frame({ boss: boss.hp > 0, foes: [boss].filter(({ hp }) => hp > 0), ...extra });
  const run = (seconds, extra) => {
    for (let i = 0; i < seconds / STEP; i++) {
      Object.assign(world.dodge, { elapsed: 0, dx: 0, dz: 0 });
      world.update(STEP, {});
      sound.advance(STEP);
      frame(extra);
    }
  };
  const count = (cue) => sound.cues().filter((name) => name === cue).length;
  /** Makes this blow his next one, now. */
  const use = (id) => {
    boss.timer = 0;
    world.enemyAttacks.set(boss.id, { ...createEnemyAttack(), last: (boss.phase === 2 ? SECOND_PHASE : ENEMY_ATTACKS)[boss.kind].attacks.findIndex((attack) => attack.id === id) - 1 });
  };
  return { ...sound, world, boss, frame, run, count, use };
}

test("a guardian's charge that ends at a wall is heard as such, and one with room is not", async (t) => {
  for (const wall of [true, false]) {
    const { world, boss, run, count, use } = await bout(t, 1);
    boss.z += wall ? 7 : -4;
    Object.assign(world.hero, { x: boss.x, z: boss.z + 4.3 });
    use("charge");
    run(1.05);
    assert.equal(count("reel"), wall ? 1 : 0);
    assert.equal(count("pinwall"), 0);
  }
});

test("the King's returning blow has its own warning, once, and it ends as the blow lands", async (t) => {
  const { world, boss, run, count, use, names, played, bus, contexts } = await bout(t, 2);
  boss.phase = 2;
  Object.assign(world.hero, { x: boss.x, z: boss.z + 3 });
  use("reap");
  Object.assign(world.hero, { x: boss.x, z: boss.z + 2.5 });
  const blows = [];
  bus.on("vault:attack:strike", ({ attack }) => blows.push({ attack, at: contexts[0].currentTime }));
  run(2.7);
  assert.deepEqual(blows.map(({ attack }) => attack), ["reap", "crush", "crush"]);
  assert.equal(count("echo"), 1);
  assert.equal(count("bosswindup"), 2);
  const { when } = played[names().indexOf("echo")];
  assert.ok(when > blows[1].at && Math.abs(blows[2].at - when - 0.75) < 0.03, `${blows[2].at - when}`);
});

test("the guardian's music turns at half health and ends with him, whatever is still in the air", async (t) => {
  for (const [index, { name }] of PLACES.entries()) {
    const { world, boss, run, frame, looping, names, count } = await bout(t, index + 1), begun = (bed) => names().filter((each) => each === `${bed}-${name}`).length;
    const hit = (amount) => world.hit({ targetId: boss.id, attackerId: "hero", amount });
    let met = null;
    world.bus.on("vault:attack:strike", () => { met ??= looping().includes(`guardian-${name}`); });
    frame({ boss: false });
    frame({ scene: "guardian" });
    run(0.5, { scene: "guardian" });
    assert.ok(!looping().includes(`guardian-${name}`), "his music waits for his first blow");
    run(6, { scene: "guardian" });
    assert.equal(met, true, "it comes in with that blow");
    assert.ok(looping().includes(`guardian-${name}`) && !looping().includes(`turned-${name}`));
    hit(boss.hp - boss.maxHp / 2);
    frame();
    assert.ok(looping().includes(`turned-${name}`), "the second drum comes in the same frame");
    run(20);
    assert.deepEqual([begun("guardian"), begun("turned"), count("turn")], [1, 1, 1]);
    hit(1e6);
    run(3);
    assert.deepEqual([begun("guardian"), begun("turned")], [1, 1]);
    assert.ok(!looping().some((bed) => /^(guardian|turned)/.test(bed)), looping().join());
  }
});

test("whoever a gravebound leader raises sounds different from an ordinary arrival", async (t) => {
  const { world, boss, count, advance } = await bout(t, 1);
  const join = (id, extra) => world.join({ ...createEnemy({ id, kind: "husk", point: { x: boss.x + 2, z: boss.z }, level: 1 }), ...extra });
  join("leader", { elite: true, kind: "elite", affix: "gravebound" });
  advance(1);
  join("fallen");
  const arrivals = count("rise");
  assert.ok(arrivals > 0);
  advance(1);
  world.hit({ targetId: "fallen", attackerId: "hero", amount: 1e6 });
  assert.ok(world.actors.get("fallen-again"));
  assert.deepEqual([count("rise"), count("regrave")], [arrivals, 1]);
});

test("Focus given back is heard after what earned it, and only when there was some", async (t) => {
  const { world, count, played, names, contexts } = await bout(t, 1);
  world.hero.focus = 10;
  world.refundFocus(0);
  assert.equal(count("refund"), 0);
  world.refundFocus(12);
  assert.ok(world.hero.focus > 10);
  assert.ok(played[names().findIndex((name) => name.startsWith("refund"))].when > contexts[0].currentTime + 0.2);
});

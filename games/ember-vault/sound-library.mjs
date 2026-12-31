/**
 * One-shot sounds. `clips` is the number of recorded variants, `voices` how many may overlap, and `vary` the
 * random pitch range. Every clip is mastered to a similar loudness, so `gain` alone sets the mix. `dry` sounds
 * belong to the menus or bring their own room, so the place adds no echo to them. The music steps back for `duck`
 * seconds to let a heavy blow be heard, and stops for `quiet` seconds. A `signal` is as loud from afar, and tells its side
 * more clearly. When too much sounds at once, what is of `little` rank goes first and an enemy's warning last.
 */
export const CUES = Object.freeze({
  ui: { clips: 2, gain: 0.22, voices: 2, vary: 0.03, dry: true },
  lift: { clips: 2, gain: 0.4, voices: 1, vary: 0.04, dry: true },
  chest: { gain: 0.55, voices: 1, dry: true },
  trade: { gain: 0.5, voices: 1, dry: true },
  item: { gain: 0.6, voices: 1, dry: true },
  learn: { gain: 0.6, voices: 1, vary: 0.02, dry: true },
  ready: { gain: 0.45, voices: 1, dry: true },
  buy: { gain: 0.55, voices: 1, vary: 0.02, dry: true },
  spend: { clips: 2, gain: 0.55, voices: 2, vary: 0.02, dry: true },
  refuse: { gain: 0.35, voices: 1, dry: true },
  dodgenow: { gain: 0.62, voices: 2, signal: true, dry: true },
  flank: { gain: 0.7, voices: 2, vary: 0.03, signal: true, dry: true },
  primed: { gain: 0.3, voices: 1, dry: true },
  drained: { gain: 0.5, voices: 1, vary: 0.02, dry: true },
  faint: { gain: 0.8, voices: 1, duck: 1.2, dry: true },
  levelup: { gain: 0.55, voices: 1, dry: true },
  arrive: { gain: 0.7, voices: 1, dry: true },
  victory: { gain: 0.8, voices: 1, quiet: 6, dry: true },
  fallen: { gain: 0.8, voices: 1, quiet: 5, dry: true },
  swing: { clips: 4, gain: 0.42, voices: 3, vary: 0.07 },
  draw: { clips: 3, gain: 0.2, voices: 2, vary: 0.06 },
  bow: { clips: 3, gain: 0.5, voices: 2, vary: 0.06 },
  cast: { clips: 3, gain: 0.5, voices: 2, vary: 0.06 },
  dodge: { clips: 3, gain: 0.5, voices: 2, vary: 0.05 },
  raise: { clips: 2, gain: 0.2, voices: 1, vary: 0.07 },
  block: { clips: 4, gain: 0.75, voices: 2, vary: 0.07 },
  timed: { clips: 2, gain: 0.9, voices: 1, vary: 0.025, duck: 0.4 },
  guardbreak: { gain: 0.95, voices: 1, vary: 0.03, duck: 0.6 },
  counter: { clips: 2, gain: 1, voices: 1, vary: 0.04, duck: 0.4 },
  evade: { gain: 0.6, voices: 1, vary: 0.02, duck: 0.6, rank: "little" },
  hit: { clips: 5, gain: 0.72, voices: 4, vary: 0.08 },
  arrowhit: { clips: 3, gain: 0.7, voices: 4, vary: 0.08 },
  bolthit: { clips: 3, gain: 0.66, voices: 4, vary: 0.08 },
  kill: { clips: 3, gain: 0.85, voices: 3, vary: 0.05, duck: 0.25 },
  stagger: { clips: 2, gain: 0.7, voices: 2, vary: 0.05, duck: 0.4 },
  slam: { clips: 2, gain: 0.85, voices: 2, vary: 0.05, duck: 0.4 },
  hurt: { clips: 4, gain: 0.8, voices: 2, vary: 0.05, duck: 0.4 },
  ward: { gain: 0.4, voices: 1, vary: 0.03, rank: "little" },
  wardhit: { clips: 2, gain: 0.55, voices: 2, vary: 0.05 },
  shatter: { gain: 0.6, voices: 1, vary: 0.04 },
  laststand: { gain: 0.9, voices: 1, duck: 2 },
  windup: { clips: 4, gain: 0.6, voices: 4, vary: 0.1 },
  bosswindup: { clips: 2, gain: 0.8, voices: 1, vary: 0.04 },
  echo: { gain: 0.65, voices: 1, vary: 0.02 },
  death: { clips: 4, gain: 0.5, voices: 3, vary: 0.09 },
  fall: { clips: 2, gain: 0.45, voices: 3, vary: 0.08, rank: "little" },
  step: { clips: 6, gain: 0.22, voices: 3, vary: 0.07, rank: "little" },
  gold: { clips: 3, gain: 0.2, voices: 2, vary: 0.05, rank: "little" },
  bossdeath: { gain: 1, voices: 1, quiet: 3.5 },
  dread: { gain: 0.85, voices: 1, dry: true },
  seal: { gain: 0.9, voices: 1 },
  portal: { gain: 0.7, voices: 1 },
  unseal: { gain: 0.85, voices: 1, duck: 1.6 },
  rise: { clips: 2, gain: 0.55, voices: 3, vary: 0.1 },
  regrave: { clips: 2, gain: 0.7, voices: 2, vary: 0.06 },
  wake: { gain: 0.9, voices: 1, duck: 1.4 },
  shrine: { gain: 0.55, voices: 1, dry: true },
  oath: { gain: 0.75, voices: 1, duck: 2, dry: true },
  bash: { gain: 0.8, voices: 1, vary: 0.04, duck: 0.3 },
  split: { gain: 0.9, voices: 1, vary: 0.04, duck: 0.6 },
  bastion: { gain: 0.85, voices: 1, duck: 1 },
  reprisal: { clips: 2, gain: 0.7, voices: 2, vary: 0.05 },
  rift: { clips: 3, gain: 0.6, voices: 1, vary: 0.05 },
  riftburst: { clips: 3, gain: 0.75, voices: 2, vary: 0.05 },
  orb: { clips: 2, gain: 0.55, voices: 1, vary: 0.04 },
  orbarm: { gain: 0.42, voices: 1, vary: 0.02 },
  orbburst: { clips: 2, gain: 0.95, voices: 1, vary: 0.03, duck: 0.6 },
  orbfizzle: { gain: 0.42, voices: 1, vary: 0.04 },
  star: { gain: 0.7, voices: 1, vary: 0.02 },
  collapse: { gain: 0.9, voices: 1, vary: 0.04, duck: 0.6 },
  starcall: { gain: 0.8, voices: 1, duck: 1 },
  starbolt: { clips: 3, gain: 0.65, voices: 3, vary: 0.06, rank: "little" },
  starend: { gain: 1, voices: 1, duck: 1 },
  fan: { clips: 3, gain: 0.7, voices: 1, vary: 0.05 },
  pin: { clips: 2, gain: 0.75, voices: 1, vary: 0.04 },
  pinwall: { clips: 2, gain: 0.85, voices: 1, vary: 0.04, duck: 0.4 },
  pinned: { clips: 2, gain: 0.6, voices: 1, vary: 0.05 },
  refund: { clips: 2, gain: 0.3, voices: 1, vary: 0.03, rank: "little", dry: true },
  loose: { clips: 2, gain: 0.75, voices: 2, vary: 0.04 },
  snare: { gain: 0.5, voices: 1, vary: 0.05 },
  snareshut: { gain: 0.8, voices: 1, vary: 0.04 },
  raincall: { gain: 0.8, voices: 1, duck: 0.8 },
  rainhit: { clips: 3, gain: 0.6, voices: 3, vary: 0.07, rank: "little" },
  rainend: { gain: 0.9, voices: 1, duck: 0.6 },
  ignite: { gain: 0.45, voices: 2, vary: 0.06, rank: "little" },
  flare: { clips: 2, gain: 0.75, voices: 3, vary: 0.07 },
  quake: { clips: 2, gain: 0.7, voices: 3, vary: 0.07 },
  shade: { gain: 0.55, voices: 2, vary: 0.05 },
  clang: { clips: 2, gain: 0.72, voices: 2, vary: 0.05 },
  leech: { gain: 0.6, voices: 1, vary: 0.04 },
  reel: { gain: 0.95, voices: 1, vary: 0.03, duck: 0.8 },
  turn: { gain: 0.95, voices: 1, duck: 1.6 },
  "ledge-warn": { gain: 0.7, voices: 1, vary: 0.04 },
  ledge: { gain: 0.6, voices: 1, vary: 0.05 },
  "blades-warn": { gain: 0.7, voices: 1, vary: 0.02 },
  blades: { gain: 0.55, voices: 1, vary: 0.05 },
  "vent-warn": { gain: 0.7, voices: 1, vary: 0.03 },
  vent: { gain: 0.6, voices: 1, vary: 0.05 },
  "far-gate": { clips: 3, gain: 0.42, voices: 1, vary: 0.06, dry: true },
  "far-court": { clips: 3, gain: 0.42, voices: 1, vary: 0.06, dry: true },
  "far-vault": { clips: 3, gain: 0.42, voices: 1, vary: 0.06, dry: true },
});

/** What a skill sounds like as it is begun and as it is let go. */
export const SKILL_SOUNDS = Object.freeze({
  "shield-bash": { land: "bash" },
  earthsplitter: { cast: "swing", land: "split" },
  "last-bastion": { cast: "bastion" },
  "rift-step": { cast: "rift" },
  "unstable-orb": { land: "orb" },
  "hollow-star": { cast: "ward", land: "star" },
  starfall: { cast: "starcall" },
  "fan-of-arrows": { cast: "draw", land: "fan" },
  "pinning-shot": { cast: "draw", land: "pin" },
  snare: { cast: "snare" },
  "arrow-rain": { cast: "draw", land: "raincall" },
});
/** What an area sounds like where it lies: as it begins, each time it bites and as it bursts. An orb that was shot has its own burst. */
export const AREA_SOUNDS = Object.freeze({
  reprisal: { burst: "reprisal" },
  "rift-step": { burst: "riftburst" },
  "unstable-orb": { burst: "orbfizzle" },
  "hollow-star": { burst: "collapse" },
  starfall: { tick: "starbolt", burst: "starend" },
  snare: { burst: "snareshut" },
  "arrow-rain": { tick: "rainhit", burst: "rainend" },
  "burning-ground": { created: "ignite" },
  "fire-burst": { burst: "flare" },
  "ash-burst": { burst: "flare" },
  shockwave: { burst: "quake" },
  shade: { burst: "shade" },
});

/**
 * What the attacks of the ordinary enemies sound like, by their names in `attacks.mjs`: as the warning begins and as
 * the blow lands, each as [sound, how loud, how fast]. An attack without an entry growls and swings, or slams if an
 * elite makes it. The arrow is heard as it leaves the bow, so it is silent where it lands.
 */
export const FOE_SOUNDS = Object.freeze({
  arrow: { start: ["draw", 3, 0.8], strike: null },
  seal: { start: ["ward", 1.6, 0.62], strike: ["flare", 0.75, 1.15] },
  shove: { start: ["windup", 1.1, 0.78], strike: ["bash", 0.65, 0.9] },
  pounce: { start: ["windup", 1.1, 1.35], strike: ["quake", 0.55, 1.2] },
  burst: { start: ["ignite", 1.7, 0.8], strike: ["flare", 1.2, 0.8] },
  afterburn: { start: ["ignite", 1.2, 1.15], strike: ["flare", 0.85, 1.05] },
});

const ambience = { gain: 1.1 };
const music = { gain: 1.35, channel: "music", fadeIn: 4, fadeOut: 1.5 };
const fight = { gain: 0.75, channel: "music", fadeIn: 0.9, fadeOut: 6 };
const turned = { gain: 0.5, channel: "music", fadeIn: 1, fadeOut: 3 };
const guardian = { gain: 0.52, channel: "music", fadeIn: 0.8, fadeOut: 4 };

/** Loops hold extra sound on both sides of the loop points, so MP3 padding never reaches the seam. */
export const LOOP_START = 0.1;
export const LOOPS = Object.freeze({
  torch: { length: 12, gain: 0.9 },
  heartbeat: { length: 6.4, gain: 1, fadeIn: 0.5, fadeOut: 0.8 },
  "ambience-gate": { length: 44, ...ambience },
  "ambience-court": { length: 44, ...ambience },
  "ambience-vault": { length: 44, ...ambience },
  "music-gate": { length: 92, ...music },
  "music-court": { length: 53.4, ...music },
  "music-vault": { length: 6010565 / 44100, ...music },
  "fight-gate": { length: 24, ...fight },
  "fight-court": { length: 1125957 / 44100, ...fight },
  "fight-vault": { length: 1202727 / 44100, ...fight },
  "guardian-gate": { length: 72, ...guardian },
  "guardian-court": { length: 96, ...guardian },
  "guardian-vault": { length: 5443201 / 44100, ...guardian },
  // Drums for his second half. Each fits his music a whole number of times and plays in step with it.
  "turned-gate": { length: 12, follows: "guardian-gate", ...turned },
  "turned-court": { length: 12, follows: "guardian-court", ...turned },
  "turned-vault": { length: 5443201 / 44100 / 9, follows: "guardian-vault", ...turned },
});

/** The floors in order. Each has its own beds, trap, distant sounds and echo: a ravine, a stone hall and a pit. */
export const PLACES = Object.freeze([
  { name: "gate", trap: "ledge", echo: { seconds: 0.9, level: 0.16, tone: 2600 } },
  { name: "court", trap: "blades", echo: { seconds: 2.3, level: 0.34, tone: 3600 } },
  { name: "vault", trap: "vent", echo: { seconds: 1.7, level: 0.26, tone: 1900 } },
]);

/** The files of one cue. */
export const clipsOf = (cue) => CUES[cue].clips ? Array.from({ length: CUES[cue].clips }, (_, index) => `${cue}-${index + 1}`) : [cue];
/** What is only heard in one place, in the order it is needed there. */
export const filesOf = ({ name, trap }) => [`ambience-${name}`, `${trap}-warn`, trap, `music-${name}`, `fight-${name}`, `guardian-${name}`, `turned-${name}`, ...clipsOf(`far-${name}`)];

const everything = [...Object.keys(CUES).flatMap(clipsOf), ...Object.keys(LOOPS)];
const local = new Set(PLACES.flatMap(filesOf));
/** What every place shares, shortest first. */
export const SHARED_FILES = Object.freeze(everything.filter((name) => !local.has(name)));
export const CLIP_FILES = Object.freeze(everything);

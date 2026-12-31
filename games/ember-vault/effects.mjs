import { createSoftParticles, createSweepTrail, defineSoftStyle } from "../../template/src/vfx/index.js";
import { RISE } from "./combat.mjs";
import { RETURN, drawFocusReturn, drawOrb, drawOrbBurst, drawPinCast, drawPinFlight, drawPinned, drawRift, drawRiftBurst, drawRiftCast, drawRiftTravel, drawSkid, drawStagger, drawStatuses } from "./ability-effects.mjs";
import { AMETHYST, arc, BURST, PEARL, SHAFT, SILVER, SPLINTER, STEEL, TAU, UP, VOID } from "./effect-shapes.mjs";
import { actorSize, projectileHeight } from "./visuals.mjs";
import { weighBlows, WEIGHTS } from "./weight.mjs";
import { STEP } from "./sim/world.mjs";
import { GUARD_LOW, inTimedWindow, isOpen, SHIELD, shieldState } from "./sim/shield.mjs";

export const EFFECT_LIMITS = Object.freeze({ particles: 384, quads: 1200 });

const styled = (styles) => Object.fromEntries(Object.entries(styles).map(([key, style]) => [key, defineSoftStyle(style)]));
// Matter is lit by the scene where it is drawn, so its colours are those of the thing itself.
const dust = { form: "smoke", solid: 1, speed: [0.8, 2], spread: 0.7, life: [0.4, 0.7], size: [0.24, 0.62], drag: 3, lift: 0.25, jitter: 0.06, color: "#b5a990", opacity: 0.75 };
const chips = { form: "chip", solid: 1, speed: [2.5, 6], spread: 0.8, life: [0.35, 0.6], size: [0.058, 0.044], gravity: 14, lift: 2.2, lead: 0.03, color: "#8d8374" };
const sparks = { speed: [5, 15], spread: 0.75, life: [0.18, 0.46], size: [0.036, 0.012], stretch: 0.034, gravity: 13, drag: 2.5, lift: 2, lead: 0.05,
  color: "#ffe6b4", cool: "#d2541c", opacity: 1 };
const motes = { speed: [2.5, 7], spread: 0.8, life: [0.25, 0.55], size: [0.036, 0.01], drag: 4.5, lift: 0.8, lead: 0.05, color: "#d9ccf4", cool: "#584a86", opacity: 0.9 };

// Wind-up warnings own burning ground. Effects are dust, stone, wood, ash and small sparks that die quickly.
const STYLES = {
  warden: styled({
    dust: { ...dust, count: 3 },
    chips: { ...chips, count: 4 },
    flash: { size: [0.34, 0.62], life: [0.09, 0.09], color: "#ffd9a0", opacity: 0.6 },
    cut: { size: [0.06, 0.012], aspect: 17, life: [0.13, 0.13], color: "#fff3dd", opacity: 1, spread: 0 },
    sparks: { ...sparks, count: 20 },
  }),
  ranger: styled({
    chips: { ...chips, form: "splinter", count: 4, aspect: 5, size: [0.022, 0.018], speed: [3, 7.5], spread: 0.5, gravity: 11, color: "#a08259" },
    dust: { ...dust, count: 2, size: [0.14, 0.38], color: "#bdb097", opacity: 0.45 },
    flash: { size: [0.22, 0.4], life: [0.08, 0.08], color: "#f4e6c4", opacity: 0.75 },
    sparks: { ...sparks, count: 10, speed: [7, 16], spread: 0.4 },
  }),
  arcanist: styled({
    dust: { ...dust, count: 4, speed: [0.9, 2.4], size: [0.2, 0.56], life: [0.4, 0.75], color: "#8f83ab", opacity: 0.52 },
    flash: { size: [0.36, 0.7], life: [0.12, 0.12], color: "#b79cff", opacity: 0.6 },
    sparks: { ...motes, size: [0.046, 0.012], count: 20 },
  }),
  hero: styled({
    chips: { ...chips, count: 3, size: [0.035, 0.026], speed: [2, 4.5], color: "#5d534b" },
    dust: { ...dust, count: 2 },
    flash: { size: [0.3, 0.55], life: [0.09, 0.09], color: "#ffb48c", opacity: 0.8 },
    sparks: { ...sparks, count: 14, speed: [3, 7], spread: 0.9, gravity: 9, color: "#ffd2a2" },
  }),
  release: styled({
    ranger: { ...dust, count: 2, speed: [0.8, 2], spread: 0.4, size: [0.06, 0.2], life: [0.18, 0.3], opacity: 0.25, color: "#b0a690" },
    arcanist: { ...motes, count: 6, speed: [0.8, 2.6], spread: 1.4 },
    smoke: { ...dust, count: 2, speed: [0.4, 1.2], spread: 1, size: [0.1, 0.34], color: "#7d7296", opacity: 0.32 },
    bloom: { size: [0.16, 0.36], life: [0.1, 0.1], color: "#b7a6dc", opacity: 0.4 },
  }),
  flight: styled({
    ranger: { size: [0.03, 0.012], aspect: 9, life: [0.11, 0.11], spread: 0, color: "#cfc8b6", opacity: 0.22 },
    arcanist: { ...motes, speed: [0.2, 0.9], spread: 2.2, life: [0.22, 0.45], size: [0.03, 0.008], jitter: 0.08, lift: 0.3, opacity: 0.75 },
    smoke: { ...dust, speed: [0.1, 0.4], spread: 1.5, size: [0.1, 0.26], life: [0.3, 0.5], color: "#7d7296", opacity: 0.3 },
  }),
  dodge: styled({
    kick: { ...dust, count: 9, speed: [1.2, 5], spread: 0.9, jitter: 0.22, color: "#c2b69c", size: [0.3, 0.8], life: [0.45, 0.85], opacity: 0.85 },
    grit: { ...chips, count: 4, size: [0.036, 0.028], speed: [2, 4.5], spread: 0.6, lift: 1.4 },
    scuff: { ...dust, count: 2, speed: [0.4, 1.3], jitter: 0.2, spread: 1.2, size: [0.26, 0.65], life: [0.4, 0.7], opacity: 0.8 },
    // A blow that just misses drags the air and a few pale sparks past the hero.
    graze: { ...dust, count: 3, speed: [2, 3.6], spread: 0.35, size: [0.09, 0.34], life: [0.25, 0.45], color: "#b4aea2", opacity: 0.36 },
    glint: { ...sparks, count: 5, speed: [5, 9], spread: 0.3, gravity: 5, color: "#fbf3df", cool: "#8d8878" },
  }),
  // What each attacker's blow throws up from the ground it hits.
  strike: {
    ordinary: styled({ dust: { ...dust, speed: [0.5, 1.2], size: [0.18, 0.46], opacity: 0.46 } }),
    gatekeeper: styled({ dust: { ...dust, speed: [1.2, 3], count: 2, size: [0.5, 1.35], life: [0.55, 1], jitter: 0.25, opacity: 0.85 },
      bits: { ...chips, speed: [1.5, 4], spread: 0.7, size: [0.1, 0.085], life: [0.5, 0.8], lift: 3.6 } }),
    "hollow-king": styled({ dust: { ...dust, speed: [1, 2.6], count: 2, size: [0.5, 1.35], life: [0.6, 1.1], jitter: 0.25, lift: 0.5, color: "#8a9199", opacity: 0.8 },
      bits: { ...motes, speed: [0.6, 2], life: [0.4, 0.9], size: [0.032, 0.01], lift: 1.6, color: "#d5dde0", cool: "#4c565c" } }),
    "vault-heart": styled({ dust: { ...dust, speed: [1, 2.6], count: 2, size: [0.5, 1.3], life: [0.55, 1], jitter: 0.25, lift: 0.6, color: "#988a7e", opacity: 0.9 },
      bits: { ...sparks, speed: [1.5, 4.5], spread: 0.8, life: [0.5, 1], size: [0.055, 0.02], gravity: 6, lift: 3, color: "#ffc27a", cool: "#7a2a12" } }),
  },
  // What a trap throws up from each of its plates.
  trap: {
    ledge: styled({ dust: { ...dust, count: 3, speed: [0.8, 2.4], size: [0.4, 1.1], life: [0.5, 1], jitter: 0.6, color: "#a89a80", opacity: 0.8 },
      bits: { ...chips, count: 5, speed: [1.5, 4], spread: 1.1, size: [0.09, 0.075], life: [0.45, 0.8], lift: 3.2, jitter: 0.6 } }),
    blades: styled({ dust: { ...dust, count: 1, speed: [0.5, 1.4], size: [0.2, 0.55], jitter: 0.5, opacity: 0.4 },
      bits: { ...sparks, count: 7, speed: [3, 8], spread: 1, size: [0.032, 0.01], lift: 3.5, jitter: 0.7 } }),
    vent: styled({ dust: { ...dust, count: 3, speed: [0.8, 2.2], spread: 0.6, size: [0.35, 1.1], life: [0.6, 1.2], lift: 2.2, jitter: 0.4, color: "#4a3f3a", opacity: 0.6 },
      bits: { ...sparks, count: 16, speed: [2, 7], spread: 0.7, life: [0.5, 1.1], size: [0.05, 0.016], gravity: 4, lift: 6, jitter: 0.6, color: "#ffc27a", cool: "#c2370e" } }),
  },
  // What items and upgrades set off, whoever carries them.
  fire: styled({
    flash: { size: [0.34, 0.66], life: [0.12, 0.12], color: "#ffb066", opacity: 0.7 },
    sparks: { ...sparks, count: 12, speed: [2, 8], lift: 3, gravity: 7 },
    dust: { ...dust, speed: [0.8, 2.4], spread: 0.8, size: [0.35, 1.1], life: [0.5, 1.1], lift: 2, color: "#4a3f3a", opacity: 0.55 },
    chips: { ...sparks, speed: [2, 7], spread: 0.9, life: [0.4, 0.95], size: [0.05, 0.014], gravity: 4, lift: 5, color: "#ffd08a", cool: "#c2370e" },
    lick: { ...sparks, count: 1, speed: [0.2, 0.9], spread: 0.6, life: [0.35, 0.8], size: [0.034, 0.01], gravity: -1.5, lift: 1.6, jitter: 0.1, color: "#ffc27a", cool: "#c2370e" },
    smoke: { ...dust, count: 1, speed: [0.2, 0.6], spread: 1, size: [0.2, 0.75], life: [0.7, 1.2], lift: 1.6, jitter: 0.3, color: "#3c3430", opacity: 0.38 },
  }),
  stone: styled({
    flash: { size: [0.3, 0.55], life: [0.09, 0.09], color: "#e8dcc4", opacity: 0.5 },
    sparks: { ...sparks, count: 7, speed: [3, 8] },
    dust: { ...dust, speed: [1.4, 3.4], spread: 0.6, size: [0.34, 0.95], life: [0.45, 0.85], opacity: 0.7 },
    chips: { ...chips, speed: [1.8, 4.6], size: [0.075, 0.06], lift: 3 },
  }),
  shade: styled({
    flash: { size: [0.34, 0.62], life: [0.1, 0.1], color: "#b9aede", opacity: 0.6 },
    sparks: { ...motes, count: 12, color: "#cfc6e8", cool: "#3f3560" },
    dust: { ...dust, speed: [1, 3], spread: 1, size: [0.3, 0.95], life: [0.5, 0.95], lift: 0.6, color: "#2d2838", opacity: 0.75 },
    chips: { ...motes, speed: [1.5, 5], life: [0.35, 0.8], size: [0.04, 0.01], lift: 1.4, color: "#cfc6e8", cool: "#3f3560" },
    wisp: { ...dust, count: 1, speed: [0.1, 0.5], spread: 1.2, size: [0.24, 0.6], life: [0.35, 0.6], lift: 1.2, jitter: 0.22, color: "#2d2838", opacity: 0.6 },
  }),
  ash: styled({
    flash: { size: [0.3, 0.6], life: [0.1, 0.1], color: "#c9bfb4", opacity: 0.5 },
    sparks: { ...sparks, count: 6, speed: [2, 6], color: "#e8b98a" },
    dust: { ...dust, speed: [1.8, 4.4], spread: 0.7, size: [0.45, 1.4], life: [0.7, 1.3], lift: 0.5, color: "#77716b", opacity: 0.8 },
    chips: { form: "chip", solid: 1, speed: [1, 3.5], spread: 1.1, life: [0.8, 1.6], size: [0.045, 0.026], lift: 2, drag: 1.6, jitter: 0.3, color: "#3f3b38", opacity: 0.9 },
  }),
  ...styled({
    finish: { ...dust, count: 3, speed: [0.6, 1.6], size: [0.2, 0.7], life: [0.45, 0.8], color: "#6a625a", opacity: 0.42 },
    fall: { ...dust, count: 7, speed: [0.7, 1.7], spread: 1.45, size: [0.2, 0.62], life: [0.45, 0.8], jitter: 0.12 },
    embers: { speed: [0.1, 0.4], spread: 1.2, life: [0.5, 0.9], size: [0.03, 0.01], lift: 1.2, drag: 0.6, jitter: 0.22, color: "#ffbf7d", cool: "#7a2a12", opacity: 0.9 },
    flake: { form: "chip", solid: 1, speed: [0.1, 0.45], spread: 1.4, life: [0.7, 1.2], size: [0.034, 0.02], lift: 0.8, drag: 0.7, jitter: 0.25, color: "#4a4541", opacity: 0.85 },
  }),
};
/** Gaining a level: light stands on the hero for a moment, and embers rise out of the ground around it. */
const ASCEND = { life: 1.1, warm: [1, 0.74, 0.36], pale: [1, 0.93, 0.76], up: { x: 0, y: 1, z: 0 },
  ...styled({
    motes: { speed: [0.3, 1.1], spread: 1.5, count: 40, life: [0.7, 1.5], size: [0.045, 0.012], lift: 3.4, drag: 1.1, jitter: 0.7, color: "#ffe6ae", cool: "#d2541c", opacity: 1 },
    ring: { ...dust, count: 14, speed: [2.5, 4.5], spread: 3.2, size: [0.3, 0.9], life: [0.5, 0.9], jitter: 0.3, color: "#c7a878", opacity: 0.6 },
    flash: { size: [0.7, 2.4], life: [0.4, 0.4], color: "#ffd790", opacity: 0.75 },
  }) };
/** An oath sworn: the same light, cold, and nothing in it falls back down. */
const SWEAR = { ...ASCEND, life: 1.4, warm: [0.42, 0.86, 0.94], pale: [0.86, 0.97, 1],
  ...styled({
    motes: { speed: [0.3, 1.1], spread: 1.5, count: 44, life: [0.8, 1.7], size: [0.045, 0.012], lift: 3, drag: 1.1, jitter: 0.8, color: "#cdf6ff", cool: "#2b7d92", opacity: 1 },
    ring: { ...dust, count: 12, speed: [2, 4], spread: 3.2, size: [0.3, 0.9], life: [0.6, 1.1], jitter: 0.3, color: "#86a6ac", opacity: 0.5 },
    flash: { size: [0.7, 2.4], life: [0.45, 0.45], color: "#8fe6f5", opacity: 0.7 },
  }) };
/** The ground breaking open over whoever climbs out of it, a seal giving way and a champion taking up its blade. */
const EVENT = styled({
  burst: { ...dust, count: 7, speed: [0.9, 2.6], spread: 1.6, size: [0.35, 1], life: [0.5, 1], jitter: 0.3, color: "#8d8272", opacity: 0.85 },
  clods: { ...chips, count: 9, speed: [2, 4.6], spread: 1, size: [0.095, 0.075], life: [0.45, 0.8], lift: 3.6, jitter: 0.3, color: "#5f564b" },
  crumbs: { ...chips, count: 3, speed: [1, 2.6], spread: 1.2, size: [0.06, 0.045], life: [0.35, 0.6], lift: 2.4, jitter: 0.45, color: "#5f564b" },
  haze: { ...dust, count: 2, speed: [0.4, 1.2], spread: 1.6, size: [0.3, 0.8], life: [0.5, 0.9], jitter: 0.4, color: "#8d8272", opacity: 0.6 },
  seal: { ...motes, count: 60, speed: [2, 6], spread: 3.2, life: [0.5, 1.2], size: [0.05, 0.012], lift: 2.6, drag: 2.4, jitter: 0.6, color: "#ead9ff", cool: "#6b3fb0", opacity: 1 },
  wake: { ...sparks, count: 40, speed: [2, 6], spread: 3.2, life: [0.5, 1.1], size: [0.045, 0.014], gravity: 3, lift: 4, jitter: 0.5, color: "#ffe2a0", cool: "#a8641c" },
  ring: { ...dust, count: 18, speed: [3, 5.5], spread: 3.2, size: [0.35, 1.1], life: [0.5, 1], jitter: 0.4, color: "#a59a88", opacity: 0.7 },
});
/** What an elite gives off while it lives, and what its shield, ward and hunger look like when they work. */
const AFFIXES = {
  burning: styled({
    lick: { ...sparks, count: 2, speed: [0.2, 0.8], spread: 0.7, life: [0.4, 0.9], size: [0.045, 0.012], gravity: -1.5, lift: 1.8, jitter: 0.24, color: "#ffc27a", cool: "#c2370e" },
    smoke: { ...dust, count: 1, speed: [0.2, 0.5], spread: 1, size: [0.2, 0.6], life: [0.6, 1.1], lift: 1.6, jitter: 0.2, color: "#3c3430", opacity: 0.3 },
  }),
  leeching: styled({
    wisp: { ...motes, count: 1, speed: [0.1, 0.4], spread: 1.2, life: [0.6, 1.1], size: [0.045, 0.012], gravity: 1.2, lift: 0.2, jitter: 0.3, color: "#ff5570", cool: "#5a0a1a", opacity: 1 },
    haze: { ...dust, count: 1, speed: [0.1, 0.3], spread: 1.2, size: [0.24, 0.6], life: [0.5, 0.9], lift: 0.2, jitter: 0.24, color: "#3a0d16", opacity: 0.42 },
  }),
  gravebound: styled({
    earth: { ...dust, count: 1, speed: [0.1, 0.4], spread: 1.4, size: [0.2, 0.7], life: [0.7, 1.3], lift: 0.5, jitter: 0.4, color: "#4a4b3c", opacity: 0.4 },
    mote: { ...motes, count: 1, speed: [0.05, 0.3], spread: 1.2, life: [0.7, 1.3], size: [0.036, 0.01], gravity: -0.6, lift: 0.4, jitter: 0.4, color: "#b9cda4", cool: "#43553a", opacity: 0.9 },
  }),
  warded: styled({
    mote: { ...motes, count: 1, speed: [0.05, 0.3], spread: 1.4, life: [0.6, 1.2], size: [0.036, 0.01], lift: 0.8, jitter: 0.42, color: "#d2efff", cool: "#2f6f9a", opacity: 1 },
  }),
  swift: styled({
    streak: { ...motes, count: 2, speed: [0.6, 1.6], spread: 0.25, life: [0.2, 0.4], size: [0.026, 0.006], stretch: 0.16, lift: 0.1, jitter: 0.34, color: "#eef7d4", cool: "#7d8a5e", opacity: 0.9 },
  }),
};
/** What rises off a guardian once half its strength is gone, and what bursts from it as it turns. */
const FURIES = Object.fromEntries(Object.entries({ gatekeeper: ["#ffb060", "#c2370e"], "hollow-king": ["#ff7d92", "#8a1030"], "vault-heart": ["#ffc070", "#d23a0a"] }).map(([kind, [color, cool]]) => [kind, styled({
  rise: { ...sparks, count: 2, speed: [0.2, 0.9], spread: 0.8, life: [0.5, 1.2], size: [0.05, 0.012], gravity: -1.8, lift: 1.6, jitter: 0.42, color, cool },
  smoke: { ...dust, count: 1, speed: [0.2, 0.5], spread: 1, size: [0.3, 0.9], life: [0.7, 1.2], lift: 1.5, jitter: 0.3, color: "#2f2a2a", opacity: 0.32 },
  burst: { ...sparks, count: 70, speed: [4, 12], spread: 3.1, life: [0.35, 0.95], size: [0.055, 0.014], gravity: 5, lift: 3, jitter: 0.5, color, cool },
  flash: { size: [1.6, 3.4], life: [0.2, 0.2], color, opacity: 0.45 },
})]));
const ANSWERS = styled({
  clash: { ...sparks, count: 16, speed: [4, 11], spread: 0.8 },
  glint: { size: [0.3, 0.6], life: [0.09, 0.09], color: "#fff0d2", opacity: 0.8 },
  shards: { ...motes, count: 26, speed: [2.5, 7], spread: 1.6, life: [0.3, 0.75], size: [0.055, 0.014], gravity: 7, lift: 2, jitter: 0.3, color: "#e2f5ff", cool: "#2f7fb4", opacity: 1 },
  flare: { size: [0.9, 1.7], life: [0.16, 0.16], color: "#8fd4ff", opacity: 0.6 },
  drain: { ...motes, count: 14, speed: [5, 9], spread: 0.22, life: [0.22, 0.42], size: [0.06, 0.016], drag: 1.6, lift: 0.4, jitter: 0.2, color: "#ff6a80", cool: "#7d1024", opacity: 1 },
});
/** The hero's own shield. A held blow sprays off its edge, a timed one drives everything back at the attacker, and a broken guard gives way. */
const GUARDS = {
  block: styled({
    dust: { ...dust, count: 3, speed: [0.8, 1.8], size: [0.16, 0.46], life: [0.35, 0.6], opacity: 0.55 },
    flash: { size: [0.26, 0.42], life: [0.08, 0.08], color: "#ffd09a", opacity: 0.55 },
    splinters: { ...chips, form: "splinter", count: 6, aspect: 4.5, size: [0.03, 0.026], speed: [2.5, 5.5], spread: 0.9, lift: 1.8, color: "#a5804f" },
    sparks: { ...sparks, count: 14, speed: [3.5, 8.5], spread: 0.9, life: [0.22, 0.42], size: [0.026, 0.01], lead: 0.06 },
  }),
  timed: styled({
    flash: { size: [0.34, 0.62], life: [0.09, 0.09], color: "#fff0d8", opacity: 0.6 },
    chips: { ...chips, count: 6, speed: [4, 8], spread: 0.5, size: [0.05, 0.04], color: "#8b9095" },
    sparks: { ...sparks, count: 26, speed: [8, 17], spread: 0.7, life: [0.25, 0.5], size: [0.03, 0.01], lead: 0.07, color: "#fff3d6", cool: "#c06a2c" },
  }),
  break: styled({
    dust: { ...dust, count: 9, speed: [1.2, 3.4], spread: 1.1, size: [0.36, 1.15], life: [0.7, 1.15], jitter: 0.2, color: "#857c72", opacity: 0.62 },
    boards: { ...chips, count: 9, speed: [2.5, 5.5], spread: 1, size: [0.2, 0.17], life: [0.7, 1.1], lift: 3.2, color: "#8c7a63" },
    splinters: { ...chips, form: "splinter", count: 22, aspect: 5, speed: [3, 7.5], spread: 1.2, size: [0.056, 0.05], life: [0.6, 1], lift: 2.8, color: "#b09c7e" },
    sparks: { ...sparks, count: 8, speed: [3, 6], spread: 0.9, color: "#e08a4a", cool: "#5a2212" },
  }),
  counter: styled({
    ring: { ...dust, count: 9, speed: [2.8, 4.6], spread: 3.1, lift: 0.1, size: [0.24, 0.8], life: [0.4, 0.7], opacity: 0.5 },
    lance: { size: [0.09, 0.016], aspect: 19, life: [0.18, 0.18], spread: 0, color: "#fff1d8", opacity: 0.95 },
    chips: { ...chips, count: 12, speed: [4, 10], spread: 0.6, size: [0.1, 0.08], life: [0.45, 0.8], lift: 2.8 },
    sparks: { ...sparks, count: 18, speed: [9, 20], spread: 0.8, life: [0.3, 0.6], size: [0.034, 0.012], jitter: 0.2, lead: 0.16 },
  }),
};
/** A heavy blow goes through its target: a pale line, and dust driven out behind it. */
const HEAVY = styled({
  lance: { size: [0.06, 0.012], aspect: 15, life: [0.13, 0.13], spread: 0, color: "#f6ead2", opacity: 0.8 },
  wake: { ...dust, count: 6, speed: [2.6, 5.5], spread: 0.45, size: [0.2, 0.8], life: [0.35, 0.65], opacity: 0.62 },
});
const STUN = styled({
  sparks: { ...sparks, speed: [3, 7], spread: 3.1, life: [0.25, 0.5], size: [0.03, 0.01], lift: 1.5, color: "#fff2d4", cool: "#8f7a55" },
  dust: { ...dust, speed: [1.2, 2.6], spread: 3.1, lift: 0.1, size: [0.2, 0.62], opacity: 0.55 },
});
/** Set off, the orb throws violet shards. Going out, it lets grey smoke sink and a few motes with it. */
const ORB = styled({
  shards: { ...motes, count: 34, speed: [5, 13], spread: 3.2, life: [0.3, 0.7], size: [0.055, 0.014], gravity: 5, lift: 1.6, color: "#e6d8ff", cool: "#5c3aa8", opacity: 1 },
  smoke: { ...dust, count: 7, speed: [1.5, 3.4], spread: 3.2, size: [0.3, 1], life: [0.45, 0.85], color: "#8f83ab", opacity: 0.5 },
  fizzle: { ...motes, count: 6, speed: [0.2, 0.7], spread: 3.2, life: [0.4, 0.8], gravity: 2.4, lift: 0, color: "#a898c8" },
  sigh: { ...dust, count: 4, speed: [0.2, 0.6], spread: 1.4, size: [0.16, 0.5], life: [0.5, 0.9], lift: 0.5, color: "#77718a", opacity: 0.4 },
});
/** Where the shield is held while its drawn place is not known: metres in front of the hero and above the ground. */
const HELD = { ahead: 0.55, up: 1.15 };
/** Seconds for the shield to come up and to go down again, and for the arm to drive a blow back. */
const BRACE = { up: 0.07, down: 0.16 }, DRIVE = 0.34, JOLT = 0.2;
/** The point of its clip at which the hero stands behind the shield. A held blow knocks the arm back from it. */
const STANCE = 0.36;
const WARD = [0.5, 0.82, 1];
/** Metres an actor moves in a second before it leaves a streak behind. */
const HASTY = 2.2;

/** Areas that give off something for as long as they are there. */
const LINGERING = {
  "burning-ground": { styles: [STYLES.fire.lick, STYLES.fire.smoke], spread: 0.95, high: 0.2 },
  shade: { styles: [STYLES.shade.wisp], spread: 0.15, high: 1.4 },
};
const spotOf = ({ kind, x, z }) => `${kind} ${x} ${z}`;
const MAX_STRIKE_SPOTS = 22;
/** Traps farther from the hero than this are off the screen. */
const TRAP_SEEN = 16;

const WARM = [1, 0.62, 0.24], RED = [1, 0.24, 0.14], IVORY = [1, 0.95, 0.84];
/** Seconds that a cast is still seen for after it lands. */
const RELEASE = 0.22;
/** What a cast throws up at the hero's feet. Skills that send something out keep it low, so what they send is seen. */
const CAST_SPARKS = { secondary: 8, skill1: 8, skill2: 14, ultimate: 28, "fan-of-arrows": 0, "pinning-shot": 4, "unstable-orb": 4 };
/** Seconds that a furrow and a broken stance are seen for, and that a driven enemy throws up dust. */
const SKID = 0.6, SKID_DUST = 0.2, STAGGER = 0.36;
export const FIELD_STYLES = {
  earthsplitter: "warden", reprisal: "warden", cleave: "warden",
  "rift-step": "arcanist", "unstable-orb": "arcanist", "hollow-star": "arcanist", starfall: "arcanist",
  snare: "ranger", "arrow-rain": "ranger",
  "burning-ground": "fire", "fire-burst": "fire", shockwave: "stone", shade: "shade", "ash-burst": "ash",
};
/** The front an item's burst sends out: its colour, how wide it is drawn and how strong. */
const FRONTS = {
  "fire-burst": { color: [1, 0.62, 0.24], width: 0.42, opacity: 0.95 },
  shockwave: { color: [0.86, 0.82, 0.72], width: 0.34, opacity: 0.7 },
  shade: { color: [0.78, 0.72, 0.95], width: 0.2, opacity: 0.8 },
  "ash-burst": { color: [0.62, 0.58, 0.54], width: 0.6, opacity: 0.75 },
};
const FLAME = [[1, 0.42, 0.1], [1, 0.74, 0.34]], SHADOW = [0.05, 0.04, 0.08];

/** Bands of light close round a warded elite as it raises its weapon. One blow breaks them. */
function drawWards(batch, world, poseOf, alpha) {
  for (const { id, affix, hp } of world.enemies) {
    const state = affix === "warded" && hp > 0 && world.enemyAttacks.get(id);
    if (!(state?.windup > 0) || state.broken) continue;
    const pose = poseOf(id, alpha), size = actorSize(world.actors.get(id));
    if (!pose) continue;
    const closed = Math.min(1, (state.attack.windup - state.windup) / 0.18), radius = (1.5 - 0.65 * closed) * size;
    for (const [i, height] of [0.35, 1.05, 1.75].entries()) {
      arc(batch, pose, radius * (i === 1 ? 1.08 : 1), WARD, { yaw: world.time * (i === 1 ? -2.4 : 2) + i * 2, span: TAU * 0.8, y: height * size, width: 0.09, opacity: 0.85 * closed });
    }
    batch.sprite(pose.x, 1.05 * size, pose.z, 1.5 * size, 1.7 * size, WARD, 0.16 * closed);
  }
}

// Three ribbons of ash fall inwards. Their tips meet the star just before the collapse.
function hollow(batch, at, radius, time, size) {
  const y = 1.15 + 0.1 * Math.sin(time * 7);
  for (let arm = 0; arm < 3; arm++) {
    let a, b;
    for (let i = 0; i <= 20; i++) {
      const t = i / 20, angle = arm * TAU / 3 + time * 4 + t * 3.8;
      const r = (1 - t) * radius + 0.24 * t;
      const x = at.x + Math.sin(angle) * r, z = at.z + Math.cos(angle) * r;
      const c = { x, y: 0.18 + (y - 0.18) * t * t, z }, d = { x, y: c.y + 0.06 + t * 0.18, z };
      if (i) batch.band(a, b, t * 0.7, c, d, t * 0.7, AMETHYST, 1, true);
      if (i % 3 === 0) batch.sprite(x, c.y, z, 0.06, 0.12, PEARL, 0.9, 1, null, 2, t, t);
      a = c;
      b = d;
    }
  }
  batch.sprite(at.x, y, at.z, size * 2.4, size * 2.4, AMETHYST, 0.84);
  // Nothing at all in the middle, with the light bent round it.
  for (const share of [1, 0.8]) batch.sprite(at.x, y, at.z, size * share, size * share, VOID, 1, 1);
  arc(batch, at, size * 1.15, PEARL, { width: 0.07 + size * 0.06, y, opacity: 0.9 });
}

const BOLT_AXIS = { x: 0.32, y: 1, z: -0.15 };

// Each volley has a leader that lands on the damage beat. Smaller bolts fall in its wake.
function starfall(batch, area) {
  const { remaining, duration, interval, shape: { radius } } = area;
  const time = duration - remaining;
  arc(batch, area, radius, AMETHYST, { left: remaining / duration, width: 0.18 });
  for (let i = 0; i < 13; i++) {
    const beat = time / interval - i / 14, wave = Math.floor(beat);
    if (wave < 0) continue;
    const part = beat - wave, angle = i * 2.4 + wave * 1.94;
    const r = i ? radius * Math.sqrt(i / 14) : 0;
    const x = area.x + Math.cos(angle) * r, z = area.z + Math.sin(angle) * r;
    const y = 10 * (1 - part * part);
    const scale = i ? 0.65 : remaining < interval ? 2 : 1.2;
    const px = x + y * BOLT_AXIS.x, pz = z + y * BOLT_AXIS.z;
    const bolt = (height, width, length, color, opacity) => batch.sprite(
      px + height * BOLT_AXIS.x, y + height, pz + height * BOLT_AXIS.z, width * scale, length, color, opacity, 0, BOLT_AXIS);
    bolt(1.6, 0.26, 2.8, AMETHYST, 0.74);
    bolt(1.25, 0.078, 2.1, PEARL, 1);
    bolt(0.48, 0.24, 0.44, PEARL, 0.94);
    if (part > 0.78) batch.sprite(x, 0.2, z, 0.55 * scale, 0.42, AMETHYST, (part - 0.78) * 3);
  }
}

function drawArcanist(batch, world, pose, cast, age, release, bursts, alpha) {
  if (cast?.skill === "starfall") {
    for (let i = 0; i < 6; i++) {
      const angle = TAU * i / 6 + age * 1.5;
      const x = pose.x + Math.sin(angle) * 1.05, z = pose.z + Math.cos(angle) * 1.05;
      batch.sprite(x, 0.65 + age * 1.45, z, 0.16, 0.55 + age, AMETHYST, 0.88, 0, UP);
      batch.sprite(x, 0.95 + age * 1.6, z, 0.08, 0.48, PEARL, 1, 0, UP);
    }
  }
  if (cast?.skill === "hollow-star") hollow(batch, pose, 1.5 - age * 0.5, age, 0.15 + age * 0.35);
  if (cast?.skill === "rift-step") drawRiftCast(batch, pose, age);
  if (release?.skill === "rift-step") drawRiftTravel(batch, release, pose, release.life / RELEASE);
  for (const area of world.areas) {
    if (area.kind === "starfall") starfall(batch, area);
    if (area.kind === "hollow-star") {
      const { previous, remaining, duration, shape } = area;
      const at = { x: area.x + (previous.x - area.x) * (1 - alpha), z: area.z + (previous.z - area.z) * (1 - alpha) };
      arc(batch, at, shape.radius, AMETHYST, { left: remaining / duration });
      hollow(batch, at, shape.radius * Math.min(1, remaining * 4), duration - remaining, 0.54 + 0.26 * Math.exp(-8 * remaining));
    }
    if (area.kind === "unstable-orb") {
      const { previous = area, remaining, duration, shape, charged } = area, time = duration - remaining;
      const at = { x: area.x + (previous.x - area.x) * (1 - alpha), z: area.z + (previous.z - area.z) * (1 - alpha) };
      drawOrb(batch, at, { radius: shape.radius, time, left: remaining / duration, arm: charged.arm });
    }
    if (area.kind === "rift-step") drawRift(batch, area);
  }
  for (const area of bursts) {
    if (area.kind === "unstable-orb") { drawOrbBurst(batch, area); continue; }
    if (area.kind === "rift-step") { drawRiftBurst(batch, area); continue; }
    const left = area.life / BURST;
    if (area.kind === "starfall") {
      for (let i = 0; i < 8; i++) {
        const x = Math.sin(i * TAU / 8), z = Math.cos(i * TAU / 8);
        batch.sprite(area.x + x, 1.2, area.z + z, 0.15 * left, 2.6, AMETHYST, left, 0, { x, y: 1.6, z });
      }
    }
    arc(batch, area, area.shape.radius * (1 - left ** 3), PEARL, { opacity: left, width: 0.3 });
    batch.sprite(area.x, 1, area.z, left, 2.8 * left, AMETHYST, left, 0, UP);
  }
}

function trap(batch, at, radius, height, twist, opacity) {
  arc(batch, at, radius, SILVER, { y: height, width: 0.1, opacity });
  for (let i = 0; i < 10; i++) {
    const yaw = i * TAU / 10 + twist;
    const point = (angle, distance, y) => ({ x: at.x + Math.sin(angle) * distance, y, z: at.z + Math.cos(angle) * distance });
    const tip = point(yaw, radius * 0.76, height + 0.28);
    batch.band(point(yaw - 0.17, radius, height), point(yaw + 0.17, radius, height), opacity,
      tip, { ...tip, y: tip.y + 0.045 }, opacity, SILVER, 1, true);
  }
}

const ASHWOOD = [0.8, 0.74, 0.6];
const RAIN_AXIS = { x: -0.5, y: 1, z: 0.22 };

// Keep each arrow embedded for a fraction of a beat before it fades. The same
// points on the shaft place its fletching and trail throughout the fall.
function arrowRain(batch, area, time, fade = 1) {
  const radius = area.shape.radius;
  for (let i = 0; i < 32; i++) {
    const beat = time / area.interval - i / 32, wave = Math.floor(beat);
    if (wave < 0) continue;
    const part = beat - wave, y = Math.max(0, 7 - 12 * part);
    const angle = 2.4 * i + wave * 1.24, distance = radius * Math.sqrt((i + 0.5) / 32);
    const x = area.x + Math.cos(angle) * distance, z = area.z + Math.sin(angle) * distance;
    const alpha = Math.min(1, (1 - part) * 5) * fade;
    const along = (height, width, length, color, solid, opacity) => {
      const h = y + height;
      batch.sprite(x + h * RAIN_AXIS.x, h, z + h * RAIN_AXIS.z, width, length, color, opacity * alpha, solid, RAIN_AXIS);
    };
    along(0.54, 0.047, 0.85, SHAFT, 1, 1);
    along(0.96, 0.076, 0.25, SILVER, 1, 1);
    if (y > 0) along(1.3, 0.058, 1.6, SILVER, 0, 0.82);
    else batch.sprite(x, 0.1, z, 0.3, 0.17, PEARL, alpha * (1 - part));
  }
}

/** One arrow of the fan: pale wood and a bright head, both lit by the scene, so five of them stay five. */
function arrow(batch, { x, y, z }, axis, opacity = 1) {
  batch.sprite(x, y, z, 0.042, 0.5, ASHWOOD, opacity, 1, axis, SPLINTER, 0.3);
  batch.sprite(x + axis.x * 0.44, y, z + axis.z * 0.44, 0.085, 0.17, SILVER, opacity, 1, axis, SPLINTER, 0.6);
}

function drawRanger(batch, world, pose, bow, projectiles, cast, age, bursts, release) {
  const rain = cast ?? release;
  if (rain?.skill === "arrow-rain") {
    const loft = cast ? age * 0.7 : 0.7 + 4 * (1 - release.life / RELEASE);
    for (let i = -2; i <= 2; i++) {
      const side = i * (0.08 + loft * 0.09);
      const x = rain.aim.x + side * rain.aim.z, z = rain.aim.z - side * rain.aim.x;
      const axis = { x: x * 0.45, y: 1, z: z * 0.45 };
      batch.sprite(pose.x + x, 1.65 + loft - Math.abs(i) * 0.16, pose.z + z,
        0.055, 0.45 + loft * 0.28, SILVER, 0.95 - Math.abs(i) * 0.14, 0, axis);
    }
  }
  if (cast?.skill === "pinning-shot") drawPinCast(batch, pose, cast.aim, age);
  if (cast?.skill === "snare") {
    const at = { x: pose.x + cast.aim.x * 0.8, z: pose.z + cast.aim.z * 0.8 };
    trap(batch, at, 0.4, 0.65 + age * 0.5, age, 1);
  }
  for (const area of world.areas) {
    if (area.kind === "arrow-rain") {
      arc(batch, area, area.shape.radius, SILVER, { left: area.remaining / area.duration, width: 0.18 });
      arrowRain(batch, area, area.duration - area.remaining);
    }
    if (area.kind !== "snare") continue;
    const left = area.remaining / area.duration, { origin } = area;
    arc(batch, area, area.shape.radius, SILVER, { left });
    const at = { x: area.x + (origin.x - area.x) * left, z: area.z + (origin.z - area.z) * left };
    trap(batch, at, 0.42 + (1 - left) ** 4, 0.14 + left + 6 * left * (1 - left), left * TAU, 1);
  }
  for (const area of bursts) {
    const left = area.life / BURST;
    if (area.kind === "snare") trap(batch, area, 0.42 + (area.shape.radius - 0.42) * left, 0.14 + (1 - left) * 0.6, 0, left);
    if (area.kind === "arrow-rain") {
      arrowRain(batch, { ...area, interval: 0.5 }, area.duration + BURST - area.life, left);
      arc(batch, area, area.shape.radius * (1 - left ** 3), SILVER, { opacity: left, width: 0.22 });
    }
  }
  if (cast?.skill === "fan-of-arrows") {
    const yaw = Math.atan2(cast.aim.x, cast.aim.z);
    for (let i = -2; i <= 2; i++) {
      const angle = yaw + i * world.skills.table.secondary.spread / 4;
      const x = Math.sin(angle), z = Math.cos(angle), distance = 1.4 - age * 0.48;
      arrow(batch, { x: pose.x + distance * x, y: 1.25, z: pose.z + distance * z }, { x, y: 0, z }, Math.min(1, age * 4));
    }
  }
  const { charge } = world.playerAttack;
  if (charge > 0) {
    const yaw = Math.atan2(world.aim.x, world.aim.z);
    arc(batch, pose, 1.1, SILVER, { yaw, span: 1.65, left: charge, width: 0.14 });
    if (bow) batch.sprite(bow.x, bow.y, bow.z, 0.11 + charge * 0.25, 0.11 + charge * 0.25, SILVER, charge);
  }
  for (const shot of projectiles) {
    const { x, z, dx, dz } = shot, y = projectileHeight(shot), axis = { x: dx, y: 0, z: dz };
    if (shot.attack === "pinning-shot") drawPinFlight(batch, shot);
    else if (shot.attack === "fan-of-arrows") {
      arrow(batch, { x, y, z }, axis);
      // The air behind an arrow starts at the bow, not behind the archer.
      const wake = Math.min(0.6, (Math.hypot(x - pose.x, z - pose.z) - 1) / 2);
      if (wake > 0) batch.sprite(x - dx * (0.45 + wake), y, z - dz * (0.45 + wake), 0.028, wake, SILVER, 0.26, 0, axis);
    } else if (shot.charge === 1) batch.sprite(x - dx * 0.8, y, z - dz * 0.8, 0.07, 1.2, SILVER, 0.8, 0, axis);
  }
}

/**
 * An arc on the ground shows which side the raised shield covers and how much guard is left. It is white for as long as
 * a blow still counts as timed. Broken, it stays as a red line that closes again. Whoever stands open wears a ring that
 * runs out.
 */
function drawShield(batch, world, pose, brace, poseOf, alpha) {
  const { shield, stats, aim } = world;
  if (!shield) return;
  const { share, broken } = shieldState(shield, stats), yaw = Math.atan2(aim.x, aim.z);
  if (broken) arc(batch, pose, 1.3, RED, { yaw, span: SHIELD.arc, left: 1 - shield.broken / SHIELD.broken, width: 0.1, opacity: 0.6 });
  else if (brace > 0) {
    const timed = inTimedWindow(shield, stats);
    arc(batch, pose, 1.18 + 0.12 * brace, timed ? IVORY : share < GUARD_LOW ? WARM : STEEL,
      { yaw, span: SHIELD.arc, left: share, width: timed ? 0.24 : 0.15, opacity: 0.85 * brace });
  }
  for (const foe of world.enemies) {
    const state = foe.hp > 0 && world.enemyAttacks.get(foe.id);
    if (!isOpen(state) || !(state.counter || state.exposed)) continue;
    const at = poseOf(foe.id, alpha) ?? foe, left = Math.min(1, state.opened / stats.openTime);
    arc(batch, at, 0.8 * actorSize(foe) + 0.5 * left, IVORY, { left, width: state.counter ? 0.16 : 0.08, opacity: state.counter ? 0.95 : 0.7 });
  }
}

function drawWarden(batch, world, pose, cast, age, bursts) {
  const dash = world.skills.dash;
  const guard = world.statuses.get("hero", "guard");
  if (guard) {
    const left = guard.remaining / guard.duration;
    arc(batch, pose, 1.05, STEEL, { left, width: 0.16 });
    // Six steel plates rise into place and fold down as the guard breaks.
    const raised = Math.min(1, (guard.duration - guard.remaining) * 5, guard.remaining * 3);
    for (let i = 0; i < 6; i++) {
      const yaw = i * TAU / 6, x = Math.sin(yaw), z = Math.cos(yaw);
      const at = (u, y) => ({ x: pose.x + x + z * u, z: pose.z + z - x * u, y: 0.12 + y * raised });
      for (const sign of [-1, 1]) {
        batch.band(at(0, 0), at(0, 1.25), 0.52, at(sign * 0.38, 0.38), at(sign * 0.38, 1.12), 0.22, STEEL, 1, true);
        batch.band(at(0, 1.21), at(0, 1.32), 0.92, at(sign * 0.38, 1.08), at(sign * 0.38, 1.19), 0.7, STEEL, 1, true);
        batch.band(at(0, 0), at(0, 0.13), 0.93, at(sign * 0.38, 0.38), at(sign * 0.38, 0.49), 0.62, STEEL, 1, true);
      }
    }
  }
  if (cast || dash) {
    const { x, z } = dash?.aim ?? cast.aim;
    const yaw = Math.atan2(x, z);
    if (cast?.skill === "earthsplitter") {
      for (const side of [-1, 1]) for (let i = 0; i < 6; i++) {
        const along = i * 0.35 + 0.5;
        batch.sprite(pose.x + x * along + side * z * 0.35, 0.14, pose.z + z * along - side * x * 0.35,
          0.065, 0.28, STEEL, 0.75, 0, { x, y: 0, z });
      }
    } else arc(batch, pose, 0.95 + age * 0.25, STEEL,
      { yaw, span: cast?.skill === "last-bastion" ? TAU : 2.2, y: 0.9, width: dash ? 0.32 : 0.18 });
  }
  for (const area of bursts) {
    const t = 1 - area.life / BURST;
    if (area.kind === "earthsplitter") {
      for (let i = 0; i < 22; i++) {
        const along = area.shape.length * (i + 0.5) / 22, side = 0.14 * Math.sin(i * 2);
        const x = area.x + along * area.dx + side * area.dz, z = area.z + along * area.dz - side * area.dx;
        for (const s of [-1, 1]) batch.sprite(x + s * area.dz * t, 0.18 + Math.sin(t * Math.PI) * 0.48,
          z - s * area.dx * t, 0.11, 0.32, STEEL, 1 - t, 1, { x: s * area.dz, y: 1, z: -s * area.dx }, 2, i / 22, t);
      }
    } else {
      const { shape, dx, dz } = area;
      arc(batch, area, shape.radius * (0.25 + 0.75 * (1 - (1 - t) ** 3)), STEEL, { yaw: Math.atan2(dx, dz),
        y: shape.angle ? 1 : 0.27, span: shape.angle, width: 0.22, opacity: 1 - t });
    }
  }
}

/** What items and upgrades leave in the world, drawn alike for every class. */
function drawEffectsOfItems(batch, areas, bursts) {
  for (const area of areas) {
    if (area.kind !== "shade") continue;
    // Whoever stood here a moment ago, thinning out until it bursts.
    const left = area.remaining / area.duration, sway = Math.sin(area.remaining * 21) * 0.05;
    batch.sprite(area.x + sway, 0.75, area.z, 0.34, 0.8, SHADOW, 0.35 + 0.4 * left, 1, UP);
    batch.sprite(area.x + sway, 1.55, area.z, 0.17, 0.2, SHADOW, 0.5 + 0.4 * left, 1, UP);
    arc(batch, area, 0.55 + left * (area.shape.radius - 0.55), FRONTS.shade.color, { width: 0.07, opacity: 0.55 });
  }
  for (const { kind, x, z, shape, life } of bursts) {
    const front = FRONTS[kind];
    if (!front) continue;
    const left = life / BURST, reach = 1 - left ** 3;
    arc(batch, { x, z }, shape.radius * (0.15 + 0.85 * reach), front.color, { width: front.width * (0.4 + 0.6 * left), opacity: front.opacity * left, y: 0.16 });
    if (kind !== "fire-burst") continue;
    batch.sprite(x, 0.7, z, shape.radius * 0.7 * (0.5 + 0.5 * reach), 1.7, FLAME[0], left * 0.8, 0, UP);
    for (let i = 0; i < 9; i++) {
      const turn = i * TAU / 9 + shape.radius, sin = Math.sin(turn), cos = Math.cos(turn), far = shape.radius * 0.72 * reach;
      batch.sprite(x + sin * far, 0.3 + 0.7 * left, z + cos * far, 0.26 * left, 1.5 * left, FLAME[1], left, 0, { x: sin * 0.7, y: 1, z: cos * 0.7 });
    }
  }
}

const SWING = { color: "#c9d2da", opacity: 0.36, tipColor: "#fff6e6", tipOpacity: 1, tipWidth: 0.075 };
/** Death progress at which a falling body reaches the ground. */
export const FALL_LANDS = 0.55;
/** The blade is moving fast enough to leave a trail between these points of the attack, counted down from 1. */
const CUT = { from: 0.57, to: 0.34 };
const BLADE_BASE = 0.085, MAX_TURN = 0.14;
const mix = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t });

/**
 * Points spread over an attack's area, each with the way the blow pushes there. In the attack's own space: `side` to its
 * right, `ahead` along its facing. All of them lie inside the shape, so nothing lands on ground that is safe.
 */
export function strikeSpots(shape, count, random = Math.random) {
  const between = (low, high) => low + (high - low) * random();
  const around = (angle, distance, [side, ahead] = [0, 0]) => ({ side: side + Math.sin(angle) * distance, ahead: ahead + Math.cos(angle) * distance,
    outSide: Math.sin(angle), outAhead: Math.cos(angle) });
  return Array.from({ length: count }, (_, i) => {
    const step = (i + random()) / count;
    if (shape.type === "circle") {
      const points = shape.points ?? [[0, 0]];
      return around(random() * Math.PI * 2, shape.radius * between(0.25, 0.88), points[i % points.length]);
    }
    if (shape.type === "cone") return around((step - 0.5) * shape.angle * 0.9, shape.radius * between(0.35, 0.94));
    if (shape.type === "ring") return around(step * Math.PI * 2, between(shape.inner + 0.2, shape.outer - 0.2));
    const turns = shape.turns ?? [0], turn = turns[i % turns.length], c = Math.cos(turn), s = Math.sin(turn);
    const across = between(-0.42, 0.42) * shape.width, along = shape.length * Math.min(0.97, 0.06 + step * 0.92);
    const out = across < 0 ? -0.8 : 0.8;
    return { side: across * c + along * s, ahead: along * c - across * s, outSide: out * c + 0.6 * s, outAhead: 0.6 * c - out * s };
  });
}

/**
 * poseOf(id, alpha) returns an animated pose; actorOf(id) returns its boss and elite flags. weaponOf() returns the
 * hero's weapon as drawn, `{ reach, at(distance), bow }`, or null while the hero is not on screen.
 */
export function createCombatEffects({ bus, poseOf, actorOf, weaponOf, random = Math.random }) {
  const particles = createSoftParticles({ capacity: EFFECT_LIMITS.particles, random });
  const swing = createSweepTrail({ capacity: 32, life: 0.2, minStep: 0.04 });
  const deaths = new Map(), risers = new Map(), patches = new Map(), auras = new Map();
  /** How far the shield is up, the arm driving a blow back or knocked back by one, and how long each enemy lies open. */
  let brace = 0, drive = 0, jolt = 0;
  const opened = new Map();
  /** The way each pinned enemy was driven, the furrows behind the driven ones and who has just lost its footing. */
  const pins = new Map(), skids = new Map(), staggers = new Map();
  const blows = weighBlows(bus);
  /** Focus on its way back to the hero, and whether some is waiting to hear where it comes from. */
  let gathered = [], owed = false;
  let release = null, bursts = [];
  let enabled = true;
  let swinging = false;
  let blade = null;
  let roll = null;
  let ascent = null;

  function bladeNow() {
    const weapon = weaponOf();
    if (!weapon) return null;
    // The bright edge is centred just inside the tip, so its width ends at the tip.
    return { inner: { ...weapon.at(BLADE_BASE) }, outer: { ...weapon.at(weapon.reach - 0.05) } };
  }

  /** A swing turns far between two frames, so the arc is filled in by turning the blade in small steps. */
  function pushBlade(next) {
    if (blade) {
      const [a, b] = [blade, next].map(({ inner, outer }) => ({ x: outer.x - inner.x, y: outer.y - inner.y, z: outer.z - inner.z }));
      const length = Math.hypot(a.x, a.y, a.z), dot = (a.x * b.x + a.y * b.y + a.z * b.z) / (length * Math.hypot(b.x, b.y, b.z));
      const angle = Math.acos(Math.max(-1, Math.min(1, dot))), steps = Math.ceil(angle / MAX_TURN);
      for (let i = 1; i < steps; i += 1) {
        const t = i / steps, from = Math.sin((1 - t) * angle) / Math.sin(angle), to = Math.sin(t * angle) / Math.sin(angle);
        const inner = mix(blade.inner, next.inner, t);
        swing.push(inner, { x: inner.x + a.x * from + b.x * to, y: inner.y + a.y * from + b.y * to, z: inner.z + a.z * from + b.z * to });
      }
    }
    swing.push(next.inner, next.outer);
    blade = next;
  }

  const sizeOf = (id) => actorSize(actorOf(id));
  /** The face of the drawn shield, or where it should be. */
  function shieldAt({ x, z, dx, dz }) {
    const hero = poseOf("hero") ?? { x, z };
    return weaponOf()?.shield ?? { x: hero.x + dx * HELD.ahead, y: HELD.up, z: hero.z + dz * HELD.ahead };
  }
  const on = (type, handle) => bus.on(type, (payload) => { if (enabled) handle(payload); });

  const unsubscribe = [
    bus.on("vault:projectile:spawn", (shot) => {
      if (shot.kind === "ranger" && shot.basic && shot.team === "hero") release = { skill: "draw-shot", life: RELEASE };
    }),
    bus.on("vault:skill:land", (cast) => {
      release = { ...cast, life: RELEASE };
      if (!enabled) return;
      const { x, z, aim, classId, slot } = cast;
      const count = CAST_SPARKS[cast.skill] ?? CAST_SPARKS[slot];
      const at = { x, y: 0.28, z, direction: { x: aim.x, y: 0.85, z: aim.z }, count };
      particles.emit(STYLES[classId].sparks, { ...at, y: 1.2 });
      particles.emit(STYLES[classId].dust, { ...at, count: Math.max(2, count / 2) });
      if (slot === "ultimate") {
        for (let i = 0; i < 16; i++) {
          const dx = Math.sin(i * TAU / 16), dz = Math.cos(i * TAU / 16);
          particles.emit(STYLES[classId].chips ?? STYLES.arcanist.sparks,
            { x: x + dx, y: 0.16, z: z + dz, direction: { x: dx, y: 1.6, z: dz }, count: 3 });
        }
      }
    }),
    bus.on("vault:dodge:start", () => { release = null; }),
    on("vault:area:created", (area) => { if (LINGERING[area.kind]) patches.set(spotOf(area), { ...LINGERING[area.kind], x: area.x, z: area.z, radius: area.shape.radius, next: 0 }); }),
    bus.on("vault:area:ended", (area) => patches.delete(spotOf(area))),
    bus.on("vault:area:burst", (area) => {
      const style = STYLES[FIELD_STYLES[area.kind]];
      if (area.team !== "hero" || !style) return;
      bursts.push({ ...area, life: BURST });
      if (!enabled) return;
      if (area.charged) {
        const at = { x: area.x, y: 1.15, z: area.z };
        for (const style of area.lit ? [ORB.shards, ORB.smoke] : [ORB.fizzle, ORB.sigh]) particles.emit(style, at);
        if (!area.lit) return;
      }
      for (const { ahead, side } of strikeSpots(area.shape, 12, random)) {
        const at = { x: area.x + area.dx * ahead + area.dz * side, y: 0.14, z: area.z + area.dz * ahead - area.dx * side };
        particles.emit(style.dust, { ...at, count: 1 });
        particles.emit(style.chips ?? style.sparks, { ...at, count: 2 });
      }
    }),
    bus.on("vault:pinned", ({ id, x, z, dx, dz, crash }) => {
      pins.set(id, { dx, dz });
      bursts.push({ kind: "pinned", x, z, dx, dz, life: BURST });
      if (!enabled) return;
      const at = { x: x + dx * 0.5, y: 1, z: z + dz * 0.5, direction: { x: -dx, y: 0.6, z: -dz } };
      particles.emit(STYLES.stone.dust, { ...at, count: 10 });
      particles.emit(STYLES.stone.chips, { ...at, count: 14 });
      particles.emit(STYLES.stone.sparks, { ...at, count: 8 });
      if (owed) gathered.push({ x, z, age: 0 });
      owed = false;
      if (!crash) return;
      // A guardian that ran into the wall by itself brings down more of it, and reels.
      staggers.set(id, STAGGER);
      particles.emit(STYLES.stone.dust, { ...at, y: 0.3, scale: 1.7, count: 16 });
      particles.emit(STYLES.stone.chips, { ...at, y: 2.2, scale: 1.5, count: 16 });
    }),
    // An orb has burst by the time it pays, while a Pinning Shot pays just before its enemy meets the wall.
    on("vault:focus:returned", () => {
      const orb = bursts.find((area) => area.refund && area.life === BURST);
      if (orb) gathered.push({ x: orb.x, z: orb.z, age: 0 });
      else owed = true;
    }),
    on("vault:attack:start", ({ attackerId, classId }) => {
      if (attackerId !== "hero" || classId !== "warden") return;
      swing.clear();
      swinging = true;
      blade = null;
    }),
    on("vault:dodge:start", ({ x, z, dx, dz, duration }) => {
      swing.clear();
      swinging = false;
      const heel = { x: x - dx * 0.2, y: 0.12, z: z - dz * 0.2, direction: { x: -dx, y: 0.35, z: -dz } };
      particles.emit(STYLES.dodge.kick, heel);
      particles.emit(STYLES.dodge.grit, heel);
      roll = { dx, dz, left: duration, next: duration - 0.07 };
    }),
    on("vault:dodge:evade", ({ attackerId, blocked }) => {
      if (blocked) return;
      const hero = poseOf("hero"), attacker = poseOf(attackerId);
      if (!hero || !attacker) return;
      const away = { x: hero.x - attacker.x, y: 0.05, z: hero.z - attacker.z }, far = Math.hypot(away.x, away.z) || 1;
      const at = { x: hero.x - away.x / far * 0.4, y: 1, z: hero.z - away.z / far * 0.4, direction: away };
      particles.emit(STYLES.dodge.graze, at);
      particles.emit(STYLES.dodge.glint, at);
    }),
    bus.on("vault:shield:block", (blow) => {
      jolt = JOLT;
      if (!enabled) return;
      const { x, y, z } = shieldAt(blow), { dx, dz } = blow;
      particles.emit(GUARDS.block.flash, { x, y, z });
      particles.emit(GUARDS.block.sparks, { x, y, z, direction: { x: dx, y: 0.5, z: dz } });
      particles.emit(GUARDS.block.splinters, { x, y, z, direction: { x: dx, y: 0.4, z: dz } });
      particles.emit(GUARDS.block.dust, { x: x - dx * 0.8, y: 0.12, z: z - dz * 0.8, direction: { x: -dx, y: 0.2, z: -dz } });
    }),
    bus.on("vault:shield:timed", (blow) => {
      drive = DRIVE;
      if (!enabled) return;
      const { x, y, z } = shieldAt(blow), at = { x, y, z, direction: { x: blow.dx, y: 0.25, z: blow.dz } };
      for (const style of Object.values(GUARDS.timed)) particles.emit(style, at);
    }),
    on("vault:shield:break", (blow) => {
      const { x, y, z } = shieldAt(blow), at = { x, y, z, direction: { x: -blow.dx * 0.4, y: 0.6, z: -blow.dz * 0.4 } };
      for (const style of Object.values(GUARDS.break)) particles.emit(style, at);
    }),
    on("vault:stagger", ({ targetId }) => {
      const foe = targetId !== "hero" && poseOf(targetId);
      if (!foe) return;
      const size = sizeOf(targetId), at = { x: foe.x, y: 1.25 * size, z: foe.z };
      staggers.set(targetId, STAGGER);
      particles.emit(STUN.sparks, { ...at, count: actorOf(targetId)?.boss ? 20 : 9 });
      particles.emit(STUN.dust, { ...at, y: 0.12, scale: size, count: actorOf(targetId)?.boss ? 10 : 4 });
    }),
    bus.on("vault:enemy:open", ({ id, seconds }) => opened.set(id, seconds)),
    on("vault:attack:strike", ({ attackerId, boss, area: { x, z, dx, dz, shape } }) => {
      const style = (boss && STYLES.strike[attackerId]) || STYLES.strike[boss ? "gatekeeper" : "ordinary"];
      const many = !boss ? 3 : shape.points || shape.turns ? MAX_STRIKE_SPOTS : 18;
      for (const [i, { side, ahead, outSide, outAhead }] of strikeSpots(shape, many, random).entries()) {
        const at = { x: x + side * dz + ahead * dx, y: 0.12, z: z + ahead * dz - side * dx,
          direction: { x: outSide * dz + outAhead * dx, y: 0.45, z: outAhead * dz - outSide * dx } };
        particles.emit(style.dust, at);
        if (style.bits && i % 2) particles.emit(style.bits, { ...at, count: 2 });
      }
    }),
    on("vault:projectile:spawn", ({ team, kind, attack, x, z, dx, dz }) => {
      const direction = { x: dx, y: 0, z: dz }, weapon = team === "enemy" || attack === "returned" ? null : weaponOf();
      if (kind === "ranger") {
        particles.emit(STYLES.release.ranger, { ...(attack === "fan-of-arrows" && { count: 1 }), ...(weapon?.bow ?? { x: x + dx * 0.45, y: 1.3, z: z + dz * 0.45 }), direction });
      } else {
        const origin = weapon ? { ...weapon.at(weapon.reach) } : { x, y: 1.6, z };
        particles.emit(STYLES.release.bloom, origin);
        particles.emit(STYLES.release.smoke, { ...origin, direction });
        particles.emit(STYLES.release.arcanist, { ...origin, direction });
      }
    }),
    on("vault:projectile:move", (projectile) => {
      const { kind, x, z, dx, dz } = projectile, y = projectileHeight(projectile);
      const back = kind === "ranger" ? 0.5 : 0.2;
      const at = { x: x - dx * back, y, z: z - dz * back, direction: { x: -dx, y: 0, z: -dz } };
      particles.emit(STYLES.flight[kind === "ranger" ? "ranger" : "arcanist"], at);
      if (kind !== "ranger" && random() < 0.4) particles.emit(STYLES.flight.smoke, at);
    }),
    on("vault:impact", ({ targetId, attackerId, x, z, killing, direction, projectileKind, attack, overTime, blocked, counter }) => {
      // Knockback has already moved the actor; the pose is where the player sees it being hit.
      const seen = poseOf(targetId) ?? { x, z };
      if (targetId === "hero") {
        // What the shield met has already been seen to land on it.
        if (blocked === "block" && !killing) return;
        const attacker = poseOf(attackerId);
        const away = attacker ? { x: seen.x - attacker.x, y: 0, z: seen.z - attacker.z } : null;
        const reach = away ? 0.4 / (Math.hypot(away.x, away.z) || 1) : 0;
        const at = { x: seen.x - (away?.x ?? 0) * reach, y: 1.35, z: seen.z - (away?.z ?? 0) * reach, direction: away };
        for (const style of Object.values(STYLES.hero)) particles.emit(style, at);
        return;
      }
      const style = STYLES[projectileKind ?? FIELD_STYLES[attack]] ?? STYLES.warden;
      if (overTime && !killing) {
        particles.emit(style.sparks, { x: seen.x, y: 1.1, z: seen.z, count: 5 });
        return;
      }
      const size = sizeOf(targetId), boss = Boolean(actorOf(targetId)?.boss), grown = boss ? 1.45 : 1;
      const walled = attack === "pinning-shot" && pins.has(targetId);
      // The wall has its own burst, so the blow that comes with it leaves the pinned enemy in sight.
      const weight = blows.of({ attack, killing, counter }), small = weight === "light" || weight === "medium", bright = weight === "light" ? 0.6 : small ? 0.8 : walled ? 0.4 : 1.15;
      if (attack === "pinning-shot" && direction) skids.set(targetId, { from: { x: seen.x, z: seen.z }, age: 0, next: 0 });
      const dx = direction?.x ?? 0, dz = direction?.z ?? 0;
      const at = { x: seen.x - dx * 0.36 * size, y: projectileKind ? 1.05 : 1.2 * Math.min(1.3, size), z: seen.z - dz * 0.36 * size, scale: grown };
      const away = { x: dx, y: 0.12, z: dz };
      particles.emit(style.flash, { ...at, scale: grown * bright });
      if (style.cut) particles.emit(style.cut, { ...at, scale: grown * (killing ? 1.3 : bright), direction: { x: -dz + dx * 0.3, y: -0.7, z: dx + dz * 0.3 } });
      // Small blows give way as the air fills up, so a crowd never disappears behind its own sparks.
      const matter = WEIGHTS[weight].matter * (boss ? 1.4 : 1) * (small ? 1 - 0.5 * particles.size / EFFECT_LIMITS.particles : walled ? 0.4 : 1);
      for (const thrown of [style.dust, style.chips, style.sparks]) {
        if (thrown) particles.emit(thrown, { ...at, direction: away, count: Math.max(1, Math.round(thrown.count * matter)) });
      }
      if (weight === "heavy" && direction && !walled) {
        particles.emit(HEAVY.lance, { ...at, direction: away });
        particles.emit(HEAVY.wake, { x: seen.x + dx * 0.5 * size, y: 0.3, z: seen.z + dz * 0.5 * size, direction: { x: dx, y: 0.15, z: dz }, scale: grown });
      }
      if (killing) particles.emit(STYLES.finish, { ...at, direction: away });
      if (!counter) return;
      for (const style of Object.values(GUARDS.counter)) particles.emit(style, { ...at, direction: away });
    }),
    on("vault:enemy:block", ({ id, ward, x, z, dx, dz }) => {
      const size = sizeOf(id), at = { x, y: 1.15 * size, z, direction: { x: dx, y: 0.35, z: dz } };
      for (const style of ward ? [ANSWERS.shards, ANSWERS.flare] : [ANSWERS.clash, ANSWERS.glint, STYLES.stone.dust]) particles.emit(style, at);
    }),
    on("vault:enemy:heal", ({ id }) => {
      const hero = poseOf("hero"), foe = poseOf(id);
      if (hero && foe) particles.emit(ANSWERS.drain, { x: hero.x, y: 1.1, z: hero.z, direction: { x: foe.x - hero.x, y: 0.1, z: foe.z - hero.z } });
    }),
    on("rpg:level:up", ({ ownerId }) => { if (ownerId === "hero") ascend(ASCEND); }),
    on("vault:oath", () => ascend(SWEAR)),
    on("vault:guardian:phase", ({ id }) => {
      const pose = poseOf(id), style = FURIES[actorOf(id)?.kind];
      if (!pose || !style) return;
      const at = { x: pose.x, y: 1.3 * sizeOf(id), z: pose.z, direction: UP };
      particles.emit(style.flash, at);
      particles.emit(style.burst, at);
    }),
    on("vault:enemy:join", ({ id, x, z }) => {
      risers.set(id, { x, z, next: 0 });
      particles.emit(EVENT.burst, { x, y: 0.1, z, direction: { x: 0, y: 1, z: 0 } });
      particles.emit(EVENT.clods, { x, y: 0.1, z, direction: { x: 0, y: 1, z: 0 } });
    }),
    on("vault:event:start", ({ kind, x, z }) => {
      particles.emit(EVENT.ring, { x, y: 0.12, z });
      particles.emit(kind === "champion" ? EVENT.wake : EVENT.seal, { x, y: 0.9, z });
    }),
    on("vault:event:end", ({ kind, x, z, lost }) => { if (kind !== "shrine" && !lost) particles.emit(kind === "champion" ? EVENT.wake : EVENT.seal, { x, y: 0.6, z }); }),
    on("vault:hazard:strike", ({ kind, points }) => {
      const hero = poseOf("hero");
      for (const { x, z } of points) {
        if (!hero || Math.hypot(x - hero.x, z - hero.z) > TRAP_SEEN) continue;
        for (const style of Object.values(STYLES.trap[kind])) particles.emit(style, { x, y: 0.12, z, direction: { x: 0, y: 1, z: 0 } });
      }
    }),
    bus.on("vault:enemy:death", ({ id }) => { opened.delete(id); pins.delete(id); }),
    on("vault:enemy:death", ({ id }) => deaths.set(id, { landed: false, next: 0.2 })),
  ];

  function ascend(look) {
    const hero = poseOf("hero");
    if (!hero) return;
    ascent = { look, age: 0 };
    particles.emit(look.flash, { x: hero.x, y: 1.1, z: hero.z });
    particles.emit(look.ring, { x: hero.x, y: 0.12, z: hero.z });
    particles.emit(look.motes, { x: hero.x, y: 0.4, z: hero.z });
  }

  /** Earth keeps falling off whoever is still climbing out of it. */
  function updateRiser(id, state, dt) {
    const { rise = 0, hp, returned } = actorOf(id) ?? {};
    if (!(rise > 0 && hp > 0)) { risers.delete(id); return; }
    state.next -= dt;
    if (state.next > 0 || rise > RISE) return;
    state.next = 0.09;
    const at = { x: state.x, y: 0.1, z: state.z, direction: { x: 0, y: 1, z: 0 } };
    particles.emit(EVENT.crumbs, at);
    particles.emit(EVENT.haze, at);
    if (returned) particles.emit(AFFIXES.gravebound.mote, { ...at, y: 0.4, count: 3 });
  }

  /** Sparks and smoke off what burns, and wisps off a shade. */
  function updatePatch(patch, dt) {
    patch.next -= dt;
    if (patch.next > 0) return;
    patch.next = 0.05;
    const turn = random() * TAU, far = patch.radius * patch.spread * Math.sqrt(random());
    for (const style of patch.styles) particles.emit(style, { x: patch.x + Math.sin(turn) * far, y: 0.2 + random() * patch.high, z: patch.z + Math.cos(turn) * far, direction: UP });
  }

  /** An elite carries its affix with it, so it is known from afar. */
  function updateAura(enemy, hero, dt) {
    const pose = poseOf(enemy.id);
    if (!pose || Math.hypot(pose.x - hero.x, pose.z - hero.z) > TRAP_SEEN) return;
    const aura = auras.get(enemy.id) ?? { x: pose.x, z: pose.z, next: 0 };
    auras.set(enemy.id, aura);
    aura.next -= dt;
    if (aura.next > 0) return;
    aura.next = 0.06;
    const dx = pose.x - aura.x, dz = pose.z - aura.z, size = actorSize(enemy);
    Object.assign(aura, { x: pose.x, z: pose.z });
    if (enemy.affix === "swift" && Math.hypot(dx, dz) < HASTY * 0.06) return;
    const fury = enemy.boss && FURIES[enemy.kind];
    for (const style of fury ? [fury.rise, fury.smoke] : Object.values(AFFIXES[enemy.affix])) {
      particles.emit(style, { x: pose.x, y: (0.3 + random() * 1.4) * size, z: pose.z, direction: enemy.affix === "swift" ? { x: -dx, y: 0, z: -dz } : UP });
    }
  }

  function updateDeath(id, state) {
    const pose = poseOf(id);
    if (!pose || pose.death >= 1) { deaths.delete(id); return; }
    // Bodies fall onto their backs, with the feet sliding forward a little under them.
    const size = sizeOf(id), fall = Math.min(1, pose.death / FALL_LANDS) ** 2;
    const forward = { x: Math.sin(pose.yaw), z: Math.cos(pose.yaw) };
    const along = (height) => {
      const back = fall * (0.1 + height * 0.7) * size;
      return { x: pose.x - forward.x * back, y: (height * (1 - fall) + 0.15 * fall) * size, z: pose.z - forward.z * back };
    };
    if (!state.landed && pose.death >= FALL_LANDS) {
      state.landed = true;
      const chest = along(1.2);
      for (const side of [-1, 1]) {
        particles.emit(STYLES.fall, { x: chest.x + forward.z * side * 0.45 * size, y: 0.12, z: chest.z - forward.x * side * 0.45 * size,
          direction: { x: forward.z * side, y: 0.2, z: -forward.x * side }, scale: size, count: size > 1.2 ? 7 : 4 });
      }
    }
    if (pose.death >= state.next) {
      state.next += 0.1;
      particles.emit(STYLES.embers, { ...along(0.4 + random() * 1.1), scale: size, count: size > 1.2 ? 3 : 1 });
      particles.emit(STYLES.flake, { ...along(0.3 + random() * 1.1), scale: size, count: size > 1.2 ? 4 : 2 });
    }
  }

  /** Whoever a heavy shot drives back is dragged through the dust. */
  function updateSkid(id, skid, dt) {
    skid.age += dt;
    const pose = poseOf(id);
    if (!pose || skid.age >= SKID) { skids.delete(id); return; }
    if (skid.age > SKID_DUST || skid.age < skid.next) return;
    skid.next += 0.04;
    const x = pose.x - skid.from.x, z = pose.z - skid.from.z;
    if (Math.hypot(x, z) > 0.3) particles.emit(STYLES.dodge.scuff, { x: pose.x, y: 0.1, z: pose.z, direction: { x: -x, y: 0.4, z: -z }, count: 3 });
  }

  /** Dust under the feet along the roll, and a heavier puff where it ends. */
  function updateRoll(dt) {
    const hero = poseOf("hero");
    roll.left -= dt;
    const at = hero && { x: hero.x, y: 0.1, z: hero.z, direction: { x: roll.dx, y: 0.3, z: roll.dz } };
    if (at && roll.left <= roll.next && roll.left > 0) {
      roll.next -= 0.07;
      particles.emit(STYLES.dodge.scuff, { ...at, direction: null });
    }
    if (roll.left > 0) return;
    if (at) {
      particles.emit(STYLES.dodge.scuff, { ...at, count: 4 });
      particles.emit(STYLES.dodge.grit, { ...at, count: 3 });
    }
    roll = null;
  }

  return {
    actionOf(world, id, pose, alpha) {
      const stagger = world.statuses.get(id, "stagger");
      if (stagger) return { skill: "stagger", progress: 1 - stagger.remaining / stagger.duration };
      if (id !== "hero") {
        const left = world.enemyAttacks.get(id)?.opened;
        return left > 0 && opened.has(id) ? { skill: "stagger", progress: Math.max(0, 1 - left / opened.get(id)) } : null;
      }
      const cast = world.skills.casting;
      const lag = (1 - alpha) * STEP;
      const { draw, pending, elapsed } = world.playerAttack;
      if (draw && pending) return { skill: "draw-shot", progress: Math.max(0, (elapsed - lag) / draw) ** 0.55 * 0.5 };
      if (cast) return { skill: cast.skill, progress: Math.max(0, 1 - (cast.remaining + lag) / cast.duration) / 2 };
      if (drive > 0) return { skill: "shield-drive", progress: 1 - 0.68 * (drive + lag) / DRIVE };
      const guard = world.statuses.get("hero", "guard");
      if (guard && !pose.attack && (!release || release.skill === "last-bastion")) {
        return { skill: "last-bastion", loop: true, progress: ((guard.duration - guard.remaining) * 24 + 12) % 40 / 40 };
      }
      if (release) return { skill: release.skill, progress: Math.max(0.5, 1 - (release.life + lag) / (2 * RELEASE)) };
      if (world.playerAttack.chain === 3 && pose.attack > 0) return { skill: "cleave", progress: 1 - pose.attack };
      if (brace > 0) return { skill: "shield-up", loop: true, progress: STANCE - 0.18 * jolt / JOLT, weight: brace };
      return null;
    },
    update(dt, world = null) {
      if (release && (release.life -= dt) <= 0) release = null;
      if (bursts.length) bursts = bursts.filter((area) => (area.life -= dt) > 0);
      owed = false;
      if (gathered.length) gathered = gathered.filter((gift) => (gift.age += dt) < RETURN);
      drive = Math.max(0, drive - dt);
      jolt = Math.max(0, jolt - dt);
      brace = world?.shield?.raised ? Math.min(1, brace + dt / BRACE.up) : Math.max(0, brace - dt / BRACE.down);
      for (const id of pins.keys()) if (world && !world.statuses.get(id, "root")) pins.delete(id);
      if (!enabled) return;
      particles.update(dt);
      for (const [id, skid] of skids) updateSkid(id, skid, dt);
      for (const [id, left] of staggers) left > dt ? staggers.set(id, left - dt) : staggers.delete(id);
      // Once the weapon starts back the sweep fades fast, so it never hangs in the air away from the blade.
      swing.update(swinging ? dt : dt * 3);
      if (swinging) {
        const pose = poseOf("hero");
        if (!pose || pose.attack < CUT.to) swinging = false;
      }
      if (roll) updateRoll(dt);
      if (ascent && (ascent.age += dt) >= ascent.look.life) ascent = null;
      for (const [id, state] of risers) updateRiser(id, state, dt);
      for (const patch of patches.values()) updatePatch(patch, dt);
      for (const enemy of world?.enemies ?? []) if ((enemy.affix || (enemy.boss && enemy.phase === 2)) && enemy.hp > 0 && !enemy.asleep && !(enemy.rise > 0)) updateAura(enemy, world.hero, dt);
      for (const [id, state] of deaths) updateDeath(id, state);
    },
    render(batch, viewProjection, { world, alpha = 1, projectiles = [] } = {}) {
      if (!enabled && !world) return;
      batch.begin(viewProjection);
      if (world?.hero.hp > 0) {
        const hero = poseOf("hero", alpha) ?? world.hero;
        const cast = world.skills.casting, own = bursts.filter(({ kind }) => !FRONTS[kind] && kind !== "pinned");
        const age = cast ? 1 - cast.remaining / cast.duration : 0;
        if (world.data.classId === "warden") {
          drawWarden(batch, world, hero, cast, age, own);
          drawShield(batch, world, hero, brace, poseOf, alpha);
        }
        if (world.data.classId === "arcanist") drawArcanist(batch, world, hero, cast, age, release, own, alpha);
        if (world.data.classId === "ranger") drawRanger(batch, world, hero, weaponOf()?.bow, projectiles, cast, age, own, release);
        for (const area of bursts) if (area.kind === "pinned") drawPinned(batch, { ...area, part: 1 - area.life / BURST });
        for (const [id, { from, age: since }] of skids) {
          const to = poseOf(id, alpha);
          if (to) drawSkid(batch, { from, to, size: sizeOf(id), part: since / SKID });
        }
        for (const [id, left] of staggers) {
          const at = poseOf(id, alpha);
          if (at) drawStagger(batch, { x: at.x, z: at.z, size: sizeOf(id), part: 1 - left / STAGGER });
        }
        for (const gift of gathered) drawFocusReturn(batch, gift, hero, gift.age / RETURN);
        drawStatuses(batch, world, { poseOf, alpha, pins, seen: TRAP_SEEN });
        drawEffectsOfItems(batch, world.areas, bursts);
        drawWards(batch, world, poseOf, alpha);
      }
      if (!enabled) { batch.flush(); return; }
      const pose = swinging ? poseOf("hero", alpha) : null;
      // Sampled here because the figure has just been posed for this frame, so the trail ends on the drawn blade.
      const next = pose && pose.attack >= CUT.to && pose.attack <= CUT.from ? bladeNow() : null;
      if (next) pushBlade(next);
      swing.write(batch, SWING);
      const risen = ascent && poseOf("hero", alpha);
      if (risen) {
        const { warm, pale, up, life } = ascent.look, part = ascent.age / life, light = Math.min(1, part * 14) * (1 - part) ** 2;
        // It often comes in the middle of a fight, so it stays thin enough to see an attack through it.
        batch.sprite(risen.x, 2.6, risen.z, 0.75 - part * 0.35, 4.2, warm, 0.3 * light, 0, up);
        batch.sprite(risen.x, 2.8, risen.z, 0.12 - part * 0.08, 4.6, pale, 0.6 * light, 0, up);
      }
      for (const projectile of projectiles) {
        const { kind, x, z, dx, dz } = projectile, y = projectileHeight(projectile);
        if (kind === "ranger") batch.sprite(x - dx * 0.55, y, z - dz * 0.55, 0.032, 0.7, [0.86, 0.83, 0.75], 0.32, 0, { x: dx, y: 0, z: dz });
        else {
          batch.sprite(x, y, z, 0.32, 0.32, [0.6, 0.52, 0.82], 0.3);
          batch.sprite(x - dx * 0.4, y, z - dz * 0.4, 0.08, 0.5, [0.74, 0.68, 0.92], 0.42, 0, { x: dx, y: 0, z: dz });
        }
      }
      particles.write(batch);
      batch.flush();
    },
    reset() {
      release = null;
      bursts = [];
      particles.clear();
      swing.clear();
      deaths.clear();
      risers.clear();
      patches.clear();
      auras.clear();
      pins.clear();
      gathered = [];
      owed = false;
      skids.clear();
      staggers.clear();
      swinging = false;
      roll = ascent = null;
      brace = drive = jolt = 0;
      opened.clear();
    },
    setEnabled(value) {
      enabled = Boolean(value);
      if (!enabled) this.reset();
    },
    dispose() {
      for (const stop of unsubscribe) stop();
      blows.dispose();
      this.reset();
    },
    get size() { return particles.size; },
    get trailSize() { return swing.size; },
  };
}

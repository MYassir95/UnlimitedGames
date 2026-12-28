import { createSoftParticles, createSweepTrail, defineSoftStyle } from "../../template/src/vfx/index.js";
import { projectileHeight } from "./visuals.mjs";

export const EFFECT_LIMITS = Object.freeze({ particles: 256, quads: 640 });

const styled = (styles) => Object.fromEntries(Object.entries(styles).map(([key, style]) => [key, defineSoftStyle(style)]));
// Matter is lit by the scene where it is drawn, so its colours are those of the thing itself.
const dust = { form: "smoke", solid: 1, speed: [0.8, 2], spread: 0.7, life: [0.4, 0.7], size: [0.24, 0.62], drag: 3, lift: 0.25, jitter: 0.06, color: "#b5a990", opacity: 0.75 };
const chips = { form: "chip", solid: 1, speed: [2.5, 6], spread: 0.8, life: [0.35, 0.6], size: [0.058, 0.044], gravity: 14, lift: 2.2, lead: 0.03, color: "#8d8374" };
const sparks = { speed: [5, 12], spread: 0.6, life: [0.16, 0.36], size: [0.026, 0.01], stretch: 0.03, gravity: 13, drag: 2.5, lift: 1.6, lead: 0.05,
  color: "#ffe0a6", cool: "#a8421c", opacity: 0.95 };
const motes = { speed: [2.5, 7], spread: 0.8, life: [0.25, 0.55], size: [0.036, 0.01], drag: 4.5, lift: 0.8, lead: 0.05, color: "#d9ccf4", cool: "#584a86", opacity: 0.9 };

// Wind-up warnings own burning ground. Effects are dust, stone, wood, ash and small sparks that die quickly.
const STYLES = {
  warden: styled({
    dust: { ...dust, count: 3 },
    chips: { ...chips, count: 4 },
    flash: { size: [0.2, 0.34], life: [0.07, 0.07], color: "#ffe3b8", opacity: 0.4 },
    cut: { size: [0.034, 0.01], aspect: 11, life: [0.1, 0.1], color: "#fff0d6", opacity: 0.7, spread: 0 },
    sparks: { ...sparks, count: 10 },
  }),
  ranger: styled({
    chips: { ...chips, form: "splinter", count: 4, aspect: 5, size: [0.022, 0.018], speed: [3, 7.5], spread: 0.5, gravity: 11, color: "#a08259" },
    dust: { ...dust, count: 2, size: [0.14, 0.38], color: "#bdb097", opacity: 0.45 },
    flash: { size: [0.12, 0.2], life: [0.06, 0.06], color: "#f4e6c4", opacity: 0.4 },
    sparks: { ...sparks, count: 4, speed: [7, 14], spread: 0.3 },
  }),
  arcanist: styled({
    dust: { ...dust, count: 4, speed: [0.9, 2.4], size: [0.2, 0.56], life: [0.4, 0.75], color: "#8f83ab", opacity: 0.52 },
    flash: { size: [0.26, 0.5], life: [0.11, 0.11], color: "#b7a6dc", opacity: 0.4 },
    sparks: { ...motes, count: 11 },
  }),
  hero: styled({
    chips: { ...chips, count: 3, size: [0.035, 0.026], speed: [2, 4.5], color: "#5d534b" },
    dust: { ...dust, count: 2 },
    flash: { size: [0.22, 0.36], life: [0.08, 0.08], color: "#ffd9b4", opacity: 0.45 },
    sparks: { ...sparks, count: 7, speed: [3, 7], spread: 0.9, gravity: 9, color: "#ffd2a2" },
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
  // The shield. A held blow sprays off its edge, a timed one drives everything back at the attacker, and a broken guard
  // throws dull wood and dirt past the hero, without a flash.
  block: styled({
    dust: { ...dust, count: 3, speed: [0.8, 1.8], size: [0.16, 0.46], life: [0.35, 0.6], opacity: 0.55 },
    flash: { size: [0.24, 0.36], life: [0.08, 0.08], color: "#ffd09a", opacity: 0.5 },
    splinters: { ...chips, form: "splinter", aspect: 4.5, size: [0.03, 0.026], speed: [2.5, 5.5], spread: 0.6, lift: 1.8, color: "#a5804f" },
    sparks: { ...sparks, speed: [3.5, 8.5], spread: 0.45, life: [0.22, 0.42], size: [0.026, 0.01], lead: 0.06 },
  }),
  timed: styled({
    ring: { ...dust, count: 1, speed: [3.2, 4.6], spread: 0.15, drag: 3.6, lift: 0.15, size: [0.26, 0.85], life: [0.45, 0.75], opacity: 0.8 },
    flash: { size: [0.3, 0.44], life: [0.08, 0.08], color: "#fff0d8", opacity: 0.6 },
    glance: { size: [0.05, 0.012], aspect: 19, life: [0.15, 0.15], spread: 0, color: "#fff6e4", opacity: 0.95 },
    chips: { ...chips, count: 5, speed: [4, 8], spread: 0.5, size: [0.05, 0.04], color: "#8b9095" },
    sparks: { ...sparks, count: 26, speed: [8, 17], spread: 0.42, life: [0.25, 0.5], size: [0.03, 0.01], lead: 0.07, color: "#fff3d6", cool: "#c06a2c" },
  }),
  break: styled({
    dust: { ...dust, count: 9, speed: [1.2, 3.4], spread: 1.1, size: [0.36, 1.15], life: [0.7, 1.15], jitter: 0.2, color: "#857c72", opacity: 0.62 },
    boards: { ...chips, count: 9, speed: [2.5, 5.5], spread: 1, size: [0.2, 0.17], life: [0.7, 1.1], lift: 3.2, color: "#8c7a63" },
    splinters: { ...chips, form: "splinter", count: 22, aspect: 5, speed: [3, 7.5], spread: 1.2, size: [0.056, 0.05], life: [0.6, 1], lift: 2.8, color: "#b09c7e" },
    sparks: { ...sparks, count: 5, speed: [3, 6], spread: 0.9, color: "#e08a4a", cool: "#5a2212" },
  }),
  // The one heavy hit on an open enemy, on top of the Warden's own impact.
  counter: styled({
    ring: { ...dust, count: 1, speed: [2.2, 3.6], spread: 0.2, lift: 0.2, size: [0.3, 1], life: [0.5, 0.85], opacity: 0.85 },
    lance: { size: [0.055, 0.012], aspect: 17, life: [0.17, 0.17], spread: 0, color: "#fff1d8", opacity: 0.95 },
    chips: { ...chips, count: 16, speed: [4, 10], spread: 0.6, size: [0.12, 0.1], life: [0.45, 0.8], lift: 2.8 },
    sparks: { ...sparks, count: 34, speed: [9, 20], spread: 0.45, life: [0.3, 0.6], size: [0.034, 0.012], lead: 0.07 },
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
  ...styled({
    finish: { ...dust, count: 3, speed: [0.6, 1.6], size: [0.2, 0.7], life: [0.45, 0.8], color: "#6a625a", opacity: 0.42 },
    fall: { ...dust, count: 7, speed: [0.7, 1.7], spread: 1.45, size: [0.2, 0.62], life: [0.45, 0.8], jitter: 0.12 },
    embers: { speed: [0.1, 0.4], spread: 1.2, life: [0.5, 0.9], size: [0.03, 0.01], lift: 1.2, drag: 0.6, jitter: 0.22, color: "#ffbf7d", cool: "#7a2a12", opacity: 0.9 },
    ash: { form: "chip", solid: 1, speed: [0.1, 0.45], spread: 1.4, life: [0.7, 1.2], size: [0.034, 0.02], lift: 0.8, drag: 0.7, jitter: 0.25, color: "#4a4541", opacity: 0.85 },
  }),
};
const MAX_STRIKE_SPOTS = 22;

/** The middle of the raised shield's face, seen from the hero: metres to his left, up and ahead. */
export const SHIELD_FACE = Object.freeze({ side: 0.14, up: 1.31, ahead: 0.62 });
/** Half the shield's outline from its top centre to its foot, as metres to the side and up from the face. */
const SHIELD_EDGE = [[0, 0.4], [0.3, 0.36], [0.31, 0.16], [0.3, 0], [0.26, -0.18], [0.17, -0.38], [0.02, -0.54]];
/** The iron rim catching the light when a blow lands on it. When the guard breaks it glows a dull red, and its halves part and drop. */
const RIM = { block: { color: [1, 0.76, 0.44], opacity: 0.9, width: 0.03, life: 0.13 }, timed: { color: [1, 0.95, 0.84], opacity: 1, width: 0.046, life: 0.13 },
  break: { color: [0.82, 0.13, 0.06], opacity: 0.95, width: 0.05, life: 0.5, apart: 0.5, drop: 0.55 } };
/** Share of the shield's particles that are left while high effects are off. */
const PLAIN = 0.45;

const SWING = { color: "#aeb6bd", opacity: 0.26, tipColor: "#eef0ee", tipOpacity: 0.62, tipWidth: 0.05 };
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
  const deaths = new Map();
  let enabled = true;
  let swinging = false;
  let blade = null;
  let roll = null;
  let rim = null;
  let countered = null;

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

  const sizeOf = (id) => {
    const actor = actorOf(id);
    return actor?.boss ? 1.65 : actor?.elite ? 1.15 : 1;
  };
  /** Emits fewer particles while high effects are off. */
  const throwOut = (style, { count = style.count, ...at }) => particles.emit(style, { ...at, count: enabled ? count : Math.ceil(count * PLAIN) });
  /** Where the hero holds the shield: `place` takes metres to the left of its face, up and ahead. */
  function shieldOf({ x, z, dx, dz }) {
    const hero = poseOf("hero") ?? { x, z };
    const place = (side = 0, up = 0, ahead = 0) => {
      const left = SHIELD_FACE.side + side, front = SHIELD_FACE.ahead + ahead;
      return { x: hero.x + dx * front + dz * left, y: SHIELD_FACE.up + up, z: hero.z + dz * front - dx * left };
    };
    return { place, dx, dz };
  }
  /** Dust running out along the ground, over `width` radians around the angle `towards`. */
  function ring(style, at, towards, width, count) {
    for (let i = 0; i < count; i += 1) {
      const angle = towards + width * ((i + 0.5) / count - 0.5), x = Math.sin(angle), z = Math.cos(angle);
      particles.emit(style, { ...at, x: at.x + x * 0.25, z: at.z + z * 0.25, direction: { x, y: 0.05, z } });
    }
  }
  /** Light along the shield's rim. Bands show through bodies, so an enemy pressed against the shield cannot hide it. */
  function writeRim(batch, pose) {
    const { place } = shieldOf({ x: pose.x, z: pose.z, dx: Math.sin(pose.yaw), dz: Math.cos(pose.yaw) });
    const gone = 1 - rim.left / rim.life, strength = rim.opacity * (rim.apart ? 1 - gone ** 3 : (1 - gone) ** 1.5);
    const apart = (rim.apart ?? 0) * (1 - (1 - gone) ** 2), drop = (rim.drop ?? 0) * gone * gone;
    for (const flip of [-1, 1]) SHIELD_EDGE.slice(1).forEach(([side, up], i) => {
      const [fromSide, fromUp] = SHIELD_EDGE[i], length = Math.hypot(side - fromSide, up - fromUp);
      const across = (up - fromUp) / length * rim.width * flip, over = (side - fromSide) / length * rim.width;
      // One border lies deeper than the other, so the rim keeps its width when it is seen edge-on.
      const at = (sideways, height, deep) => place(sideways + flip * (apart + 0.04 * Number(apart > 0)), height - drop, deep * rim.width);
      batch.band(at(fromSide * flip - across, fromUp + over, 1), at(fromSide * flip + across, fromUp - over, -1), strength,
        at(side * flip - across, up + over, 1), at(side * flip + across, up - over, -1), strength, rim.color);
    });
  }
  const on = (type, handle) => bus.on(type, (payload) => { if (enabled) handle(payload); });

  const unsubscribe = [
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
    on("vault:dodge:evade", ({ attackerId }) => {
      const hero = poseOf("hero"), attacker = poseOf(attackerId);
      if (!hero || !attacker) return;
      const away = { x: hero.x - attacker.x, y: 0.05, z: hero.z - attacker.z }, far = Math.hypot(away.x, away.z) || 1;
      const at = { x: hero.x - away.x / far * 0.4, y: 1, z: hero.z - away.z / far * 0.4, direction: away };
      particles.emit(STYLES.dodge.graze, at);
      particles.emit(STYLES.dodge.glint, at);
    }),
    // The shield answers even with high effects off: there is nothing else to tell a held blow from one that missed.
    bus.on("vault:guard:block", (blow) => {
      const { place, dx, dz } = shieldOf(blow);
      rim = { ...RIM.block, left: RIM.block.life };
      throwOut(STYLES.block.flash, { ...place(), count: 1 });
      // Off the edge on every side, so that it shows past a body on either side of the shield.
      for (const [side, up] of [[-1, 0.5], [1, 0.5], [-0.75, -0.6], [0.75, -0.6], [0, 1]]) {
        const at = { ...place(side * 0.3, up * 0.36), direction: { x: dz * side + dx * 0.3, y: up * 0.7 + 0.25, z: -dx * side + dz * 0.3 } };
        throwOut(STYLES.block.sparks, { ...at, count: 5 });
        throwOut(STYLES.block.splinters, { ...at, count: 2 });
      }
      if (enabled) particles.emit(STYLES.block.dust, { ...place(0, 0.12 - SHIELD_FACE.up, -0.7), direction: { x: -dx, y: 0.2, z: -dz } });
    }),
    bus.on("vault:guard:timed", (blow) => {
      const { place, dx, dz } = shieldOf(blow), face = place(), away = { x: dx, y: 0.22, z: dz };
      rim = { ...RIM.timed, left: RIM.timed.life };
      throwOut(STYLES.timed.flash, { ...face, count: 1 });
      throwOut(STYLES.timed.sparks, { ...face, direction: away });
      throwOut(STYLES.timed.chips, { ...face, direction: away });
      throwOut(STYLES.timed.glance, { ...face, direction: { x: dz, y: 0.35, z: -dx }, count: 1 });
      if (enabled) ring(STYLES.timed.ring, place(0, 0.14 - SHIELD_FACE.up, -0.2), Math.atan2(dx, dz), 2.6, 10);
    }),
    bus.on("vault:guard:break", (blow) => {
      const { place, dx, dz } = shieldOf(blow), face = place(), back = { x: -dx, y: 0.5, z: -dz };
      rim = { ...RIM.break, left: RIM.break.life };
      for (const style of [STYLES.break.dust, STYLES.break.boards, STYLES.break.splinters, STYLES.break.sparks]) throwOut(style, { ...face, direction: back });
    }),
    bus.on("vault:guard:counter", ({ targetId }) => { countered = targetId; }),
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
    on("vault:projectile:spawn", ({ kind, x, z, dx, dz }) => {
      const direction = { x: dx, y: 0, z: dz }, weapon = weaponOf();
      if (kind === "ranger") {
        particles.emit(STYLES.release.ranger, { ...(weapon?.bow ?? { x: x + dx * 0.45, y: 1.3, z: z + dz * 0.45 }), direction });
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
    bus.on("vault:impact", ({ targetId, x, z, direction, counter }) => {
      if (!counter || targetId !== countered) return;
      countered = null;
      const seen = poseOf(targetId) ?? { x, z }, size = sizeOf(targetId), dx = direction?.x ?? 0, dz = direction?.z ?? 0;
      const at = { x: seen.x - dx * 0.36 * size, y: 1.2 * Math.min(1.3, size), z: seen.z - dz * 0.36 * size, scale: actorOf(targetId)?.boss ? 1.5 : 1 };
      const away = { x: dx, y: 0.16, z: dz };
      throwOut(STYLES.counter.lance, { ...at, direction: away, count: 1 });
      throwOut(STYLES.counter.sparks, { ...at, direction: away });
      throwOut(STYLES.counter.chips, { ...at, direction: away });
      if (enabled) ring(STYLES.counter.ring, { x: seen.x, y: 0.14, z: seen.z, scale: at.scale }, Math.atan2(dx, dz), Math.PI * 2, 11);
    }),
    on("vault:impact", ({ targetId, attackerId, x, z, killing, direction, projectileKind, blocked }) => {
      if (blocked === "block" && !killing) return;
      // Knockback has already moved the actor; the pose is where the player sees it being hit.
      const seen = poseOf(targetId) ?? { x, z };
      if (targetId === "hero") {
        const attacker = poseOf(attackerId);
        const away = attacker ? { x: seen.x - attacker.x, y: 0, z: seen.z - attacker.z } : null;
        const reach = away ? 0.4 / (Math.hypot(away.x, away.z) || 1) : 0;
        const at = { x: seen.x - (away?.x ?? 0) * reach, y: 1.35, z: seen.z - (away?.z ?? 0) * reach, direction: away };
        for (const style of Object.values(STYLES.hero)) particles.emit(style, at);
        return;
      }
      const style = STYLES[projectileKind] ?? STYLES.warden;
      const size = sizeOf(targetId);
      const boss = Boolean(actorOf(targetId)?.boss);
      const scale = (boss ? 1.45 : 1) * (killing ? 1.3 : 1);
      const dx = direction?.x ?? 0, dz = direction?.z ?? 0;
      const at = { x: seen.x - dx * 0.36 * size, y: projectileKind ? 1.05 : 1.2 * Math.min(1.3, size), z: seen.z - dz * 0.36 * size, scale };
      const away = { x: dx, y: 0.12, z: dz };
      particles.emit(style.flash, { ...at, scale: boss ? 1.45 : 1 });
      if (style.cut) particles.emit(style.cut, { ...at, direction: { x: -dz + dx * 0.3, y: -0.7, z: dx + dz * 0.3 } });
      for (const thrown of [style.dust, style.chips, style.sparks]) {
        if (!thrown) continue;
        particles.emit(thrown, { ...at, direction: away, scale: boss ? 1.45 : 1,
          count: Math.round(thrown.count * (boss ? 1.4 : 1) * (killing ? 1.6 : 1)) });
      }
      if (killing) particles.emit(STYLES.finish, { ...at, direction: away });
    }),
    on("vault:enemy:death", ({ id }) => deaths.set(id, { landed: false, next: 0.2 })),
  ];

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
      particles.emit(STYLES.ash, { ...along(0.3 + random() * 1.1), scale: size, count: size > 1.2 ? 4 : 2 });
    }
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
    update(dt) {
      particles.update(dt);
      if (rim && (rim.left -= dt) <= 0) rim = null;
      if (!enabled) return;
      // Once the weapon starts back the sweep fades fast, so it never hangs in the air away from the blade.
      swing.update(swinging ? dt : dt * 3);
      if (swinging) {
        const pose = poseOf("hero");
        if (!pose || pose.attack < CUT.to) swinging = false;
      }
      if (roll) updateRoll(dt);
      for (const [id, state] of deaths) updateDeath(id, state);
    },
    render(batch, viewProjection, { alpha = 1, projectiles = [] } = {}) {
      batch.begin(viewProjection);
      const guarded = rim && poseOf("hero", alpha);
      if (guarded) writeRim(batch, guarded);
      if (!enabled) {
        particles.write(batch);
        batch.flush();
        return;
      }
      const pose = swinging ? poseOf("hero", alpha) : null;
      // Sampled here because the figure has just been posed for this frame, so the trail ends on the drawn blade.
      const next = pose && pose.attack >= CUT.to && pose.attack <= CUT.from ? bladeNow() : null;
      if (next) pushBlade(next);
      swing.write(batch, SWING);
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
      particles.clear();
      swing.clear();
      deaths.clear();
      swinging = false;
      roll = rim = countered = null;
    },
    setEnabled(value) {
      enabled = Boolean(value);
      if (!enabled) this.reset();
    },
    dispose() {
      for (const stop of unsubscribe) stop();
      this.reset();
    },
    get size() { return particles.size; },
    get trailSize() { return swing.size; },
  };
}

import { BLADE } from "../visuals.mjs";
import { createBody } from "./shapes.mjs";

const STEEL = { tint: "#8f979d", rough: 0.36, metal: 0.92 };
const IRON = { tint: "#4b4a4d", rough: 0.5, metal: 0.85 };
const RUST = { tint: "#56453c", rough: 0.72, metal: 0.55 };
const GOLD = { tint: "#b98d43", rough: 0.34, metal: 0.95 };
const LEATHER = { tint: "#3d2a1d", rough: 0.68 };
const BONE = { tint: "#b7a888", rough: 0.62 };
const WOOD = { tint: "#4b3424", rough: 0.75 };
const EMBER = { tint: "#ff8a35", rough: 0.6, glow: 3.4 };
const ARCANE = { tint: "#7a45ff", rough: 0.4, glow: 4.5 };

const SIDES = [["R", -1], ["L", 1]];

/** Cloth from waist to shin follows the legs so strides show through it. */
const skirtBlend = (top, strength = 0.75) => (x, y) => {
  const drop = Math.min(1, Math.max(0, (top - y) / 0.55)) * strength, left = Math.min(1, Math.max(0, 0.5 + x * 3.2));
  return [["hips", 1 - drop], ["legR", drop * (1 - left)], ["legL", drop * left]];
};
const capeBlend = (x, y) => {
  const low = Math.min(1, Math.max(0, (1.05 - y) / 0.5)), high = Math.min(1, Math.max(0, (y - 1.2) / 0.22));
  return [["chest", high], ["cape", (1 - high) * (1 - low)], ["hem", (1 - high) * low]];
};
const folds = (amount, count = 9) => (x, y, z) => 1 - amount + amount * Math.sin(Math.atan2(z, x) * count + y * 3);

function legs(body, { cloth, boot, bulk = 1, plate = null }) {
  for (const [side, sign] of SIDES) {
    const x = sign * 0.105;
    body.loft([[0.48, 0.062 * bulk, 0.066 * bulk, x], [0.62, 0.075 * bulk, 0.08 * bulk, x, 0.005], [0.82, 0.09 * bulk, 0.096 * bulk, x], [0.95, 0.088 * bulk, 0.1 * bulk, x * 0.9]], { ...cloth, bone: `leg${side}` });
    body.loft([[0.05, 0.05 * bulk, 0.056 * bulk, x], [0.2, 0.05 * bulk, 0.056 * bulk, x, -0.004], [0.37, 0.07 * bulk, 0.076 * bulk, x, -0.016], [0.45, 0.066 * bulk, 0.07 * bulk, x], [0.52, 0.062 * bulk, 0.066 * bulk, x]], { ...boot, bone: `shin${side}` });
    body.loft([[0, 0.056 * bulk, 0.13, x, 0.05], [0.04, 0.056 * bulk, 0.128, x, 0.05], [0.09, 0.046 * bulk, 0.085, x, 0.02], [0.13, 0.045 * bulk, 0.05, x]], { ...boot, bone: `shin${side}`, square: 0.8 });
    if (plate) {
      body.loft([[0.13, 0.062 * bulk, 0.07 * bulk, x, 0.012], [0.33, 0.08 * bulk, 0.09 * bulk, x, 0.004], [0.45, 0.074 * bulk, 0.09 * bulk, x, 0.014]], { ...plate, bone: `shin${side}` });
      body.loft([[0.46, 0.05 * bulk, 0.05 * bulk, x, 0.045], [0.51, 0.078 * bulk, 0.078 * bulk, x, 0.035], [0.565, 0.05 * bulk, 0.05 * bulk, x, 0.04]], { ...plate, bone: `shin${side}`, sides: 8 });
      body.loft([[0.55, 0.086 * bulk, 0.096 * bulk, x, 0.008], [0.8, 0.105 * bulk, 0.112 * bulk, x, 0.006]], { ...plate, bone: `leg${side}` });
    }
  }
}

function arms(body, { sleeve, glove, bulk = 1, plate = null, cuff = null }) {
  for (const [side, sign] of SIDES) {
    const x = sign * 0.225;
    body.loft([[1.11, 0.046 * bulk, 0.05 * bulk, x], [1.27, 0.057 * bulk, 0.06 * bulk, x], [1.4, 0.066 * bulk, 0.068 * bulk, x], [1.47, 0.045 * bulk, 0.05 * bulk, x * 0.9]], { ...sleeve, bone: `arm${side}` });
    body.loft([[0.86, 0.034 * bulk, 0.037 * bulk, x], [1.03, 0.05 * bulk, 0.053 * bulk, x], [1.15, 0.046 * bulk, 0.05 * bulk, x]], { ...sleeve, bone: `fore${side}` });
    body.loft([[0.75, 0.026 * bulk, 0.036 * bulk, x], [0.79, 0.04 * bulk, 0.05 * bulk, x, 0.006], [0.85, 0.042 * bulk, 0.048 * bulk, x], [0.89, 0.034 * bulk, 0.036 * bulk, x]], { ...glove, bone: `hand${side}`, sides: 8 });
    if (plate) {
      body.loft([[0.88, 0.052 * bulk, 0.056 * bulk, x], [1.06, 0.066 * bulk, 0.07 * bulk, x], [1.1, 0.074 * bulk, 0.076 * bulk, x]], { ...plate, bone: `fore${side}` });
      body.loft([[1.09, 0.05 * bulk, 0.052 * bulk, x, -0.01], [1.135, 0.072 * bulk, 0.074 * bulk, x, -0.012], [1.18, 0.05 * bulk, 0.052 * bulk, x, -0.01]], { ...plate, bone: `fore${side}`, sides: 8 });
    }
    if (cuff) body.loft([[0.87, 0.085 * bulk, 0.095 * bulk, x, -0.012], [1, 0.064 * bulk, 0.07 * bulk, x], [1.12, 0.056 * bulk, 0.06 * bulk, x]], { ...cuff, bone: `fore${side}`, open: true, sides: 14 });
  }
}

function torso(body, { cloth, bulk = 1 }) {
  body.loft([[0.86, 0.13 * bulk, 0.11 * bulk], [0.94, 0.168 * bulk, 0.122 * bulk], [1.06, 0.15 * bulk, 0.108 * bulk], [1.14, 0.148 * bulk, 0.105 * bulk]], { ...cloth, bone: "hips", sides: 16 });
  body.loft([[1.08, 0.148 * bulk, 0.106 * bulk], [1.22, 0.176 * bulk, 0.122 * bulk], [1.34, 0.196 * bulk, 0.13 * bulk], [1.43, 0.188 * bulk, 0.112 * bulk], [1.49, 0.115 * bulk, 0.08 * bulk], [1.55, 0.056 * bulk, 0.058 * bulk]], { ...cloth, bone: "chest", sides: 16 });
}

function skull(body, paint, { gaunt = 0 } = {}) {
  body.loft([[1.555, 0.03, 0.036, 0, 0.055], [1.585, 0.05 - gaunt * 0.008, 0.062, 0, 0.036], [1.64, 0.07 - gaunt * 0.012, 0.09, 0, 0.012], [1.7, 0.08, 0.1], [1.755, 0.076, 0.096, 0, -0.004], [1.8, 0.05, 0.064, 0, -0.008], [1.818, 0.012, 0.015, 0, -0.008]], { ...paint, bone: "head", sides: 14 });
  body.block([0.022, 0.05, 0.03], { ...paint, bone: "head", at: [0, 1.655, 0.108], turn: [-0.25, 0, 0], taper: [0.5, 0.4] });
}

function eyes(body, { y = 1.68, z = 0.098, spread = 0.033, size = 0.016 } = {}) {
  for (const sign of [-1, 1]) body.loft([[y - size, size * 0.6, size * 0.5, sign * spread, z], [y, size * 1.3, size, sign * spread, z], [y + size, size * 0.6, size * 0.5, sign * spread, z]], { ...EMBER, glow: 5, bone: "head", sides: 6 });
}

function hood(body, cloth, { depth = 0.5 } = {}) {
  const shade = (x, y, z) => 1 - 0.3 * Math.max(0, z * 5);
  body.loft([[1.5, 0.135, 0.13, 0, -0.03], [1.58, 0.112, 0.125, 0, -0.03], [1.68, 0.108, 0.128, 0, -0.028], [1.77, 0.098, 0.12, 0, -0.03], [1.84, 0.062, 0.086, 0, -0.045], [1.875, 0.014, 0.026, 0, -0.075]], { ...cloth, bone: "head", sides: 16, shade });
  // The face opening is a recessed dark oval framed by a rolled hem.
  body.loft([[1.565, 0.03, 0.022, 0, 0.088], [1.62, 0.068, 0.03, 0, 0.086], [1.7, 0.074, 0.028, 0, 0.082], [1.765, 0.042, 0.02, 0, 0.076]], { tint: "#0a0809", rough: 1, bone: "head" });
  body.tube(Array.from({ length: 13 }, (_, i) => { const a = i / 12 * Math.PI * 2; return [Math.sin(a) * 0.084, 1.675 + Math.cos(a) * 0.118, 0.092 + Math.cos(a) * 0.02 * depth]; }), 0.017, { ...cloth, bone: "head", up: [0, 0, 1] });
}

function cape(body, cloth, { length = 0.95, width = 0.24, jag = 0.05 } = {}) {
  const bottom = 1.45 - length, rows = 8;
  body.loft(Array.from({ length: rows }, (_, i) => {
    const t = i / (rows - 1), y = bottom + (1.45 - bottom) * t;
    return [y, width * (1.12 - t * 0.3), 0.05 + 0.03 * (1 - t), 0, -0.13 - (1 - t) * 0.1];
  }), { ...cloth, blend: capeBlend, sides: 20, jag, shade: (x, y) => 0.74 + 0.26 * Math.sin(x * 46 + y * 2) });
}

function skirt(body, cloth, { top = 1.02, bottom = 0.34, flare = 1.25, jag = 0.06, strength = 0.75 } = {}) {
  body.loft([[bottom, 0.21 * flare, 0.185 * flare], [bottom + (top - bottom) * 0.4, 0.2 * (1 + (flare - 1) * 0.5), 0.165 * (1 + (flare - 1) * 0.5)], [top - 0.1, 0.182, 0.14], [top, 0.166, 0.124]],
    { ...cloth, blend: skirtBlend(top, strength), sides: 22, open: true, jag, shade: folds(0.16, 11) });
}

function belt(body, y = 1.04, bulk = 1) {
  body.loft([[y - 0.03, 0.166 * bulk, 0.124 * bulk], [y + 0.03, 0.162 * bulk, 0.12 * bulk]], { ...LEATHER, bone: "hips", sides: 16 });
  body.block([0.055, 0.055, 0.02], { ...GOLD, bone: "hips", at: [0, y, 0.128 * bulk] });
}

function pauldrons(body, metal, { size = 1, layers = 2, spike = false } = {}) {
  for (const [side, sign] of SIDES) for (let i = 0; i < layers; i++) {
    const r = (0.115 - i * 0.012) * size, y = 1.45 - i * 0.055 * size, x = sign * (0.235 + i * 0.02 * size);
    body.loft([[-0.05 * size, r * 1.02, r * 1.1], [0, r * 0.96, r * 1.05], [0.045 * size, r * 0.66, r * 0.74], [0.065 * size, r * 0.15, r * 0.18]],
      { ...metal, bone: `arm${side}`, at: [x, y, 0], turn: [0, 0, -sign * 0.42], sides: 14 });
    if (spike && !i) body.loft([[0, 0.03 * size, 0.03 * size], [0.16 * size, 0.004, 0.004]], { ...metal, bone: `arm${side}`, at: [x, y + 0.05 * size, 0], turn: [0, 0, -sign * 0.55], sides: 6 });
  }
}

function horns(body, paint, { spread = 0.07, y = 1.77, size = 1 } = {}) {
  for (const sign of [-1, 1]) body.tube([[sign * spread, y, 0], [sign * (spread + 0.07 * size), y + 0.03 * size, -0.01], [sign * (spread + 0.115 * size), y + 0.12 * size, 0.01], [sign * (spread + 0.09 * size), y + 0.23 * size, 0.05]],
    [0.034 * size, 0.029 * size, 0.018 * size, 0.003], { ...paint, bone: "head", up: [0, 0, 1] });
}

/** Weapon shapes stand on the weapon bone with the grip at its origin and the tip along positive y. */
function blade(body, metal, { length = 1, width = 0.034, guard = 0.13, hilt = 0.2 } = {}) {
  body.loft([[BLADE.base, width, 0.009], [length * 0.55, width * 0.86, 0.008], [length * 0.88, width * 0.66, 0.006], [length, 0.003, 0.002]], { ...metal, bone: "weapon", sides: 4 });
  body.loft([[-hilt * 0.75, 0.016, 0.018], [0.05, 0.015, 0.017]], { ...LEATHER, bone: "weapon", sides: 7 });
  body.block([guard * 2, 0.03, 0.034], { ...metal, bone: "weapon", at: [0, 0.062, 0], taper: [0.9, 0.7] });
  body.loft([[-hilt, 0.012], [-hilt + 0.025, 0.028], [-hilt + 0.055, 0.014]], { ...metal, bone: "weapon", sides: 8 });
}

const makers = {
  warden(body) {
    const under = { tint: "#2a2c31", rough: 0.85 }, tabard = { tint: "#6a2620", rough: 0.88 };
    legs(body, { cloth: under, boot: IRON, bulk: 1.12, plate: STEEL });
    torso(body, { cloth: under, bulk: 1.08 });
    skirt(body, tabard, { bottom: 0.46, flare: 1.12, jag: 0.04 });
    body.loft([[1.1, 0.172, 0.13], [1.24, 0.2, 0.156, 0, 0.004], [1.36, 0.214, 0.158, 0, 0.004], [1.45, 0.196, 0.13], [1.51, 0.1, 0.09]], { ...STEEL, bone: "chest", sides: 18 });
    body.block([0.018, 0.26, 0.02], { ...STEEL, bone: "chest", at: [0, 1.28, 0.158] });
    belt(body, 1.05, 1.12);
    arms(body, { sleeve: { tint: "#3a3d42", rough: 0.6, metal: 0.5 }, glove: IRON, bulk: 1.12, plate: STEEL });
    pauldrons(body, STEEL, { size: 1.18, layers: 3 });
    body.loft([[1.54, 0.085, 0.1], [1.62, 0.1, 0.118, 0, 0.004], [1.72, 0.102, 0.12], [1.79, 0.088, 0.105], [1.845, 0.045, 0.058], [1.86, 0.008, 0.01]], { ...STEEL, bone: "head", sides: 16 });
    body.block([0.142, 0.02, 0.03], { tint: "#060607", rough: 1, bone: "head", at: [0, 1.695, 0.114] });
    body.block([0.02, 0.2, 0.024], { ...GOLD, bone: "head", at: [0, 1.65, 0.121] });
    body.block([0.02, 0.05, 0.2], { ...GOLD, bone: "head", at: [0, 1.852, -0.005], taper: [0.4, 0.7] });
    cape(body, tabard, { length: 0.98, width: 0.25 });
    blade(body, { tint: "#c3cad0", rough: 0.22, metal: 0.95 }, { length: BLADE.tip });
  },
  arcanist(body) {
    const robe = { tint: "#3b2b52", rough: 0.9 }, mantle = { tint: "#241a33", rough: 0.92 };
    legs(body, { cloth: mantle, boot: LEATHER });
    torso(body, { cloth: robe });
    skirt(body, robe, { bottom: 0.07, flare: 1.42, jag: 0.03, strength: 0.6 });
    body.block([0.11, 0.72, 0.02], { ...mantle, at: [0, 0.68, 0.168], turn: [-0.1, 0, 0], blend: skirtBlend(1.02, 0.35) });
    belt(body, 1.05, 1.02);
    arms(body, { sleeve: robe, glove: LEATHER, cuff: robe });
    body.loft([[1.27, 0.262, 0.182, 0, -0.012], [1.36, 0.25, 0.168], [1.46, 0.188, 0.132], [1.53, 0.105, 0.098]], { ...mantle, bone: "chest", sides: 20, open: true, jag: 0.03, shade: folds(0.12) });
    body.tube(Array.from({ length: 25 }, (_, i) => { const a = i / 24 * Math.PI * 2; return [Math.cos(a) * 0.258, 1.285, Math.sin(a) * 0.18 - 0.012]; }), 0.009, { ...GOLD, bone: "chest", up: [0, 1, 0], sides: 5 });
    skull(body, { tint: "#a98a74", rough: 0.6 });
    hood(body, mantle);
    eyes(body, { z: 0.114, size: 0.01 });
    cape(body, mantle, { length: 1.2, width: 0.22, jag: 0.04 });
    body.loft([[-0.86, 0.013], [-0.4, 0.018], [0.1, 0.016], [0.4, 0.02]], { ...WOOD, bone: "weapon", sides: 7 });
    for (let i = 0; i < 3; i++) {
      const a = i * Math.PI * 2 / 3, c = Math.cos(a), s = Math.sin(a);
      body.tube([[c * 0.012, 0.36, s * 0.012], [c * 0.075, 0.44, s * 0.075], [c * 0.07, 0.56, s * 0.07], [c * 0.025, 0.65, s * 0.025]], [0.014, 0.013, 0.01, 0.003], { ...IRON, bone: "weapon", up: [s, 0, -c] });
    }
    body.loft([[0.44, 0.008], [0.5, 0.042], [0.55, 0.036], [0.62, 0.004]], { ...ARCANE, bone: "weapon", sides: 6 });
  },
  ranger(body) {
    const cloth = { tint: "#39432f", rough: 0.92 }, trousers = { tint: "#2c2721", rough: 0.9 };
    legs(body, { cloth: trousers, boot: LEATHER });
    torso(body, { cloth });
    skirt(body, LEATHER, { bottom: 0.58, flare: 1.12, jag: 0.05 });
    body.loft([[1.08, 0.158, 0.118], [1.22, 0.186, 0.134], [1.34, 0.206, 0.14], [1.43, 0.18, 0.116]], { tint: "#55392a", rough: 0.62, bone: "chest", sides: 16 });
    body.tube([[-0.17, 1.42, 0.09], [-0.06, 1.3, 0.146], [0.08, 1.16, 0.136], [0.15, 1.08, 0.07]], 0.016, { ...LEATHER, bone: "chest", up: [0, 0, 1] });
    belt(body, 1.04);
    arms(body, { sleeve: cloth, glove: LEATHER, plate: { tint: "#4a3021", rough: 0.66 } });
    skull(body, { tint: "#b08c72", rough: 0.6 });
    hood(body, cloth);
    body.loft([[1.32, 0.245, 0.165, 0, -0.01], [1.4, 0.228, 0.15], [1.48, 0.16, 0.12], [1.54, 0.1, 0.096]], { ...cloth, bone: "chest", sides: 20, open: true, jag: 0.05, shade: folds(0.12) });
    cape(body, cloth, { length: 0.72, width: 0.2 });
    body.loft([[-0.26, 0.05, 0.042], [0.22, 0.062, 0.052]], { ...LEATHER, bone: "chest", at: [-0.07, 1.27, -0.22], turn: [0.1, 0, 0.42], sides: 10 });
    for (let i = 0; i < 5; i++) body.loft([[0.12, 0.006], [0.32, 0.006], [0.325, 0.02, 0.005], [0.4, 0.016, 0.004]], { tint: i % 2 ? "#b5a88f" : "#8c3a2a", rough: 0.8, bone: "chest", at: [-0.07 + (i - 2) * 0.018, 1.27, -0.22 + (i % 3 - 1) * 0.02], turn: [0.1, i, 0.42], sides: 5 });
    const limb = Array.from({ length: 15 }, (_, i) => { const t = i / 7 - 1; return [0.225, 0.82 + t * 0.6, 0.07 + 0.14 * (1 - t * t) - 0.07 * Math.max(0, Math.abs(t) - 0.75) * -4]; });
    body.tube(limb, limb.map((_, i) => 0.019 - 0.012 * Math.abs(i / 7 - 1)), { tint: "#6b4629", rough: 0.5, bone: "handL" });
    body.tube([limb[0], limb[14]], 0.0035, { tint: "#d8cfba", rough: 0.7, bone: "handL", sides: 4 });
    body.loft([[-0.4, 0.007], [0.5, 0.007]], { tint: "#c6b48e", rough: 0.6, bone: "weapon", sides: 5 });
    body.loft([[0.46, 0.022, 0.006], [0.56, 0.002]], { ...STEEL, bone: "weapon", sides: 4 });
    body.loft([[-0.42, 0.03, 0.004], [-0.27, 0.02, 0.004]], { tint: "#8c3a2a", rough: 0.9, bone: "weapon", sides: 4 });
  },
  husk(body) {
    const flesh = { tint: "#7f837a", rough: 0.72 }, rag = { tint: "#392a24", rough: 0.95 };
    legs(body, { cloth: flesh, boot: { tint: "#5b5a52", rough: 0.8 }, bulk: 0.86 });
    torso(body, { cloth: flesh, bulk: 0.94 });
    for (let i = 0; i < 4; i++) body.tube(Array.from({ length: 9 }, (_, k) => { const a = (k / 8 - 0.5) * 2.3; return [Math.sin(a) * (0.178 - i * 0.008), 1.36 - i * 0.052 - Math.abs(a) * 0.02, Math.cos(a) * 0.122 + 0.002]; }), 0.011, { ...BONE, tint: "#9b886d", bone: "chest", up: [0, 1, 0], sides: 5 });
    skirt(body, rag, { bottom: 0.42, flare: 1.08, jag: 0.22 });
    arms(body, { sleeve: flesh, glove: flesh, bulk: 0.9 });
    body.loft([[1.36, 0.215, 0.15], [1.44, 0.2, 0.135], [1.5, 0.12, 0.105]], { ...rag, bone: "chest", open: true, jag: 0.12, sides: 18 });
    skull(body, { tint: "#a3a394", rough: 0.6 }, { gaunt: 1 });
    eyes(body);
    body.loft([[-0.14, 0.014], [0.12, 0.014]], { ...LEATHER, bone: "weapon", sides: 6 });
    body.loft([[0.1, 0.012, 0.045, 0, 0.01], [0.42, 0.009, 0.075, 0, 0.03], [0.56, 0.005, 0.03, 0, 0.06]], { ...RUST, bone: "weapon", sides: 4 });
  },
  cultist(body) {
    const robe = { tint: "#51281f", rough: 0.95 }, wrap = { tint: "#6d5744", rough: 0.9 };
    legs(body, { cloth: wrap, boot: LEATHER, bulk: 0.92 });
    torso(body, { cloth: robe });
    skirt(body, robe, { bottom: 0.22, flare: 1.25, jag: 0.16 });
    belt(body, 1.03);
    arms(body, { sleeve: wrap, glove: { tint: "#7f837a", rough: 0.72 }, cuff: robe });
    hood(body, robe);
    eyes(body, { z: 0.114, size: 0.014 });
    body.loft([[1.3, 0.24, 0.165], [1.42, 0.212, 0.14], [1.51, 0.11, 0.1]], { ...robe, bone: "chest", open: true, jag: 0.1, sides: 18, shade: folds(0.14) });
    body.loft([[-0.16, 0.013], [0.18, 0.013]], { ...WOOD, bone: "weapon", sides: 6 });
    body.tube([[0, 0.16, 0], [0, 0.34, 0.03], [0, 0.48, 0.13], [0, 0.5, 0.27], [0, 0.42, 0.37]], [0.022, 0.026, 0.024, 0.016, 0.002], { ...RUST, bone: "weapon" });
  },
  elite(body) {
    const cloth = { tint: "#57231c", rough: 0.92 };
    legs(body, { cloth: { tint: "#2a2423", rough: 0.9 }, boot: IRON, bulk: 1.12, plate: RUST });
    torso(body, { cloth, bulk: 1.14 });
    skirt(body, cloth, { bottom: 0.36, flare: 1.18, jag: 0.14 });
    body.loft([[1.1, 0.184, 0.142], [1.25, 0.216, 0.168], [1.38, 0.232, 0.17], [1.47, 0.19, 0.13], [1.52, 0.1, 0.09]], { ...RUST, bone: "chest", sides: 14 });
    belt(body, 1.05, 1.16);
    arms(body, { sleeve: { tint: "#3a302c", rough: 0.8 }, glove: IRON, bulk: 1.18, plate: RUST });
    pauldrons(body, RUST, { size: 1.35, layers: 2, spike: true });
    body.loft([[1.55, 0.085, 0.098], [1.64, 0.1, 0.118], [1.73, 0.104, 0.122], [1.8, 0.08, 0.096], [1.85, 0.01, 0.012]], { ...IRON, bone: "head", sides: 12 });
    eyes(body, { z: 0.118, y: 1.69, size: 0.018 });
    horns(body, BONE, { spread: 0.09, y: 1.75, size: 1.15 });
    cape(body, cloth, { length: 0.86, width: 0.25, jag: 0.2 });
    body.loft([[-0.24, 0.016], [0.12, 0.016]], { ...LEATHER, bone: "weapon", sides: 6 });
    body.loft([[0.1, 0.012, 0.05], [0.6, 0.012, 0.085, 0, 0.012], [0.84, 0.007, 0.05, 0, 0.03], [0.92, 0.002, 0.01, 0, 0.06]], { ...RUST, bone: "weapon", sides: 4 });
  },
  gatekeeper(body) {
    const cloth = { tint: "#33201c", rough: 0.95 };
    legs(body, { cloth, boot: IRON, bulk: 1.35, plate: IRON });
    torso(body, { cloth, bulk: 1.3 });
    skirt(body, cloth, { bottom: 0.3, flare: 1.35, jag: 0.12 });
    body.loft([[1.06, 0.216, 0.17], [1.22, 0.258, 0.205], [1.37, 0.285, 0.21], [1.48, 0.24, 0.165], [1.55, 0.12, 0.11]], { ...IRON, bone: "chest", sides: 14 });
    for (let i = 0; i < 3; i++) body.block([0.36 - i * 0.05, 0.022, 0.03], { ...RUST, bone: "chest", at: [0, 1.17 + i * 0.09, 0.196 + i * 0.004] });
    belt(body, 1.04, 1.36);
    arms(body, { sleeve: IRON, glove: IRON, bulk: 1.45, plate: IRON });
    pauldrons(body, IRON, { size: 1.95, layers: 3, spike: true });
    body.loft([[1.54, 0.1, 0.11], [1.62, 0.116, 0.132], [1.78, 0.112, 0.128], [1.86, 0.098, 0.112]], { ...IRON, bone: "head", sides: 8 });
    body.block([0.16, 0.022, 0.03], { ...EMBER, glow: 5, bone: "head", at: [0, 1.7, 0.118] });
    horns(body, BONE, { spread: 0.1, y: 1.8, size: 1.5 });
    body.loft([[-0.42, 0.02], [0.62, 0.024]], { ...WOOD, bone: "weapon", sides: 7 });
    body.block([0.2, 0.24, 0.4], { ...IRON, bone: "weapon", at: [0, 0.7, 0] });
    for (const sign of [-1, 1]) body.loft([[0, 0.07], [0.13, 0.006]], { ...RUST, bone: "weapon", at: [0, 0.7, sign * 0.2], turn: [sign * Math.PI / 2, 0, 0], sides: 6 });
  },
  "hollow-king"(body) {
    const robe = { tint: "#241d2b", rough: 0.94 };
    legs(body, { cloth: robe, boot: IRON, bulk: 1.05, plate: IRON });
    torso(body, { cloth: robe, bulk: 1.12 });
    skirt(body, robe, { bottom: 0.12, flare: 1.45, jag: 0.2, strength: 0.6 });
    body.loft([[1.1, 0.176, 0.136], [1.25, 0.21, 0.16], [1.38, 0.224, 0.162], [1.47, 0.18, 0.126]], { ...IRON, bone: "chest", sides: 14 });
    for (let i = 0; i < 4; i++) body.tube(Array.from({ length: 9 }, (_, k) => { const a = (k / 8 - 0.5) * 2.2; return [Math.sin(a) * (0.216 - i * 0.012), 1.38 - i * 0.06 - Math.abs(a) * 0.02, Math.cos(a) * 0.164]; }), 0.013, { ...GOLD, bone: "chest", up: [0, 1, 0], sides: 5 });
    belt(body, 1.05, 1.16);
    arms(body, { sleeve: robe, glove: BONE, bulk: 1.08, plate: IRON });
    pauldrons(body, GOLD, { size: 1.35, layers: 2 });
    skull(body, BONE, { gaunt: 1 });
    eyes(body, { size: 0.021 });
    body.loft([[1.75, 0.092, 0.11], [1.81, 0.1, 0.118]], { ...GOLD, bone: "head", open: true, sides: 14 });
    for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2 + Math.PI / 2; body.loft([[0, 0.022, 0.01], [i ? 0.13 : 0.2, 0.003]], { ...GOLD, bone: "head", at: [Math.cos(a) * 0.098, 1.8, Math.sin(a) * 0.116], turn: [Math.sin(a) * 0.18, Math.PI / 2 - a, 0], sides: 4 }); }
    cape(body, { tint: "#4b1a1c", rough: 0.92 }, { length: 1.36, width: 0.33, jag: 0.24 });
    blade(body, { tint: "#7d8288", rough: 0.4, metal: 0.9 }, { length: 1.35, width: 0.055, guard: 0.2, hilt: 0.3 });
  },
  "vault-heart"(body) {
    const stone = { tint: "#4a3d39", rough: 0.88 }, crust = { tint: "#2f2827", rough: 0.95 };
    legs(body, { cloth: stone, boot: crust, bulk: 1.55 });
    torso(body, { cloth: stone, bulk: 1.45 });
    body.loft([[1.02, 0.23, 0.18], [1.2, 0.3, 0.23, 0, -0.01], [1.38, 0.34, 0.24, 0, -0.02], [1.5, 0.25, 0.19, 0, -0.02], [1.56, 0.12, 0.1]], { ...crust, bone: "chest", sides: 9 });
    body.loft([[1.14, 0.03, 0.02, 0, 0.21], [1.27, 0.12, 0.05, 0, 0.205], [1.4, 0.02, 0.02, 0, 0.2]], { ...EMBER, glow: 7, bone: "chest", sides: 8 });
    for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; body.tube([[Math.sin(a) * 0.09, 1.27 + Math.cos(a) * 0.09, 0.236], [Math.sin(a + 0.25) * 0.17, 1.27 + Math.cos(a + 0.25) * 0.15, 0.222], [Math.sin(a) * 0.25, 1.27 + Math.cos(a) * 0.2, 0.17]], [0.013, 0.009, 0.003], { ...EMBER, bone: "chest", up: [0, 0, 1], sides: 4 }); }
    arms(body, { sleeve: stone, glove: crust, bulk: 1.75, plate: crust });
    pauldrons(body, crust, { size: 2, layers: 2, spike: true });
    for (let i = 0; i < 6; i++) body.loft([[0, 0.05], [0.2 + (i % 3) * 0.08, 0.006]], { ...crust, bone: "chest", at: [(i - 2.5) * 0.09, 1.44, -0.18], turn: [-0.75, 0, -(i - 2.5) * 0.18], sides: 5 });
    body.loft([[1.55, 0.075, 0.09, 0, 0.04], [1.64, 0.105, 0.12, 0, 0.02], [1.75, 0.108, 0.12], [1.83, 0.06, 0.07]], { ...stone, bone: "head", sides: 8 });
    eyes(body, { y: 1.7, z: 0.128, size: 0.022, spread: 0.042 });
    horns(body, crust, { spread: 0.08, y: 1.78, size: 1.7 });
    body.loft([[-0.1, 0.13, 0.13], [0.06, 0.17, 0.17], [0.2, 0.1, 0.1]], { ...crust, bone: "weapon", sides: 7 });
    for (let i = 0; i < 4; i++) body.loft([[0, 0.035], [0.17, 0.004]], { ...EMBER, glow: 2.5, bone: "weapon", at: [Math.sin(i * 1.57) * 0.1, 0.1, Math.cos(i * 1.57) * 0.1], turn: [Math.cos(i * 1.57) * 0.8, 0, -Math.sin(i * 1.57) * 0.8], sides: 5 });
  },
};

const cache = new Map();

/** Returns the shared skinned geometry for a body kind; each is built once. */
export function bodyGeometry(kind) {
  if (!makers[kind]) throw new Error(`Unknown body kind: ${kind}`);
  if (!cache.has(kind)) {
    const body = createBody();
    makers[kind](body);
    cache.set(kind, body.build());
  }
  return cache.get(kind);
}

export const BODY_KINDS = Object.freeze(Object.keys(makers));

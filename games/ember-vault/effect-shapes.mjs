/** The colours and shapes that several effects share. All of them write into the soft batch of `render/batch.mjs`. */
export const STEEL = [0.55, 0.85, 1];
export const AMETHYST = [0.72, 0.53, 1];
export const SILVER = [0.58, 1, 0.83];
export const PEARL = [0.96, 0.9, 1];
export const VOID = [0.012, 0.004, 0.03];
export const SHAFT = [0.47, 0.32, 0.2];
export const UP = { x: 0, y: 1, z: 0 };
export const TAU = Math.PI * 2;
/** Seconds that a burst is seen for. */
export const BURST = 0.32;
/** What is drawn as a solid piece, lit by the scene. */
export const CHIP = 2, SPLINTER = 3;

/** The same number between 0 and 1 for the same `n`, so a shape keeps its form from frame to frame. */
export const fixed = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

// No fill. The faint rim stays put while the brighter part counts down.
export function arc(batch, center, radius, color, { yaw = 0, span = TAU, y = 0.1, width = 0.13, left = 1, opacity = 0.82 } = {}) {
  const steps = Math.ceil(44 * span / TAU);
  let a, b;
  for (let i = 0; i <= steps; i++) {
    const angle = yaw + (i / steps - 0.5) * span;
    const at = (r) => ({ x: center.x + Math.sin(angle) * r, y, z: center.z + Math.cos(angle) * r });
    const c = at(radius), d = at(radius - width);
    const value = opacity * (i > left * steps ? 0.22 : 1);
    if (i) batch.band(a, b, value, c, d, value, color, 1, true);
    a = c;
    b = d;
  }
}

/** A ring in the air. `lean` tips it over from lying flat, towards `turn`. */
export function hoop(batch, { x, y, z }, radius, color, { lean = 0, turn = 0, width = 0.09, opacity = 0.9, steps = 20 } = {}) {
  const sin = Math.sin(turn), cos = Math.cos(turn), rise = Math.sin(lean), flat = Math.cos(lean);
  const at = (i, r) => {
    const side = Math.sin(i * TAU / steps) * r, ahead = Math.cos(i * TAU / steps) * r;
    return { x: x + side * cos + ahead * flat * sin, y: y + ahead * rise, z: z - side * sin + ahead * flat * cos };
  };
  for (let i = 0; i < steps; i++) batch.band(at(i, radius), at(i, radius - width), opacity, at(i + 1, radius), at(i + 1, radius - width), opacity, color, 1, true);
}

const TEARS = 16;
/** An upright tear in the air, always broadside to the camera, which never turns: dark inside, with light along its lips. */
export function tear(batch, { x, z }, { width, height = 2.3, y = 0.05, opacity = 1, seed = 0 }) {
  const at = (i, offset, reach) => {
    const t = i / TEARS, open = Math.sin(Math.PI * t);
    return { x: x + 0.16 * Math.sin(t * 5.5 + seed * 1.7) * open + offset * width * open ** 1.2 + reach * Math.sqrt(open), y: y + t * height, z };
  };
  // A lip runs out to nothing at both ends. The dark is soft at its rim, so it reaches past the lips to fill the tear.
  const strip = (offsetA, reachA, offsetB, reachB, rgb, solid) => {
    for (let i = 0; i < TEARS; i++) batch.band(at(i, offsetA, reachA), at(i, offsetB, reachB), opacity, at(i + 1, offsetA, reachA), at(i + 1, offsetB, reachB), opacity, rgb, solid);
  };
  strip(-1.5, -0.12, 1.5, 0.12, VOID, 1);
  for (const side of [-1, 1]) {
    strip(side, -0.12, side, 0.12, AMETHYST, 0);
    strip(side, -0.04, side, 0.04, PEARL, 0.4);
  }
}

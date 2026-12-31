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

const TEARS = 7;
/**
 * A ragged upright tear in the air, always broadside to the camera, which never turns. It is dark inside unless
 * `hollow`, for a tear that would otherwise cover somebody.
 */
export function tear(batch, { x, z }, { width, height = 2.3, y = 0.05, opacity = 1, seed = 0, hollow = false }) {
  const edge = (i, side) => {
    const t = i / TEARS, wide = width * Math.sin(Math.PI * t) ** 0.7 * (0.65 + 0.5 * fixed(seed + i * 2 + side));
    return { x: x + (fixed(seed + i) - 0.5) * 0.3 * Math.sin(Math.PI * t) + side * wide, y: y + t * height, z };
  };
  const inward = (p, by) => ({ ...p, x: p.x - by });
  if (!hollow) for (let i = 0; i < TEARS; i++) batch.band(edge(i, -1.35), edge(i, 1.35), opacity, edge(i + 1, -1.35), edge(i + 1, 1.35), opacity, VOID, 1);
  for (const side of [-1, 1]) for (let i = 0; i < TEARS; i++) {
    const a = edge(i, side), b = edge(i + 1, side);
    batch.band(inward(a, -side * 0.12), inward(a, side * 0.05), opacity, inward(b, -side * 0.12), inward(b, side * 0.05), opacity, AMETHYST, 1, true);
    batch.band(inward(a, -side * 0.03), inward(a, side * 0.03), opacity, inward(b, -side * 0.03), inward(b, side * 0.03), opacity, PEARL, 1, true);
  }
}

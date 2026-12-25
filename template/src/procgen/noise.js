import { createRng } from "./rng.js";

const permutationCache = new Map();
const GRADIENTS = [
  [1, 1], [-1, 1], [1, -1], [-1, -1],
  [1, 0], [-1, 0], [1, 0], [-1, 0],
  [0, 1], [0, -1], [0, 1], [0, -1],
];

function getPermutation(seed) {
  const cacheKey = `${typeof seed}:${String(seed)}`;
  if (permutationCache.has(cacheKey)) return permutationCache.get(cacheKey);

  const rng = createRng(seed);
  const values = rng.shuffle(Array.from({ length: 256 }, (_, index) => index));
  const permutation = values.concat(values);
  permutationCache.set(cacheKey, permutation);
  return permutation;
}

function fade(value) {
  return value * value * (3 - 2 * value);
}

export function valueNoise2D(x, y, seed = 0) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) throw new TypeError("Noise coordinates must be finite numbers");
  const permutation = getPermutation(seed);
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const tx = fade(x - x0);
  const ty = fade(y - y0);
  const hash = (ix, iy) => permutation[permutation[ix & 255] + (iy & 255)] / 255;
  const top = hash(x0, y0) + (hash(x0 + 1, y0) - hash(x0, y0)) * tx;
  const bottom = hash(x0, y0 + 1) + (hash(x0 + 1, y0 + 1) - hash(x0, y0 + 1)) * tx;
  return top + (bottom - top) * ty;
}

export function simplexNoise2D(x, y, seed = 0) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) throw new TypeError("Noise coordinates must be finite numbers");
  const permutation = getPermutation(seed);
  const skew = (x + y) * 0.3660254037844386;
  const i = Math.floor(x + skew);
  const j = Math.floor(y + skew);
  const unskew = (i + j) * 0.21132486540518713;
  const x0 = x - (i - unskew);
  const y0 = y - (j - unskew);
  const i1 = x0 > y0 ? 1 : 0;
  const j1 = x0 > y0 ? 0 : 1;
  const x1 = x0 - i1 + 0.21132486540518713;
  const y1 = y0 - j1 + 0.21132486540518713;
  const x2 = x0 - 1 + 2 * 0.21132486540518713;
  const y2 = y0 - 1 + 2 * 0.21132486540518713;
  const ii = i & 255;
  const jj = j & 255;

  const contribution = (offsetX, offsetY, latticeX, latticeY) => {
    let attenuation = 0.5 - offsetX * offsetX - offsetY * offsetY;
    if (attenuation < 0) return 0;
    const gradient = GRADIENTS[permutation[ii + latticeX + permutation[jj + latticeY]] % GRADIENTS.length];
    attenuation *= attenuation;
    return attenuation * attenuation * (gradient[0] * offsetX + gradient[1] * offsetY);
  };

  return 70 * (
    contribution(x0, y0, 0, 0)
    + contribution(x1, y1, i1, j1)
    + contribution(x2, y2, 1, 1)
  );
}

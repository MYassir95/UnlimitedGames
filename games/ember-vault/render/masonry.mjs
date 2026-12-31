import * as THREE from "../vendor/three/three.module.js";
import { createRng } from "../../../template/src/procgen/index.js";

const TAU = Math.PI * 2;
const COURSE = 0.56;
const STONE_REPEAT = 1.7;

/** A box with worn edges: three vertices at each corner, one for each face meeting there. */
const BLOCK = (() => {
  const corners = [], index = [];
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) for (let axis = 0; axis < 3; axis++) corners.push({ sign: [x, y, z], axis });
  const at = (sign, axis) => corners.findIndex((c) => c.axis === axis && c.sign.every((s, i) => s === sign[i]));
  const point = (i) => corners[i].sign.map((s, k) => s * (k === corners[i].axis ? 1 : 0.8));
  const push = (a, b, c) => {
    const [p, q, r] = [a, b, c].map(point), u = q.map((v, i) => v - p[i]), v = r.map((w, i) => w - p[i]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    index.push(...(n[0] * p[0] + n[1] * p[1] + n[2] * p[2] > 0 ? [a, b, c] : [a, c, b]));
  };
  const quad = (a, b, c, d) => { push(a, b, c); push(a, c, d); };
  const signs = [-1, 1];
  for (let axis = 0; axis < 3; axis++) {
    const [u, v] = [(axis + 1) % 3, (axis + 2) % 3];
    const corner = (s, a, b) => { const sign = [0, 0, 0]; sign[axis] = s; sign[u] = a; sign[v] = b; return sign; };
    for (const s of signs) quad(at(corner(s, -1, -1), axis), at(corner(s, 1, -1), axis), at(corner(s, 1, 1), axis), at(corner(s, -1, 1), axis));
    // The bevel shared by faces u and v runs along this axis.
    for (const a of signs) for (const b of signs) quad(at(corner(-1, a, b), u), at(corner(1, a, b), u), at(corner(1, a, b), v), at(corner(-1, a, b), v));
  }
  for (const x of signs) for (const y of signs) for (const z of signs) push(at([x, y, z], 0), at([x, y, z], 1), at([x, y, z], 2));
  return { corners, index };
})();

/** Collects loose blocks into one mesh. */
export function createMasonry(seed) {
  const rng = createRng(seed), position = [], normal = [], uv = [], color = [], seat = [], index = [];
  const p = new THREE.Vector3(), n = new THREE.Vector3();
  const chip = new Float64Array(8 * 3), local = new Float64Array(3);
  return {
    rng,
    get empty() { return index.length === 0; },
    /** `size` is the full width, height and depth; `matrix` places the block. */
    block(matrix, [width, height, depth], { tone = 1, wear = 0.045 } = {}) {
      const half = [width / 2, height / 2, depth / 2], bevel = Math.min(wear * (0.7 + rng.next() * 0.9), Math.min(...half) * 0.6);
      const first = position.length / 3, shade = tone * (0.78 + rng.next() * 0.36), warm = (rng.next() - 0.5) * 0.07, u0 = rng.next(), v0 = rng.next();
      // Reuse the corner offsets and the local vertex across thousands of blocks.
      for (let i = 0; i < chip.length; i++) chip[i] = (rng.next() - 0.5) * bevel * 1.7;
      for (let i = 0; i < BLOCK.corners.length; i++) {
        const { sign, axis } = BLOCK.corners[i], start = i - i % 3;
        for (let k = 0; k < 3; k++) local[k] = sign[k] * (half[k] - (k === axis ? 0 : bevel)) + chip[start + k];
        p.fromArray(local).applyMatrix4(matrix);
        n.set(0, 0, 0).setComponent(axis, sign[axis]).transformDirection(matrix);
        position.push(p.x, p.y, p.z);
        seat.push(matrix.elements[12], matrix.elements[13], matrix.elements[14]);
        normal.push(n.x, n.y, n.z);
        const a = local[axis === 0 ? 2 : 0], b = local[axis === 1 ? 2 : 1];
        uv.push(a / STONE_REPEAT + u0, b / STONE_REPEAT + v0);
        color.push(shade * (1 + warm), shade, shade * (1 - warm));
      }
      for (const i of BLOCK.index) index.push(first + i);
    },
    /** One round stone of a column, fluted if asked. The matrix places its middle and y runs along it. Stones that share `turn` have flutes that line up. */
    drum(matrix, radius, height, { flutes = 0, tone = 1, taper = 1, turn = rng.next() * TAU, buried = false } = {}) {
      const sides = flutes ? flutes * 2 : 14, first = position.length / 3, shade = tone * (0.8 + rng.next() * 0.3), u0 = rng.next(), bevel = Math.min(flutes ? 0.01 : 0.05, height * 0.2);
      const chip = Array.from({ length: sides }, () => rng.next() < 0.1 ? 0.88 + rng.next() * 0.09 : 1);
      const rings = [[0, -1, 0, -1], [-bevel, -1, 0, -1], [0, -1, bevel, 0], [0, 1, -bevel, 0], [-bevel, 1, 0, 1], [0, 1, 0, 1]];
      rings.forEach(([inset, end, lift, flat], ring) => {
        const hub = ring === 0 || ring === 5, r = hub ? 0 : (radius * (end > 0 ? taper : 1) + inset);
        for (let i = 0; i <= sides; i++) {
          const angle = turn + i / sides * TAU, k = i % sides, worn = flutes && k % 2 ? 0.92 : 1, hollow = shade * (flutes && flat && !hub ? (buried ? 0.12 : 0.42) : worn < 1 && !flat ? 0.5 : 1);
          p.set(Math.cos(angle) * r * worn * (end > 0 ? chip[k] : 1), end * height / 2 + lift, Math.sin(angle) * r * worn * (end > 0 ? chip[k] : 1)).applyMatrix4(matrix);
          // The lip of a buried joint is lit like the shaft around it; facing up, it would catch the sun as a bright line.
          const level = flat && !buried;
          n.set(level ? 0 : Math.cos(angle), level ? flat : 0, level ? 0 : Math.sin(angle)).transformDirection(matrix);
          position.push(p.x, p.y, p.z);
          normal.push(n.x, n.y, n.z);
          seat.push(matrix.elements[12], matrix.elements[13], matrix.elements[14]);
          uv.push(flat ? Math.cos(angle) * r / STONE_REPEAT + u0 : i / sides * Math.max(1, Math.round(radius * TAU / STONE_REPEAT)), flat ? Math.sin(angle) * r / STONE_REPEAT + u0 : end * height / 2 / STONE_REPEAT + u0);
          color.push(hollow, hollow, hollow);
        }
      });
      const wide = sides + 1;
      for (let ring = 0; ring < 5; ring++) for (let i = 0; i < sides; i++) {
        const a = first + ring * wide + i, b = a + wide;
        if (ring > 0) index.push(a, b, a + 1);
        if (ring < 4) index.push(a + 1, b, b + 1);
      }
    },
    geometry() {
      const geometry = new THREE.BufferGeometry();
      for (const [name, array, size] of [["position", position, 3], ["normal", normal, 3], ["uv", uv, 2], ["color", color, 3], ["seat", seat, 3]]) {
        geometry.setAttribute(name, new THREE.Float32BufferAttribute(array, size));
      }
      geometry.setIndex(index);
      geometry.computeBoundingSphere();
      return geometry;
    },
  };
}

export const placed = (x, y, z, yaw = 0) => new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z);
const wobble = new THREE.Matrix4(), turnBy = new THREE.Euler();
export const local = (base, x, y, z, rx = 0, ry = 0, rz = 0) => base.clone().multiply(wobble.makeRotationFromEuler(turnBy.set(rx, ry, rz)).setPosition(x, y, z));

/** Half the width of a pointed opening at a height, or 0 above its tip. */
export function lancet(half, spring, y) {
  if (y <= spring) return half;
  const radius = half * 2, rise = y - spring;
  return rise >= radius ? 0 : Math.max(0, Math.sqrt(radius * radius - rise * rise) - half);
}

/**
 * One bay of a ruined wall: coursed stone around a pointed opening, a buttress outside and a shaft inside.
 * Local x runs along the wall and +z faces the room. `piers` says which ends have a buttress. `top(x)` is where the wall has broken off.
 */
export function buildBay(masonry, base, { width, depth = 0.95, foot = -6, top, opening = null, piers = [true, true] }) {
  const { rng } = masonry, half = width / 2, thick = 0.46;
  for (let y = foot, row = 0; ; row++) {
    const deep = y < -0.3, height = deep ? 0.86 : COURSE * (0.92 + rng.next() * 0.16), middle = y + height / 2;
    let any = false;
    const clear = opening && middle > opening.sill ? lancet(opening.half, opening.spring, middle) : 0;
    const gap = clear > 0 ? clear + (middle > opening.spring - 0.1 ? thick * 0.8 : 0) : 0;
    for (const [from, to] of gap ? [[-half, -gap], [gap, half]] : [[-half, half]]) {
      let x = from - (row % 2 ? 0 : (deep ? 0.6 : 0.36)) * (gap && from === gap ? 0 : 1);
      while (x < to - 0.05) {
        const length = (deep ? 1.15 : 0.74) * (0.8 + rng.next() * 0.62), a = Math.max(from, x), b = to - (x + length) < 0.22 ? to : Math.min(to, x + length);
        x = b === to ? to : x + length;
        if (b - a < 0.08) continue;
        const cx = (a + b) / 2, limit = top(cx);
        if (middle > limit) continue;
        any = true;
        const loose = middle > limit - 0.7 ? 1 : 0.16, band = Math.abs(middle - 0.85) < 0.3 || (opening && Math.abs(middle - opening.spring) < 0.29);
        const out = band ? 0.16 : (rng.next() - 0.5) * 0.05;
        masonry.block(local(base, cx + (rng.next() - 0.5) * 0.05 * loose, middle, (rng.next() - 0.5) * 0.16 * loose, 0, (rng.next() - 0.5) * 0.14 * loose, (rng.next() - 0.5) * 0.07 * loose),
          [b - a - 0.012, height - 0.012, depth + out], { tone: band ? 1.1 : deep ? 0.8 : 1, wear: loose === 1 ? 0.075 : 0.045 });
      }
    }
    y += height;
    if ((!any && y > 0.5) || y > 40) break;
  }
  if (opening) {
    const radius = opening.half * 2 + thick / 2, tip = Math.acos(opening.half / (opening.half * 2)), steps = Math.max(4, Math.round(tip * radius / 0.44));
    for (const side of [-1, 1]) for (let i = 0; i < steps; i++) {
      const angle = (i + 0.5) / steps * tip, x = side * (Math.cos(angle) * radius - opening.half), y = opening.spring + Math.sin(angle) * radius;
      if (y > top(x) - 0.1) continue;
      masonry.block(local(base, x, y, 0, 0, 0, side * angle), [thick, tip * radius / steps - 0.014, depth + 0.14], { tone: 1.12 });
    }
  }
  for (const side of [-1, 1]) {
    if (!piers[(side + 1) / 2]) continue;
    const x = side * (half - 0.5), limit = top(x) - 0.4;
    buildPier(masonry, local(base, x, 0, -depth / 2 + 0.06), { foot, height: limit });
    for (let y = 0; y < Math.min(limit, 5.4); y += 0.74) {
      const wide = y === 0 || y > 4.4 ? 0.62 : 0.42;
      masonry.block(local(base, x, y + 0.37, depth / 2 + wide / 2 - 0.06), [wide, 0.726, wide], { tone: 1.06, wear: wide * 0.24 });
    }
  }
}

/**
 * A buttress running out along -z. Every course is several stones of uneven size with joints that never line up,
 * each step back is capped by a sloping stone, and the head has crumbled.
 */
export function buildPier(masonry, base, { foot = -6, height, wide = 1.05, reach = 1.6, step = 2.1 }) {
  const { rng } = masonry;
  let stage = -1;
  for (let y = foot, row = 0; y < height; row++) {
    const deep = y < -0.3, rise = deep ? 0.74 + rng.next() * 0.2 : 0.38 + rng.next() * 0.26, at = Math.floor(Math.max(0, y) / step);
    const out = Math.max(0.6, reach - at * 0.4 + (deep ? 0.16 : 0)), ruined = y + rise > height - 0.9;
    if (at !== stage && stage >= 0 && out > 0.6) masonry.block(local(base, 0, y + 0.02, -out - 0.16, 0.62), [wide + 0.12, 0.16, 0.56], { tone: 1.08, wear: 0.05 });
    stage = at;
    for (let from = 0, part = 0; from < out - 0.05; part++) {
      let long = (part === 0 && row % 2 ? 0.34 : 0.56) * (0.8 + rng.next() * 0.5);
      if (out - from - long < 0.26) long = out - from;
      const split = (part + row) % 2 ? 0.5 : 0.36 + rng.next() * 0.28, whole = rng.chance(0.3);
      for (const [a, b] of whole ? [[0, 1]] : [[0, split], [split, 1]]) {
        if (ruined && rng.chance(0.45)) continue;
        masonry.block(local(base, ((a + b) / 2 - 0.5) * wide + (rng.next() - 0.5) * 0.05, y + rise / 2, -from - long / 2 + (rng.next() - 0.5) * 0.05, 0, (rng.next() - 0.5) * (ruined ? 0.3 : 0.07), (rng.next() - 0.5) * (ruined ? 0.14 : 0.02)),
          [(b - a) * wide - 0.012, rise - 0.012, long - 0.012 + (from + long >= out ? rng.next() * 0.1 : 0)], { tone: deep ? 0.8 : 0.96, wear: ruined ? 0.08 : 0.055 });
      }
      from += long;
    }
    y += rise;
  }
}

/** A square tower with tall slits and a shattered crown, drawn with fewer, larger stones because mist always stands before it. */
export function buildTower(masonry, base, { half = 2.6, foot, height, broken = 3 }) {
  const { rng } = masonry, lean = rng.next() * TAU;
  for (let y = foot, row = 0; y < height; y += 1.15, row++) {
    for (let side = 0; side < 4; side++) {
      const angle = side * Math.PI / 2, face = base.clone().multiply(new THREE.Matrix4().makeRotationY(angle));
      for (let i = 0; i < 4; i++) {
        const span = half * 2 / 4, x = -half + (i + 0.5) * span + (row % 2 ? 0.16 : -0.16);
        const world = angle + Math.atan2(x, half), limit = height - broken * (0.5 + 0.5 * Math.cos(world - lean)) - rng.next() * 1.3;
        if (y > limit || (Math.abs(x) < span * 0.7 && row % 9 > 4 && i === 1)) continue;
        masonry.block(local(face, x, y + 0.575, half - 0.45, 0, (rng.next() - 0.5) * 0.02), [span - 0.03, 1.13, 0.95], { tone: 0.92, wear: 0.07 });
      }
      if (y < height - broken * 1.2) masonry.block(local(face, half, y + 0.575, half), [1.25 - (y - foot) / (height - foot) * 0.4, 1.14, 1.25], { tone: 0.95, wear: 0.08 });
    }
  }
}

/** A viaduct on tall piers. `spans` says which arches still stand. */
export function buildViaduct(masonry, base, { span = 7, spans, deck, foot }) {
  const { rng } = masonry, count = spans.length, spring = deck - span * 0.62;
  const pier = (x, top) => {
    for (let y = foot; y < top; y += 1.3) {
      const wide = 2.1 + (spring - Math.min(y, spring)) * 0.035;
      for (const side of [-1, 1]) masonry.block(local(base, x + side * wide / 4, y + 0.65, 0, 0, (rng.next() - 0.5) * 0.03), [wide / 2 - 0.02, 1.28, 2.6], { tone: 0.92, wear: 0.08 });
    }
  };
  for (let i = 0; i <= count; i++) {
    const x = (i - count / 2) * span, left = spans[i - 1], right = spans[i];
    pier(x, left || right ? spring + 0.4 : spring - 1.5 - rng.next() * 5);
    if (!right) continue;
    const half = (span - 2) / 2, middle = x + span / 2, steps = 9;
    for (let k = 0; k < steps; k++) {
      const angle = (k + 0.5) / steps * Math.PI, r = half + 0.35;
      masonry.block(local(base, middle + Math.cos(angle) * r, spring + Math.sin(angle) * r, 0, 0, 0, angle), [0.75, Math.PI * r / steps - 0.03, 2.4], { tone: 1.02, wear: 0.07 });
    }
    for (let k = 0; k < 6; k++) {
      const at = middle + (k - 2.5) * span / 6;
      for (let y = spring + 0.7; y < deck; y += 0.95) {
        if (Math.hypot(at - middle, y - spring) < half + 0.75) continue;
        masonry.block(local(base, at, y + 0.4, 0, 0, (rng.next() - 0.5) * 0.02), [span / 6 - 0.02, 0.93, 2.3], { tone: 0.94, wear: 0.07 });
      }
      masonry.block(local(base, at, deck + 0.25, 0, 0, 0, (rng.next() - 0.5) * 0.02), [span / 6 - 0.02, 0.5, 3], { tone: 1.05, wear: 0.07 });
      for (const side of [-1, 1]) if (rng.chance(0.62)) masonry.block(local(base, at, deck + 0.85, side * 1.3), [span / 6 - 0.1, 0.75, 0.4], { tone: 1 });
    }
  }
}

/** Rubble footing under anything that stands on the slope towards the drop. */
function footing(masonry, base, wide, deep, foot) {
  const { rng } = masonry;
  for (let y = foot; y < -0.05; y += 0.8) for (const side of [-1, 1]) {
    const split = 0.44 + rng.next() * 0.12, w = side < 0 ? split : 1 - split;
    masonry.block(local(base, side * (0.5 - w / 2) * wide, Math.min(y + 0.4, -0.42), 0, 0, (rng.next() - 0.5) * 0.05), [w * wide, 0.8, deep], { tone: 0.8, wear: 0.07 });
  }
}

/** A great column of stacked drums on a square base. `whole` ones keep their capital; the rest end in a cracked drum. */
export function buildColumn(masonry, base, { radius = 0.62, height, whole = false, foot = -6 }) {
  const { rng } = masonry, base2 = radius * 2.75;
  footing(masonry, base, base2, base2, foot);
  masonry.block(local(base, 0, 0.17, 0), [base2, 0.36, base2], { tone: 1.04, wear: 0.07 });
  masonry.drum(local(base, 0, 0.47, 0), radius * 1.22, 0.24, { tone: 1.06 });
  const end = whole ? height - 0.72 : height, turn = rng.next() * TAU;
  let y = 0.59, slip = 0;
  while (y < end - 0.12) {
    const drum = Math.min(end - y, 0.72 + rng.next() * 0.3), last = !whole && y + drum >= end - 0.12, t = y / 11;
    slip += (rng.next() - 0.5) * 0.02;
    masonry.drum(local(base, slip, y + drum / 2, slip * 0.6, last ? (rng.next() - 0.5) * 0.34 : 0, 0, last ? (rng.next() - 0.5) * 0.34 : 0), radius * (1 - t * 0.14), drum - 0.012, { flutes: 13, taper: 0.988, turn, buried: !last });
    y += drum;
  }
  if (!whole) return;
  masonry.drum(local(base, 0, height - 0.55, 0), radius * 0.92, 0.36, { tone: 1.06, taper: 1.45 });
  masonry.block(local(base, 0, height - 0.18, 0), [radius * 2.7, 0.36, radius * 2.7], { tone: 1.08, wear: 0.06 });
}

/** The stone beam between two standing columns, `length` along x, with its underside at y = 0. */
export function buildLintel(masonry, base, { length, snapped = false }) {
  const { rng } = masonry;
  for (const [y, height, depth] of [[0, 0.62, 1.05], [0.62, 0.42, 1.0], [1.04, 0.3, 1.42]]) {
    const parts = y ? 5 : 3;
    for (let i = 0; i < parts; i++) {
      if ((snapped && i > parts * 0.55 + y) || (y > 1 && rng.chance(0.4)) || (y === 0.62 && rng.chance(0.14))) continue;
      masonry.block(local(base, (i + 0.5) / parts * length - length / 2, y + height / 2, (rng.next() - 0.5) * 0.06, 0, (rng.next() - 0.5) * 0.03, snapped ? -0.05 : (rng.next() - 0.5) * 0.02), [length / parts - 0.02, height - 0.015, depth], { tone: y > 1 ? 1.1 : 1, wear: 0.06 });
    }
  }
}

/** The empty seat of a king who was four times a man's height, on a stepped dais. +z faces the hall. */
export function buildThrone(masonry, base, { foot = -7 } = {}) {
  const { rng } = masonry;
  footing(masonry, base, 6.6, 5.6, foot);
  for (let step = 0; step < 3; step++) {
    const wide = 7 - step * 0.95, deep = 6 - step * 0.95, stones = 6;
    for (let i = 0; i < stones; i++) for (const row of [0, 1, 2]) {
      if (row === 2 && rng.chance(0.08)) continue;
      masonry.block(local(base, (i + 0.5) / stones * wide - wide / 2, step * 0.44 + 0.2, (row - 1) * deep / 3, 0, (rng.next() - 0.5) * 0.03), [wide / stones - 0.02, 0.46, deep / 3 - 0.02], { tone: 0.96 + step * 0.05, wear: 0.06 });
    }
  }
  const floor = 1.3, stone = (x, y, z, size, options) => masonry.block(local(base, x + (rng.next() - 0.5) * 0.03, floor + y, z, 0, (rng.next() - 0.5) * 0.025, (rng.next() - 0.5) * 0.02), size, { wear: 0.07, ...options });
  for (const y of [0.34, 1.02]) for (const x of [-0.72, 0.72]) stone(x, y, 0.1, [1.42, 0.67, 2.1], { tone: 0.94 });
  stone(0, 1.46, 0.2, [3, 0.24, 2.4], { tone: 1.12 });
  for (const side of [-1, 1]) {
    for (const [y, z, long] of [[0.45, 0.2, 2.3], [1.35, 0.15, 2.2], [2.1, 0.1, 2.1]]) stone(side * 1.78, y, z, [0.72, 0.86, long]);
    stone(side * 1.78, 2.66, 0.2, [0.92, 0.28, 2.6], { tone: 1.12 });
    stone(side * 1.78, 3.02, 1.12, [0.7, 0.5, 0.6], { tone: 1.05 });
  }
  // The back rises in courses and narrows to three spires, one of them gone.
  for (let y = 0, row = 0; y < 7.6; y += 0.72, row++) {
    const wide = 3.9 - Math.max(0, y - 4.6) * 0.42, parts = row % 2 ? 4 : 3;
    for (let i = 0; i < parts; i++) {
      const x = ((i + 0.5) / parts - 0.5) * wide;
      if (y > 6.2 && x > 0.6) continue;
      stone(x, y + 0.36, -1.35, [wide / parts - 0.015, 0.705, 0.95 + (row % 4 === 3 ? 0.18 : 0)], { tone: row % 4 === 3 ? 1.1 : 0.98 });
    }
  }
  for (const [x, from, to] of [[-1.55, 5.4, 10.2], [-0.1, 7.6, 11.6], [1.55, 5.4, 6.6]]) for (let y = from; y < to; y += 0.8) {
    const thin = 0.66 * (1 - Math.max(0, y - from) / (to - from + 1.2) * 0.72);
    stone(x, y + 0.4, -1.35, [thin, 0.79, thin], { tone: 1.06 });
  }
}

/**
 * One rib of a fallen dome. It rises from the rim and curves inwards over `lean` metres before it breaks off.
 * +z faces the room.
 */
export function buildRib(masonry, base, { reach = 1, radius = 11, foot = -6, wide = 1.15, pier = Infinity }) {
  const { rng } = masonry, steps = Math.max(1, Math.round(reach * radius / 0.56));
  footing(masonry, base, 2.3, 2.5, foot);
  buildPier(masonry, local(base, 0, 0, -0.75), { foot, height: Math.min(pier, 2.6 + reach * 2.2), wide: 1.5, reach: 1.5, step: 1.5 });
  for (const y of [0.32, 0.94]) for (const side of [-1, 1]) masonry.block(local(base, side * 0.5, y, 0), [0.98, 0.62, 1.7 - y * 0.2], { tone: 1.05, wear: 0.07 });
  for (let i = 0; i < steps; i++) {
    const angle = (i + 0.5) / steps * reach, loose = i > steps - 3 ? 1 : 0.15, z = radius - Math.cos(angle) * radius, y = 1.25 + Math.sin(angle) * radius;
    const deep = 1.5 - angle * 0.42;
    const across = i % 2 ? 0.02 + rng.next() * 0.2 : -0.02 - rng.next() * 0.2, through = (i % 2 ? 0.1 : -0.1) + (rng.next() - 0.5) * 0.12;
    for (const [from, to] of [[-0.5, across], [across, 0.5]]) for (const [near, far] of [[-0.5, through], [through, 0.5]]) {
      if (loose === 1 && rng.chance(0.35)) continue;
      const middle = (near + far) / 2 * deep;
      masonry.block(local(base, (from + to) / 2 * wide, y - Math.sin(angle) * middle, z + Math.cos(angle) * middle, angle + (rng.next() - 0.5) * 0.12 * loose, 0, (rng.next() - 0.5) * 0.1 * loose), [(to - from) * wide - 0.015, reach * radius / steps - 0.015, (far - near) * deep - 0.012], { tone: i % 5 === 4 ? 1.12 : 1, wear: loose === 1 ? 0.08 : 0.05 });
    }
    // A raised spine along the inner face catches the light and tells a rib from a wall.
    if (i % 5 !== 4) masonry.block(local(base, 0, y - Math.sin(angle) * deep / 2, z + Math.cos(angle) * deep / 2, angle), [0.36, reach * radius / steps - 0.03, 0.26], { tone: 1.12 });
  }
}

/** A stretch of the dome's ring beam between two ribs. */
export function buildRing(masonry, base, { length }) {
  const { rng } = masonry, parts = Math.max(3, Math.round(length / 0.9)), lost = rng.int(0, parts);
  for (let i = 0; i < parts; i++) if (i !== lost) masonry.block(local(base, (i + 0.5) / parts * length - length / 2, 0, 0, (rng.next() - 0.5) * 0.06), [length / parts - 0.015, 0.62, 0.85], { tone: 1.06, wear: 0.07 });
}

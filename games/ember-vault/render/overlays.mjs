import * as THREE from "../vendor/three/three.module.js";
import { AFTERBURN, ENEMY_ATTACKS } from "../attacks.mjs";
import { TILE_IDS } from "../../../template/src/procgen/index.js";
import { overheadHeight, windupState } from "../visuals.mjs";
import { TILE_SIZE } from "../zone.mjs";
import { NOISE, SLABS } from "./materials.mjs";

const flat = (color, extra = {}) => new THREE.MeshBasicMaterial({ name: "overhead", color, transparent: true, depthWrite: false, depthTest: false, fog: false, ...extra });

const EDGE = 0.42, ROUND = 72;

function arc(radius, from, to, steps, [x, z] = [0, 0]) {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const angle = from + (to - from) * i / steps;
    return [x + Math.sin(angle) * radius, z + Math.cos(angle) * radius];
  });
}

/** A straight side in short steps, so that a border can stop where it runs into another piece. */
const stepped = (loop, step = 0.1) => loop.flatMap(([x, z], i) => {
  const [nx, nz] = loop[(i + 1) % loop.length], count = Math.ceil(Math.hypot(nx - x, nz - z) / step);
  return Array.from({ length: count }, (_, k) => [x + (nx - x) * k / count, z + (nz - z) * k / count]);
});

/**
 * Splits an attack shape into pieces: `loops` are its borders, `triangles` have corners as [x, z, share of the way to
 * the edge], and `holds` tells whether a point lies inside a piece that others may cross.
 */
function pieces(shape) {
  const fan = (tip, rim) => rim.slice(1).flatMap((point, i) => [[...tip, 0], [...rim[i], 1], [...point, 1]]);
  if (shape.type === "circle") return (shape.points ?? [[0, 0]]).map((point) => {
    const rim = arc(shape.radius, 0, Math.PI * 2, ROUND, point);
    return { triangles: fan(point, rim), loops: [rim.slice(1)], holds: (x, z) => Math.hypot(x - point[0], z - point[1]) < shape.radius - 1e-3 };
  });
  if (shape.type === "cone") {
    const rim = arc(shape.radius, -shape.angle / 2, shape.angle / 2, ROUND);
    return [{ triangles: fan([0, 0], rim), loops: [[[0, 0], ...rim]] }];
  }
  if (shape.type === "ring") {
    const near = arc(shape.inner, 0, Math.PI * 2, ROUND), far = arc(shape.outer, 0, Math.PI * 2, ROUND);
    return [{ loops: [far.slice(1), near.slice(1).reverse()], triangles: far.slice(1).flatMap((point, i) => [
      [...near[i], 0], [...far[i], 1], [...point, 1], [...near[i], 0], [...point, 1], [...near[i + 1], 0]]) }];
  }
  return (shape.turns ?? [0]).map((turn) => {
    const c = Math.cos(turn), s = Math.sin(turn), half = shape.width / 2;
    const at = (x, z) => [x * c + z * s, z * c - x * s];
    const [a, b, d, e] = [at(-half, 0), at(-half, shape.length), at(half, shape.length), at(half, 0)];
    const holds = (x, z) => Math.abs(x * c - z * s) < half - 1e-3 && x * s + z * c > 1e-3 && x * s + z * c < shape.length - 1e-3;
    // How far a point lies beyond each side.
    const sides = [([x, z]) => x * c - z * s - half, ([x, z]) => z * s - x * c - half, ([x, z]) => -x * s - z * c, ([x, z]) => x * s + z * c - shape.length];
    return { holds, sides, loops: [shape.turns?.length > 1 ? stepped([a, b, d, e]) : [a, b, d, e]], triangles: [[...a, 0], [...b, 1], [...d, 1], [...a, 0], [...d, 1], [...e, 0]] };
  });
}

/** What is left of triangles outside a piece with straight `sides`, so that ground under crossing lines is lit once. */
function outside(triangles, sides) {
  const left = [];
  for (let i = 0; i < triangles.length; i += 3) {
    let inner = triangles.slice(i, i + 3);
    for (const beyond of sides) {
      const outer = [], rest = [];
      for (const [j, point] of inner.entries()) {
        const next = inner[(j + 1) % inner.length], a = beyond(point), b = beyond(next);
        (a > 0 ? outer : rest).push(point);
        if (a > 0 === b > 0) continue;
        const cut = point.map((value, k) => value + (next[k] - value) * a / (a - b));
        outer.push(cut);
        rest.push(cut);
      }
      for (let k = 2; k < outer.length; k++) {
        const [[x, z], [bx, bz], [cx, cz]] = [outer[0], outer[k - 1], outer[k]];
        if (Math.abs((bx - x) * (cz - z) - (cx - x) * (bz - z)) > 1e-6) left.push(outer[0], outer[k - 1], outer[k]);
      }
      inner = rest;
      if (inner.length < 3) break;
    }
  }
  return left;
}

/**
 * A border strip just inside a loop, as [x, z, share of the way along the loop, share of the way across the strip].
 * Loops run clockwise seen from above, holes the other way.
 */
function border(loop) {
  const inner = loop.map(([x, z], i) => {
    const [px, pz] = loop.at(i - 1), [nx, nz] = loop[(i + 1) % loop.length];
    const a = Math.hypot(x - px, z - pz), b = Math.hypot(nx - x, nz - z);
    const ax = (z - pz) / a, az = (px - x) / a, bx = (nz - z) / b, bz = (x - nx) / b, scale = EDGE / (1 + ax * bx + az * bz);
    return [x + (ax + bx) * scale, z + (az + bz) * scale];
  });
  const along = [0];
  for (const [i, [x, z]] of loop.entries()) {
    const [nx, nz] = loop[(i + 1) % loop.length];
    along.push(along[i] + Math.hypot(nx - x, nz - z));
  }
  return loop.flatMap((point, i) => {
    const j = (i + 1) % loop.length, from = along[i] / along.at(-1), to = along[i + 1] / along.at(-1);
    return [[...point, from, 0], [...loop[j], to, 0], [...inner[j], to, 1], [...point, from, 0], [...inner[j], to, 1], [...inner[i], from, 1]];
  });
}

/** Ground geometry for an attack shape, facing +z like the shape itself. Its outline is exactly the area that is hit. */
export function warningGeometry(shape) {
  const parts = pieces(shape), area = new THREE.BufferGeometry(), edge = new THREE.BufferGeometry();
  const triangles = parts.flatMap((part, i) => parts.slice(0, i).reduce((own, { sides }) => sides ? outside(own, sides) : own, part.triangles)), others = (part) => parts.filter((other) => other !== part && other.holds);
  // Where lines cross, only the outline of them all is drawn, so the safe gaps between them are not lost among borders.
  const strips = parts.flatMap((part) => part.loops.flatMap((loop) => {
    const strip = border(loop), rest = others(part);
    return rest.length ? strip.filter((_, i) => {
      const [ax, az] = strip[i - i % 6], [bx, bz] = strip[i - i % 6 + 1];
      return !rest.some(({ holds }) => holds((ax + bx) / 2, (az + bz) / 2));
    }) : strip;
  }));
  area.setAttribute("position", new THREE.Float32BufferAttribute(triangles.flatMap(([x, z]) => [x, 0, z]), 3));
  area.setAttribute("share", new THREE.Float32BufferAttribute(triangles.map(([, , share]) => share), 1));
  edge.setAttribute("position", new THREE.Float32BufferAttribute(strips.flatMap(([x, z]) => [x, 0, z]), 3));
  edge.setAttribute("strip", new THREE.Float32BufferAttribute(strips.flatMap(([, , along, across]) => [along, across]), 2));
  area.userData.size = triangles.reduce((sum, [x, z], i) => {
    if (i % 3) return sum;
    const [[bx, bz], [cx, cz]] = [triangles[i + 1], triangles[i + 2]];
    return sum + Math.abs((bx - x) * (cz - z) - (bz - z) * (cx - x)) / 2;
  }, 0);
  return { area, edge };
}

/** Black-body heat from 0 (cold) through dull red and orange to 1 (yellow-hot). */
export const HEAT = /* glsl */`vec3 heatOf(float t) { t = clamp(t, 0.0, 1.25); return vec3(2.1 * t, 0.95 * pow(t, 2.7), 0.26 * pow(t, 5.0)); }`;

/**
 * The glow in post.mjs starts at a luminance of 1.1 and spreads over the figures standing in a warning, which turns
 * them pale just when they matter most. All warning light therefore stays below it.
 */
const WARNING_LIGHT = { edge: 1.05, area: 0.72 };
const DIM = /* glsl */`vec3 dimmed(vec3 light, float most) { return light * min(1.0, most / max(dot(light, vec3(0.2126, 0.7152, 0.0722)), 0.001)); }`;

/**
 * Ends a shader whose colour is light already weighted by its alpha. Without post-processing, colours are blended after
 * conversion for the screen, where faint light would come out far too bright, so there the weight is applied last.
 * Strong light also covers more of the stone there, or it would bleach to the colour of pale paving.
 */
export const WEIGHTED = /* glsl */`
    #ifdef TONE_MAPPING
      gl_FragColor.a = max(gl_FragColor.a, min(0.95, gl_FragColor.a + 0.55 * dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722))));
    #endif
    gl_FragColor.rgb /= max(gl_FragColor.a, 0.001);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    gl_FragColor.rgb *= gl_FragColor.a;`;

/**
 * Finds the gaps in the paving, so that heat rises through the stones that are really there: the arena's slabs, and
 * the paving texture everywhere else, scattered as `loose` in materials.mjs does it. Gives how deep in a gap a point
 * is, and how close to one.
 */
const PAVING = /* glsl */`${SLABS} uniform sampler2D uPaving; uniform float uLoose;
vec2 gapsAt(vec2 p) {
  vec2 uv = vec2(p.x, -p.y) / 3.7, dx = dFdx(uv), dy = dFdy(uv);
  float k = noise2(uv * 0.55 + 5.0) * 9.0, blend = smoothstep(0.32, 0.68, fract(k));
  vec2 a = uv + sin(vec2(3.0, 7.0) * floor(k)) * uLoose, b = uv + sin(vec2(3.0, 7.0) * (floor(k) + 1.0)) * uLoose;
  float height = mix(textureGrad(uPaving, a, dx, dy).b, textureGrad(uPaving, b, dx, dy).b, blend);
  float around = mix(textureLod(uPaving, a, 6.0).b, textureLod(uPaving, b, 6.0).b, blend);
  vec2 gaps = vec2(1.0 - smoothstep(-0.13, -0.035, height - around), 1.0 - smoothstep(-0.1, 0.06, height - around));
  if (uArena.z > 0.0 && (distance(p, uArena.xy) < uArena.z || uTheme >= 2.0)) {
    Slab s = slabAt(p);
    vec2 slabs = vec2(max(1.0 - smoothstep(0.0, 0.055, s.within), 1.0 - smoothstep(0.004, 0.03, s.crack)),
      max(1.0 - smoothstep(0.0, 0.3, s.within), 1.0 - smoothstep(0.0, 0.12, s.crack)));
    gaps = mix(gaps, slabs * (1.0 - s.gone), s.laid);
  }
  // Fine splits of its own, for bare earth and for stones too large to show a gap.
  vec2 bent = p + 0.35 * vec2(noise2(p * 1.7), noise2(p * 1.7 + 9.0));
  float split = abs(noise2(bent * 1.6) - 0.5) + abs(noise2(p * 7.0) - 0.5) * 0.05;
  return max(gaps, vec2(0.8 * (1.0 - smoothstep(0.008, 0.034, split)), 0.7 * (1.0 - smoothstep(0.0, 0.12, split))));
}`;

/** 1 on ground an actor can reach, 0 inside walls and over the drop, smoothed between tiles as `floorField` does it. */
const FLOOR = /* glsl */`uniform sampler2D uFloor; uniform vec2 uTiles;
float floorAt(vec2 p) { vec2 at = p / ${TILE_SIZE.toFixed(1)}, part = fract(at); return smoothstep(0.28, 0.42, texture2D(uFloor, (floor(at) + part * part * (3.0 - 2.0 * part) + 0.5) / uTiles).r); }`;

/** Square metres up to which a warning burns at full strength. A larger one gives off no more light in all. */
const FULL_HEAT = 60;

export const GROUND = { transparent: true, depthWrite: false, side: THREE.DoubleSide,
  // Heat adds light, alpha only takes light away, so the stone's own detail stays visible in the scorched part.
  blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };

/**
 * The stone chars and heat rises through its gaps. They only smoulder until the cue to dodge, then they ignite. The
 * burning part spreads out from the attacker and reaches the border at the moment of the hit. `uWait` holds back a
 * warning that lands after another one, until its own cue. Below 1, `uQuiet` lets only patches of a large area burn, and
 * those less hotly, while the rest glows dull red.
 */
const areaMaterial = (ground) => new THREE.ShaderMaterial({ ...GROUND, name: "warning_area",
  uniforms: { ...ground, uFill: { value: 0 }, uNear: { value: 0 }, uCued: { value: 0 }, uFlash: { value: 0 }, uTime: { value: 0 }, uCalm: { value: 0 }, uWait: { value: 0 }, uQuiet: { value: 1 } },
  vertexShader: "attribute float share; varying float vShare; varying vec2 vGround; void main() { vShare = share; vGround = (modelMatrix * vec4(position, 1.0)).xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
  fragmentShader: `uniform float uFill, uNear, uCued, uFlash, uTime, uCalm, uWait, uQuiet; varying float vShare; varying vec2 vGround; ${NOISE} ${HEAT} ${DIM} ${PAVING} ${FLOOR} void main() {
    float ground = floorAt(vGround);
    if (ground <= 0.0) discard;
    float ragged = vShare + (noise2(vGround * 2.6) - 0.5) * 0.07 * (1.0 - uFill);
    float reached = 1.0 - smoothstep(uFill - 0.02, uFill + 0.02, ragged), front = reached * smoothstep(uFill - 0.16, uFill, ragged);
    vec2 gaps = gapsAt(vGround);
    float soot = noise2(vGround * 1.3) * 0.6 + noise2(vGround * 5.3 + 3.0) * 0.4;
    float stir = 0.72 + 0.28 * sin(uTime * 4.0 + noise2(vGround * 1.1) * 9.0) * noise2(vGround * 3.1 - uTime * 0.6);
    // Ground the heat has not reached yet stays darker, so of several warnings the fullest is the next to land.
    float early = mix(0.62, 1.0, reached) * (1.0 - 0.35 * uWait);
    float seam = mix((0.27 + 0.13 * uNear) * early, mix(0.5, 0.82, reached) + 0.16 * front, uCued) * stir + 0.2 * uFlash;
    float warm = mix((0.1 + 0.03 * uNear) * early * early, mix(0.13, 0.2, reached) + 0.14 * front, uCued) * (1.0 - 0.25 * uCalm);
    float patchy = noise2(vGround * 0.5 + 20.0) * 0.7 + noise2(vGround * 1.3 + 7.0) * 0.3, share = sqrt(uQuiet);
    float burning = max(smoothstep(0.0, 0.1, patchy - mix(0.78, 0.3, share)), smoothstep(0.85, 1.0, uQuiet));
    seam *= mix(0.2, mix(0.72, 1.0, share), burning);
    warm *= mix(0.3, 1.0, uQuiet) * mix(0.6, 1.0, burning);
    vec3 light = heatOf(seam) * gaps.x + vec3(1.0, 0.115, 0.022) * warm * (0.45 + 0.5 * soot + 1.1 * gaps.y);
    light = dimmed(light + vec3(1.5, 0.6, 0.17) * uFlash * (0.5 + 0.5 * gaps.y), ${WARNING_LIGHT.area});
    float charred = mix(0.4 + 0.1 * uNear, 0.6, uCued) * (1.0 - 0.2 * uCalm) * (0.7 + 0.6 * soot);
    gl_FragColor = vec4(light, clamp(max(charred, gaps.x * 0.9), 0.0, 0.95)) * ground;
    ${WEIGHTED}
  }` });

/**
 * A burning crack around the area. Its outer side is the exact edge of the hit; only the inner side is ragged, and
 * the stone behind it is charred black so the line stands out on sunlit and on shadowed ground.
 * The countdown to the cue: a hot seam runs both ways round the dim crack, at the same pace for every attack, and is
 * still a third open when the whole crack bursts wide and bright. `uCrowd` keeps ordinary enemies' borders thinner
 * and darker, as several often overlap.
 */
const edgeMaterial = (ground) => new THREE.ShaderMaterial({ ...GROUND, name: "warning_edge",
  uniforms: { uFloor: ground.uFloor, uTiles: ground.uTiles, uGap: { value: 1 }, uCued: { value: 0 }, uFlash: { value: 0 }, uCrowd: { value: 0 }, uWait: { value: 0 } },
  vertexShader: "attribute vec2 strip; varying vec2 vStrip; varying vec2 vGround; void main() { vStrip = strip; vGround = (modelMatrix * vec4(position, 1.0)).xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
  fragmentShader: `uniform float uGap, uCued, uFlash, uCrowd, uWait; varying vec2 vStrip; varying vec2 vGround; ${NOISE} ${HEAT} ${DIM} ${FLOOR} void main() {
    float ground = floorAt(vGround);
    if (ground <= 0.0) discard;
    float far = abs(vStrip.x * 2.0 - 1.0), run = 1.0 - uGap, seam = max(uCued, step(far, run)), tip = seam * (1.0 - uCued) * smoothstep(run - 0.07, run, far);
    float ragged = noise2(vGround * 3.3) * 0.6 + noise2(vGround * 10.0 + 4.0) * 0.4, inward = vStrip.y * ${EDGE.toFixed(2)};
    float width = mix(mix(0.045, 0.075, seam), mix(0.155, 0.09, uCrowd), uCued) * (0.6 + 0.8 * ragged);
    float core = 1.0 - smoothstep(width * 0.6, width, inward), spill = exp(-inward / mix(0.05, 0.11, uCued)) * (1.0 - smoothstep(0.6, 1.0, vStrip.y));
    float heat = mix(0.36, mix(0.66, mix(0.98, 0.84, uCrowd), uCued), seam) * (0.86 + 0.28 * ragged) + max(0.3 * tip, 0.18 * uFlash);
    heat *= 1.0 - 0.3 * uWait * (1.0 - uCued);
    float charred = 0.72 * (1.0 - smoothstep(0.35, 1.0, vStrip.y + (ragged - 0.5) * 0.5));
    // White-hot at the cue by its colour rather than by its brightness.
    vec3 line = mix(heatOf(heat), vec3(1.28, 1.02, 0.7), uCued * (1.0 - uCrowd) * (0.7 + 0.3 * uFlash));
    vec3 light = dimmed(line, ${WARNING_LIGHT.edge}) * core + heatOf(heat * 0.6) * spill * 0.4 * (1.0 - core);
    gl_FragColor = vec4(light, max(core, charred)) * ground;
    ${WEIGHTED}
  }` });

/** The hero's body and the "!" at size 1 with its dark outline, in metres. */
const HERO = { half: 0.6, height: 2.1, margin: 0.35 }, MARK = { half: 0.125, top: 0.3, bottom: 0.36 }, spot = new THREE.Vector3();

/**
 * How far a "!" drawn `up` metres above `root` moves sideways on screen to leave the hero uncovered. It slides along
 * at the height of its attacker's head, so it still belongs to the attacker. Keeps to `side` (-1 or 1) unless the
 * other one is clearly shorter, so it doesn't flicker between the two.
 */
function besideHero(root, up, size, hero, camera, side) {
  const view = camera.matrixWorldInverse;
  spot.copy(root).applyMatrix4(view);
  const depth = -spot.z, x = spot.x, y = spot.y + up, half = MARK.half * size;
  let left = Infinity, right = -Infinity, low = Infinity, high = -Infinity;
  for (const height of [0, HERO.height]) {
    spot.set(hero.x, height, hero.z).applyMatrix4(view);
    if (depth <= 0 || spot.z >= -0.1) return 0;
    // Everything as large as it looks at the mark's own distance.
    const scale = depth / -spot.z;
    left = Math.min(left, (spot.x - HERO.half) * scale);
    right = Math.max(right, (spot.x + HERO.half) * scale);
    low = Math.min(low, (spot.y - HERO.margin) * scale);
    high = Math.max(high, (spot.y + HERO.margin) * scale);
  }
  if (x + half <= left || x - half >= right) return 0;
  const near = 1 - THREE.MathUtils.smoothstep(Math.max(low - y - MARK.top * size, y - MARK.bottom * size - high), 0, 0.3);
  const over = right + half - x, under = left - half - x, lead = side * 0.25;
  return near * (over - lead < -under + lead ? over : under);
}

function floorMap(width, height, cells) {
  const map = new THREE.DataTexture(new Uint8Array(cells), width, height, THREE.RedFormat);
  Object.assign(map, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, unpackAlignment: 1, needsUpdate: true });
  return map;
}

/** Health bars, the glint over an attacker and the ground warnings. They draw after combat effects so nothing can cover them. */
export function createOverlays({ uArena = { value: new THREE.Vector4() }, uHall = { value: new THREE.Vector3(0, 0, 1) }, uTheme = { value: 0 } } = {}) {
  const ground = { uArena, uHall, uTheme, uPaving: { value: null }, uLoose: { value: 0 }, uFloor: { value: floorMap(1, 1, [255]) }, uTiles: { value: new THREE.Vector2(1, 1) } };
  const object = new THREE.Group(), entries = [], grounds = [], shapes = new Map(), sides = new Map();
  const bar = new THREE.PlaneGeometry(1, 1);
  const mark = new THREE.ShapeGeometry([
    new THREE.Shape([[-0.085, 0.24], [0.085, 0.24], [0.04, -0.1], [-0.04, -0.1]].map(([x, y]) => new THREE.Vector2(x, y))),
    new THREE.Shape([[0, -0.15], [0.065, -0.22], [0, -0.29], [-0.065, -0.22]].map(([x, y]) => new THREE.Vector2(x, y))),
  ]);
  const paints = {
    frame: flat("#0b0809", { opacity: 0.86 }), health: flat("#8f1d17"),
    mark: flat("#ffdc94"), shade: flat("#1c0a06", { opacity: 0.9 }),
  };
  const mesh = (geometry, paint, order, parent) => {
    const item = new THREE.Mesh(geometry, paints[paint]);
    item.renderOrder = order;
    parent.add(item);
    return item;
  };
  const make = () => {
    const root = new THREE.Group(), board = new THREE.Group(), warning = new THREE.Group();
    const entry = { root, board, warning,
      frame: mesh(bar, "frame", 34, board), health: mesh(bar, "health", 35, board) };
    mesh(mark, "shade", 36, warning).scale.set(1.45, 1.24, 1);
    mesh(mark, "mark", 37, warning);
    root.add(board, warning);
    object.add(root);
    entries.push(entry);
    return entry;
  };
  const makeGround = () => {
    const root = new THREE.Group(), area = new THREE.Mesh(undefined, areaMaterial(ground)), edge = new THREE.Mesh(undefined, edgeMaterial(ground));
    area.renderOrder = 30;
    edge.renderOrder = 31;
    root.add(area, edge);
    root.position.y = 0.06;
    object.add(root);
    grounds.push({ root, area, edge });
    return grounds.at(-1);
  };
  /** Drawn for every wind-up, whether or not its owner is on screen. */
  function drawGround(attacks, time, bossId) {
    let used = 0;
    // The next blow to land is drawn last, over the ones that still have time.
    const next = [];
    for (const [id, state] of attacks.entries()) {
      if (state.windup > 0) next.push({ id, state });
    }
    next.sort((a, b) => b.state.windup - a.state.windup);
    const first = next.at(-1)?.state.windup;
    for (const { id, state } of next) {
      const { fill, cueIn, cued, flash } = windupState(state);
      const boss = bossId === undefined ? state.boss : id === bossId;
      const { x, z, dx, dz, shape } = state.area, drawn = grounds[used++] ?? makeGround();
      if (!shapes.has(shape)) shapes.set(shape, warningGeometry(shape));
      const { area, edge } = shapes.get(shape);
      drawn.root.visible = true;
      drawn.root.position.x = x;
      drawn.root.position.z = z;
      drawn.root.rotation.y = Math.atan2(dx, dz);
      drawn.area.geometry = area;
      const { uniforms } = drawn.area.material, lines = drawn.edge.material.uniforms;
      uniforms.uFill.value = fill;
      uniforms.uTime.value = time;
      uniforms.uWait.value = lines.uWait.value = cued ? 0 : Math.min(1, (state.windup - first) / 0.4);
      uniforms.uQuiet.value = Math.min(1, FULL_HEAT / area.userData.size);
      const rank = used / (next.length + 1);
      drawn.area.renderOrder = 30 + rank;
      drawn.edge.renderOrder = 31 + rank;
      uniforms.uCued.value = lines.uCued.value = Number(cued);
      lines.uGap.value = 1 / 3 + 0.45 * Math.min(1, cueIn / 0.6);
      uniforms.uNear.value = 1 - lines.uGap.value;
      // The larger the area, the fainter its flash, so none of them lights up the whole screen.
      uniforms.uFlash.value = flash * (boss ? 0.48 : 0.25) * Math.min(1, Math.sqrt(12 / area.userData.size));
      lines.uFlash.value = flash * (boss ? 1 : 0.3);
      lines.uCrowd.value = uniforms.uCalm.value = boss ? 0 : 1;
      drawn.edge.geometry = edge;
    }
    for (let i = used; i < grounds.length; i++) grounds[i].root.visible = false;
  }
  return {
    object,
    /** Exercise the real warning materials and pooled meshes on the offscreen target.
     * Force submission even when the camera is looking away from the origin. */
    warm(draw) {
      const samples = [...ENEMY_ATTACKS.elite.attacks, AFTERBURN].map(attack => ({
        attack, windup: 0.1, area: { x: 0, z: 0, dx: 0, dz: 1, shape: attack.shape },
      }));
      drawGround(samples, 0);
      const entry = entries[0] ?? make();
      entry.root.visible = entry.board.visible = entry.warning.visible = true;
      const meshes = [];
      object.traverseVisible(node => {
        if (node.isMesh && node.frustumCulled) {
          meshes.push(node);
          node.frustumCulled = false;
        }
      });
      try { draw(); } finally {
        for (const mesh of meshes) mesh.frustumCulled = true;
        for (const { root } of entries) root.visible = false;
        for (const { root } of grounds) root.visible = false;
      }
    },
    /** Takes the paving texture the floor is drawn with. `loose` when the floor scatters it to hide its repeats. */
    setPaving(texture, loose) {
      ground.uPaving.value = texture;
      ground.uLoose.value = Number(loose);
    },
    /** Warnings stop where the zone's ground does: nobody can stand in a wall or over the drop. */
    setGround({ width, height, layers }) {
      ground.uFloor.value.dispose();
      ground.uFloor.value = floorMap(width, height, Array.from(layers[0].data, (tile) => tile === TILE_IDS.floor ? 255 : 0));
      ground.uTiles.value.set(width, height);
    },
    /** `hero` is where the hero is drawn, so that no "!" covers him. */
    update(enemies, camera, attacks = [], time = 0, hero = null, bossId = undefined) {
      drawGround(attacks, time, bossId);
      let used = 0;
      for (const { enemy, pose, attack } of enemies) {
        // A guardian's health is the bar at the top of the screen.
        const windup = windupState(attack), hurt = enemy.hp < enemy.maxHp && !enemy.boss;
        if (!windup.cued) sides.delete(enemy.id);
        if (enemy.hp <= 0 || (!windup.cued && !hurt)) continue;
        const entry = entries[used++] ?? make(), width = 0.95;
        entry.root.visible = true;
        entry.root.position.set(pose.x, overheadHeight(enemy), pose.z);
        entry.root.quaternion.copy(camera.quaternion);
        entry.board.visible = hurt;
        entry.frame.scale.set(width + 0.05, 0.1, 1);
        const share = Math.max(0.01, enemy.hp / enemy.maxHp);
        entry.health.scale.set(width * share, 0.055, 1);
        entry.health.position.x = -width * (1 - share) / 2;
        entry.warning.visible = windup.cued;
        if (!windup.cued) continue;
        // Above the bar on screen, whatever the camera's angle. It lands large and settles.
        const size = (enemy.boss ? 0.8 : 0.62) * (1 + windup.flash * (enemy.boss ? 0.7 : 0.35));
        const up = 0.16 + size * 0.35, aside = hero ? besideHero(entry.root.position, up, size, hero, camera, sides.get(enemy.id) ?? 0) : 0;
        if (aside) sides.set(enemy.id, Math.sign(aside));
        entry.warning.position.set(aside, up, 0);
        entry.warning.scale.setScalar(size);
      }
      for (let i = used; i < entries.length; i++) entries[i].root.visible = false;
    },
    dispose() {
      ground.uFloor.value.dispose();
      const areas = grounds.flatMap(({ area, edge }) => [area.material, edge.material]), geometries = [...shapes.values()].flatMap(Object.values);
      for (const item of [bar, mark, ...areas, ...geometries, ...Object.values(paints)]) item.dispose();
    },
  };
}

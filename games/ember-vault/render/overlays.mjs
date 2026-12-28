import * as THREE from "../vendor/three/three.module.js";
import { isOpen } from "../guard.mjs";
import { overheadHeight, windupState } from "../visuals.mjs";
import { NOISE, SLABS } from "./materials.mjs";

const flat = (color, extra = {}) => new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, depthTest: false, fog: false, ...extra });

const EDGE = 0.42, ROUND = 72;

function arc(radius, from, to, steps, [x, z] = [0, 0]) {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const angle = from + (to - from) * i / steps;
    return [x + Math.sin(angle) * radius, z + Math.cos(angle) * radius];
  });
}

/** Splits an attack shape into pieces: `loops` are its borders, `fans` triangles as [x, z, share of the way to the edge]. */
function pieces(shape) {
  const fan = (tip, rim) => rim.slice(1).flatMap((point, i) => [[...tip, 0], [...rim[i], 1], [...point, 1]]);
  if (shape.type === "circle") return (shape.points ?? [[0, 0]]).map((point) => {
    const rim = arc(shape.radius, 0, Math.PI * 2, ROUND, point);
    return { triangles: fan(point, rim), loops: [rim.slice(1)] };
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
    return { loops: [[a, b, d, e]], triangles: [[...a, 0], [...b, 1], [...d, 1], [...a, 0], [...d, 1], [...e, 0]] };
  });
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
  const triangles = parts.flatMap((part) => part.triangles), strips = parts.flatMap(({ loops }) => loops.flatMap(border));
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
const HEAT = /* glsl */`vec3 heatOf(float t) { t = clamp(t, 0.0, 1.25); return vec3(2.1 * t, 0.95 * pow(t, 2.7), 0.26 * pow(t, 5.0)); }`;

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
const WEIGHTED = /* glsl */`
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
  if (uArena.z > 0.0 && distance(p, uArena.xy) < uArena.z) {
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

const GROUND = { transparent: true, depthWrite: false, side: THREE.DoubleSide,
  // Heat adds light, alpha only takes light away, so the stone's own detail stays visible in the scorched part.
  blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };

/**
 * The stone chars and heat rises through its gaps. They only smoulder until the cue to dodge, then they ignite. The
 * burning part spreads out from the attacker and reaches the border at the moment of the hit.
 */
const areaMaterial = (ground) => new THREE.ShaderMaterial({ ...GROUND,
  uniforms: { ...ground, uFill: { value: 0 }, uNear: { value: 0 }, uCued: { value: 0 }, uFlash: { value: 0 }, uTime: { value: 0 }, uCalm: { value: 0 } },
  vertexShader: "attribute float share; varying float vShare; varying vec2 vGround; void main() { vShare = share; vGround = (modelMatrix * vec4(position, 1.0)).xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
  fragmentShader: `uniform float uFill, uNear, uCued, uFlash, uTime, uCalm; varying float vShare; varying vec2 vGround; ${NOISE} ${HEAT} ${DIM} ${PAVING} void main() {
    float ragged = vShare + (noise2(vGround * 2.6) - 0.5) * 0.07 * (1.0 - uFill);
    float reached = 1.0 - smoothstep(uFill - 0.02, uFill + 0.02, ragged), front = reached * smoothstep(uFill - 0.16, uFill, ragged);
    vec2 gaps = gapsAt(vGround);
    float soot = noise2(vGround * 1.3) * 0.6 + noise2(vGround * 5.3 + 3.0) * 0.4;
    float stir = 0.72 + 0.28 * sin(uTime * 4.0 + noise2(vGround * 1.1) * 9.0) * noise2(vGround * 3.1 - uTime * 0.6);
    float seam = mix(0.27 + 0.13 * uNear, mix(0.5, 0.82, reached) + 0.16 * front, uCued) * stir + 0.2 * uFlash;
    float warm = mix(0.1 + 0.03 * uNear, mix(0.13, 0.2, reached) + 0.14 * front, uCued) * (1.0 - 0.25 * uCalm);
    vec3 light = heatOf(seam) * gaps.x + vec3(1.0, 0.115, 0.022) * warm * (0.45 + 0.5 * soot + 1.1 * gaps.y);
    light = dimmed(light + vec3(1.5, 0.6, 0.17) * uFlash * (0.5 + 0.5 * gaps.y), ${WARNING_LIGHT.area});
    float charred = mix(0.4 + 0.1 * uNear, 0.6, uCued) * (1.0 - 0.2 * uCalm) * (0.7 + 0.6 * soot);
    gl_FragColor = vec4(light, clamp(max(charred, gaps.x * 0.9), 0.0, 0.95));
    ${WEIGHTED}
  }` });

/**
 * A burning crack around the area. Its outer side is the exact edge of the hit; only the inner side is ragged, and
 * the stone behind it is charred black so the line stands out on sunlit and on shadowed ground.
 * The countdown to the cue: a hot seam runs both ways round the dim crack, at the same pace for every attack, and is
 * still a third open when the whole crack bursts wide and bright. `uCrowd` keeps ordinary enemies' borders thinner
 * and darker, as several often overlap.
 */
const edgeMaterial = () => new THREE.ShaderMaterial({ ...GROUND,
  uniforms: { uGap: { value: 1 }, uCued: { value: 0 }, uFlash: { value: 0 }, uCrowd: { value: 0 } },
  vertexShader: "attribute vec2 strip; varying vec2 vStrip; varying vec2 vGround; void main() { vStrip = strip; vGround = (modelMatrix * vec4(position, 1.0)).xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
  fragmentShader: `uniform float uGap, uCued, uFlash, uCrowd; varying vec2 vStrip; varying vec2 vGround; ${NOISE} ${HEAT} ${DIM} void main() {
    float far = abs(vStrip.x * 2.0 - 1.0), run = 1.0 - uGap, seam = max(uCued, step(far, run)), tip = seam * (1.0 - uCued) * smoothstep(run - 0.07, run, far);
    float ragged = noise2(vGround * 3.3) * 0.6 + noise2(vGround * 10.0 + 4.0) * 0.4, inward = vStrip.y * ${EDGE.toFixed(2)};
    float width = mix(mix(0.045, 0.075, seam), mix(0.155, 0.09, uCrowd), uCued) * (0.6 + 0.8 * ragged);
    float core = 1.0 - smoothstep(width * 0.6, width, inward), spill = exp(-inward / mix(0.05, 0.11, uCued)) * (1.0 - smoothstep(0.6, 1.0, vStrip.y));
    float heat = mix(0.36, mix(0.66, mix(0.98, 0.84, uCrowd), uCued), seam) * (0.86 + 0.28 * ragged) + max(0.3 * tip, 0.18 * uFlash);
    float charred = 0.72 * (1.0 - smoothstep(0.35, 1.0, vStrip.y + (ragged - 0.5) * 0.5));
    // White-hot at the cue by its colour rather than by its brightness.
    vec3 line = mix(heatOf(heat), vec3(1.28, 1.02, 0.7), uCued * (1.0 - uCrowd) * (0.7 + 0.3 * uFlash));
    vec3 light = dimmed(line, ${WARNING_LIGHT.edge}) * core + heatOf(heat * 0.6) * spill * 0.4 * (1.0 - core);
    gl_FragColor = vec4(light, max(core, charred));
    ${WEIGHTED}
  }` });

/**
 * An open enemy's guard: a worn iron shield cracked in two. `uLeft` runs from 1 to 0 with the opening; the bright metal
 * drains towards the foot and the halves close, until they meet and the chance is gone.
 */
const openMaterial = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false,
  blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  uniforms: { uLeft: { value: 1 } },
  vertexShader: "varying vec2 vAt; void main() { vAt = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
  fragmentShader: `uniform float uLeft; varying vec2 vAt; ${NOISE}
  void main() {
    float zig = abs(fract(vAt.y * 4.2 + 0.2) - 0.5) * 0.15 - 0.037, side = vAt.x < zig ? -1.0 : 1.0;
    float open = 0.028 + 0.062 * uLeft;
    vec2 p = vec2(vAt.x - side * open, vAt.y);
    float foot = clamp((0.05 - p.y) / 0.36, 0.0, 1.0), wide = 0.225 * pow(max(0.0, 1.0 - pow(foot, 2.1)), 0.8);
    float within = min(min(wide - abs(p.x), 0.25 + 0.03 * (1.0 - abs(p.x) / 0.225) - p.y), (p.x - zig) * side * 0.95);
    float soft = max(fwidth(vAt.y), 0.002), body = smoothstep(-soft, soft, within);
    float around = smoothstep(-0.045 - soft, -0.045 + soft, within) * 0.88;
    float level = mix(-0.31, 0.29, uLeft), lit = 1.0 - smoothstep(-soft, soft, p.y - level);
    float worn = 0.72 + 0.5 * noise2(p * vec2(46.0, 15.0) + 3.0) * noise2(p * 9.0 + 8.0), rim = 1.0 - smoothstep(0.024, 0.036, within);
    vec3 iron = mix(vec3(0.055, 0.05, 0.047) + 0.17 * rim, vec3(0.5, 0.45, 0.375), lit) * worn * (0.82 + 0.35 * rim + 0.5 * p.y);
    gl_FragColor = vec4(mix(vec3(0.012, 0.009, 0.008), iron, body), max(body, around));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    gl_FragColor.rgb *= gl_FragColor.a;
  }` });

/** The hero's body, and the "!" and the mark of an open enemy at size 1 with their dark outlines, in metres. */
const HERO = { half: 0.6, height: 2.1, margin: 0.35 }, MARK = { half: 0.125, top: 0.3, bottom: 0.36 }, OPENING = { half: 0.36, top: 0.34, bottom: 0.38 }, spot = new THREE.Vector3();

/**
 * How far a mark such as the "!", drawn `up` metres above `root` moves sideways on screen to leave the hero uncovered. It slides along
 * at the height of its attacker's head, so it still belongs to the attacker. Keeps to `side` (-1 or 1) unless the
 * other one is clearly shorter, so it doesn't flicker between the two.
 */
function besideHero(root, up, size, hero, camera, side, { half: across, top, bottom } = MARK) {
  const view = camera.matrixWorldInverse;
  spot.copy(root).applyMatrix4(view);
  const depth = -spot.z, x = spot.x, y = spot.y + up, half = across * size;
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
  const near = 1 - THREE.MathUtils.smoothstep(Math.max(low - y - top * size, y - bottom * size - high), 0, 0.3);
  const over = right + half - x, under = left - half - x, lead = side * 0.25;
  return near * (over - lead < -under + lead ? over : under);
}

/** Health bars, the glint over an attacker and the ground warnings. They draw after combat effects so nothing can cover them. */
export function createOverlays({ uArena = { value: new THREE.Vector4() }, uHall = { value: new THREE.Vector3(0, 0, 1) } } = {}) {
  const ground = { uArena, uHall, uPaving: { value: null }, uLoose: { value: 0 } };
  const object = new THREE.Group(), entries = [], grounds = [], shapes = new Map(), sides = new Map(), openings = new Map();
  const bar = new THREE.PlaneGeometry(1, 1), plate = new THREE.PlaneGeometry(0.8, 0.8);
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
    // Under the bars and every "!", so that a neighbour's cue is never covered.
    entry.opening = new THREE.Mesh(plate, openMaterial());
    entry.opening.renderOrder = 32;
    root.add(board, warning, entry.opening);
    object.add(root);
    entries.push(entry);
    return entry;
  };
  const makeGround = () => {
    const root = new THREE.Group(), area = new THREE.Mesh(undefined, areaMaterial(ground)), edge = new THREE.Mesh(undefined, edgeMaterial());
    area.renderOrder = 30;
    edge.renderOrder = 31;
    root.add(area, edge);
    root.position.y = 0.06;
    object.add(root);
    grounds.push({ root, area, edge });
    return grounds.at(-1);
  };
  /** Drawn for every wind-up, whether or not its owner is on screen. */
  function drawGround(attacks, time) {
    let used = 0;
    for (const state of attacks) {
      const { active, fill, cueIn, cued, flash } = windupState(state);
      if (!active) continue;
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
      uniforms.uCued.value = lines.uCued.value = Number(cued);
      lines.uGap.value = 1 / 3 + 0.45 * Math.min(1, cueIn / 0.6);
      uniforms.uNear.value = 1 - lines.uGap.value;
      // The larger the area, the fainter its flash, so none of them lights up the whole screen.
      uniforms.uFlash.value = flash * (state.boss ? 0.48 : 0.25) * Math.min(1, Math.sqrt(12 / area.userData.size));
      lines.uFlash.value = flash * (state.boss ? 1 : 0.3);
      lines.uCrowd.value = uniforms.uCalm.value = state.boss ? 0 : 1;
      drawn.edge.geometry = edge;
    }
    for (let i = used; i < grounds.length; i++) grounds[i].root.visible = false;
  }
  /** The share of an enemy's opening that is left. It may last longer than usual, so its start is remembered. */
  function openShare(id, { opened }) {
    const known = openings.get(id);
    const whole = known && opened <= known.last ? known.whole : opened;
    openings.set(id, { whole, last: opened });
    return opened / whole;
  }
  return {
    object,
    /** Takes the paving texture the floor is drawn with. `loose` when the floor scatters it to hide its repeats. */
    setPaving(texture, loose) {
      ground.uPaving.value = texture;
      ground.uLoose.value = Number(loose);
    },
    /** `hero` is where the hero is drawn, so that no mark covers him. */
    update(enemies, camera, attacks = [], time = 0, hero = null) {
      drawGround(attacks, time);
      let used = 0;
      for (const { enemy, pose, attack } of enemies) {
        // A boss has its health bar at the top of the screen instead.
        const windup = windupState(attack), hurt = !enemy.boss && enemy.hp < enemy.maxHp, open = isOpen(attack) && attack.counter;
        if (!windup.cued && !open) sides.delete(enemy.id);
        if (!open) openings.delete(enemy.id);
        if (enemy.hp <= 0 || (!windup.cued && !hurt && !open)) continue;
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
        entry.opening.visible = open;
        if (!windup.cued && !open) continue;
        // Above the bar on screen, whatever the camera's angle. The "!" lands large and settles.
        const size = open ? (enemy.boss ? 1.5 : enemy.elite ? 1.1 : 0.95) : (enemy.boss ? 0.8 : 0.62) * (1 + windup.flash * (enemy.boss ? 0.7 : 0.35));
        const up = open ? 0.12 + size * 0.36 : 0.16 + size * 0.35;
        const aside = hero ? besideHero(entry.root.position, up, size, hero, camera, sides.get(enemy.id) ?? 0, open ? OPENING : MARK) : 0;
        if (aside) sides.set(enemy.id, Math.sign(aside));
        if (open) {
          entry.opening.material.uniforms.uLeft.value = openShare(enemy.id, attack);
          entry.opening.position.set(aside, up, 0);
          entry.opening.scale.setScalar(size);
          continue;
        }
        entry.warning.position.set(aside, up, 0);
        entry.warning.scale.setScalar(size);
      }
      for (let i = used; i < entries.length; i++) entries[i].root.visible = false;
    },
    dispose() {
      const areas = grounds.flatMap(({ area, edge }) => [area.material, edge.material]), marks = entries.map(({ opening }) => opening.material), geometries = [...shapes.values()].flatMap(Object.values);
      for (const item of [bar, plate, mark, ...areas, ...marks, ...geometries, ...Object.values(paints)]) item.dispose();
    },
  };
}

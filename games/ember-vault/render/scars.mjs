import * as THREE from "../vendor/three/three.module.js";
import { NOISE } from "./materials.mjs";
import { GROUND, HEAT, WEIGHTED } from "./overlays.mjs";

/** The oldest marks go first once this many are on the ground. */
export const SCAR_LIMIT = 36, SHAFT_LIMIT = 72;
/** Tongues of flame on one burning patch, and how many patches burn at once. */
const TONGUES = 26, PATCHES = 3, OUT = -40;

/**
 * The marks a fight leaves in the floor. They only darken the stone, apart from a glow that dies within a second, so
 * they never pass for a warning. `look` is how the floor suffers, `life` how many seconds it shows, `scale` how far the
 * mark reaches beyond the area that was hit, `dark` how black it is and `glow` the light in its seams at first.
 */
const LOOKS = { crack: 0, scorch: 1, ash: 2 };
const EMBER = [1.5, 0.5, 0.12], VIOLET = [0.75, 0.45, 1.5], PALE = [0.5, 0.75, 1];
export const SCARS = {
  earthsplitter: { look: "crack", life: 11, scale: 1.1, dark: 1, glow: PALE },
  reprisal: { look: "crack", life: 7, scale: 0.8, dark: 0.7, glow: PALE },
  shockwave: { look: "crack", life: 7, scale: 0.8, dark: 0.65, glow: [0, 0, 0] },
  "rift-step": { look: "scorch", life: 7, scale: 0.75, dark: 0.55, glow: VIOLET },
  "unstable-orb": { look: "scorch", life: 7, scale: 0.75, dark: 0.55, glow: VIOLET },
  "hollow-star": { look: "crack", life: 8, scale: 0.85, dark: 0.75, glow: VIOLET },
  starfall: { look: "scorch", life: 11, scale: 1, dark: 0.85, glow: VIOLET },
  "fire-burst": { look: "scorch", life: 9, scale: 0.9, dark: 0.85, glow: EMBER },
  "burning-ground": { look: "scorch", life: 7, scale: 0.95, dark: 0.75, glow: EMBER },
  "ash-burst": { look: "ash", life: 9, scale: 1, dark: 0.7, glow: [0, 0, 0] },
  shade: { look: "ash", life: 6, scale: 0.7, dark: 0.6, glow: [0, 0, 0] },
  // The enemies' own: the priest's seal, the bearer's fire and what a burning elite leaves at your feet.
  seal: { look: "scorch", life: 7, scale: 0.85, dark: 0.65, glow: EMBER },
  burst: { look: "scorch", life: 12, scale: 0.95, dark: 0.95, glow: EMBER },
  afterburn: { look: "scorch", life: 7, scale: 0.85, dark: 0.7, glow: EMBER },
  shove: { look: "crack", life: 6, scale: 0.6, dark: 0.45, glow: [0, 0, 0] },
  pounce: { look: "crack", life: 6, scale: 0.7, dark: 0.55, glow: [0, 0, 0] },
  fallen: { look: "ash", life: 14, scale: 1, dark: 0.62, glow: [0, 0, 0] },
  gatekeeper: { look: "crack", life: 9, scale: 0.92, dark: 0.85, glow: [0, 0, 0] },
  "hollow-king": { look: "crack", life: 7, scale: 0.85, dark: 0.5, glow: [0, 0, 0] },
  "vault-heart": { look: "scorch", life: 8, scale: 0.92, dark: 0.6, glow: [0.7, 0.2, 0.05] },
};

const GUARDIANS = new Set(["gatekeeper", "hollow-king", "vault-heart"]);

const FRAGMENT = `varying vec2 vSpot; varying vec4 vSize, vLook, vGlow; uniform float uTime; ${NOISE} ${HEAT}
/** How far a point is from the nearest join between broken pieces, and a number for the piece it is on. */
vec2 shards(vec2 p) {
  vec2 cell = floor(p), part = fract(p), best = vec2(0.0), toBest = vec2(0.0); float nearest = 9.0, edge = 9.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 at = vec2(i, j), to = at + vec2(hash21(cell + at), hash21(cell + at + 17.3)) - part; float far = dot(to, to);
    if (far < nearest) { nearest = far; toBest = to; best = at; }
  }
  for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) {
    vec2 at = best + vec2(i, j), to = at + vec2(hash21(cell + at), hash21(cell + at + 17.3)) - part;
    if (dot(to - toBest, to - toBest) > 0.0001) edge = min(edge, dot(0.5 * (toBest + to), normalize(to - toBest)));
  }
  return vec2(edge, hash21(cell + best + 3.1));
}
void main() {
  // vSize: half width, half length, half the angle covered, inner radius as a share. vLook: look, seed, born, life.
  float age = uTime - vLook.z, life = vLook.w; if (age < -0.001 || age > life) discard; age = max(age, 0.0);
  float seed = vLook.y * 60.0; vec2 p = vSpot, world = p + seed; bool line = vSize.z < 0.0;
  float rough = noise2(world * 1.4) * 0.6 + noise2(world * 5.0) * 0.4, out01;
  if (line) {
    float along = p.y / vSize.y * 0.5 + 0.5, bent = (noise2(vec2(p.y * 0.9, seed)) - 0.5) * 1.1 + (noise2(vec2(p.y * 3.3, seed + 5.0)) - 0.5) * 0.35;
    out01 = max(abs(p.x - bent) / vSize.x, max(along * along, (0.12 - along) * 9.0));
  } else {
    float far = length(p) / vSize.x, side = abs(atan(p.x, p.y));
    out01 = max(max(far, vSize.w > 0.0 ? 1.0 - (far - vSize.w) * 6.0 : 0.0), vSize.z < 3.1 ? (side - vSize.z) * 2.5 + 1.0 : 0.0);
  }
  float reach = out01 + (rough - 0.5) * 0.55, dark, seam;
  if (vLook.x < 0.5) {
    // Broken stone: wide gaps and lost splinters where the blow fell, hairlines further out.
    vec2 bent = p + 0.24 * vec2(noise2(world * 2.1), noise2(world * 2.1 + 9.0));
    vec2 large = shards(bent * 0.95 + seed), small = shards(bent * 2.6 + seed);
    float deep = 1.0 - smoothstep(0.05, 0.95, reach);
    float gap = 1.0 - smoothstep(0.0, 1.0, large.x / (0.012 + 0.1 * deep)), fine = (1.0 - smoothstep(0.0, 1.0, small.x / (0.015 + 0.09 * deep * deep))) * smoothstep(0.35, 0.8, deep);
    float open = 1.0 - smoothstep(0.75, 1.0, reach);
    seam = max(gap, fine) * open;
    dark = max(seam, open * deep * (step(small.y, 0.45 * deep) * 0.5 + 0.3 * step(large.y, 0.35) + 0.12));
  } else {
    // Soot, thick in the middle and torn into tongues at the rim. Ash lies thinner and has no seams.
    float rim = 1.0 - smoothstep(0.42, 0.98, reach);
    seam = vLook.x < 1.5 ? rim * smoothstep(0.25, 0.7, noise2(world * 2.3)) * (1.0 - smoothstep(0.0, 0.05, shards(p * 1.7 + 0.3 * noise2(world * 3.0) + seed).x)) : 0.0;
    dark = rim * (vLook.x < 1.5 ? 0.62 + 0.38 * rough : 0.35 + 0.75 * rough * noise2(world * 11.0 + 4.0));
  }
  float left = 1.0 - smoothstep(life * 0.6, life, age), hot = exp(-age * (vLook.x < 0.5 ? 2.6 : 3.6));
  vec3 light = vGlow.rgb * (seam * hot * 1.1 + max(0.0, 1.0 - reach) * exp(-age * 9.0) * 0.4);
  gl_FragColor = vec4(light, clamp(dark * vGlow.a * left, 0.0, 0.94));
  ${WEIGHTED}
}`;

const VERTEX = `attribute vec4 place, size, look, glow; varying vec2 vSpot; varying vec4 vSize, vLook, vGlow;
void main() {
  float margin = size.z < 0.0 ? 1.0 : 1.18;
  vSpot = position.xz * size.xy * vec2(size.z < 0.0 ? 1.6 : margin, margin); vSize = size; vLook = look; vGlow = glow;
  vec2 ahead = place.zw, side = vec2(ahead.y, -ahead.x), at = place.xy + side * vSpot.x + ahead * vSpot.y;
  gl_Position = projectionMatrix * viewMatrix * vec4(at.x, 0.045, at.y, 1.0);
}`;

/** One mark per part of an area: several circles, several lines, a cone or a ring. */
function partsOf({ x, z, dx = 0, dz = 1, shape }) {
  const put = (side, ahead) => ({ x: x + side * dz + ahead * dx, z: z + ahead * dz - side * dx });
  if (shape.type === "circle") return (shape.points ?? [[0, 0]]).map(([side, ahead]) => ({ ...put(side, ahead), dx, dz, width: shape.radius, length: shape.radius, angle: Math.PI, inner: 0 }));
  if (shape.type === "cone") return [{ x, z, dx, dz, width: shape.radius, length: shape.radius, angle: shape.angle / 2, inner: 0 }];
  if (shape.type === "ring") return [{ x, z, dx, dz, width: shape.outer, length: shape.outer, angle: Math.PI, inner: shape.inner / shape.outer }];
  return (shape.turns ?? [0]).map((turn) => {
    const c = Math.cos(turn), s = Math.sin(turn), half = shape.length / 2;
    return { ...put(s * half, c * half), dx: dx * c + dz * s, dz: dz * c - dx * s, width: shape.width / 2, length: half, angle: -1, inner: 0 };
  });
}

const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0);

/**
 * Marks, spent arrows and fires on the ground. `time` is the clock the view draws with, in seconds. The arrow and the
 * flames come from props.mjs, which only a browser can load.
 */
export function createScars({ shared, createArrow, createFlames, random = Math.random }) {
  const geometry = new THREE.InstancedBufferGeometry(), values = {}, owners = [];
  geometry.setAttribute("position", new THREE.Float32BufferAttribute([-1, 0, -1, -1, 0, 1, 1, 0, 1, 1, 0, -1], 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.instanceCount = 0;
  for (const name of ["place", "size", "look", "glow"]) {
    values[name] = new THREE.InstancedBufferAttribute(new Float32Array(SCAR_LIMIT * 4), 4).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute(name, values[name]);
  }
  const marks = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ ...GROUND, name: "scars", uniforms: { uTime: shared.uTime }, vertexShader: VERTEX, fragmentShader: FRAGMENT }));
  marks.frustumCulled = false;
  // On the floor, under every warning and effect.
  marks.renderOrder = 1;
  const model = createArrow(), shafts = new THREE.InstancedMesh(model.geometry, model.material, SHAFT_LIMIT), standing = [];
  shafts.frustumCulled = false;
  shafts.receiveShadow = true;
  for (let i = 0; i < SHAFT_LIMIT; i++) shafts.setMatrixAt(i, HIDDEN);
  // Scattered without order: a few tall flames, mostly low ones, taller in the middle.
  const spread = Array.from({ length: TONGUES }, () => ({ turn: random() * Math.PI * 2, far: Math.sqrt(random()) * 0.95, tall: random() ** 2 }));
  const fires = createFlames(Array.from({ length: TONGUES * PATCHES }, (_, i) => {
    const { far, tall } = spread[i % TONGUES];
    return { x: 0, y: OUT, z: 0, scale: 0.42 + tall * 1.05 * (1.15 - far) };
  }), shared, { high: false, power: 0.3 }), patches = [];
  const tongues = fires.children[0].geometry.attributes.place.setUsage(THREE.DynamicDrawUsage);
  const object = new THREE.Group(), body = new THREE.Object3D();
  object.add(marks, shafts, fires);
  let next = 0, nextShaft = 0, nextPatch = 0;

  return {
    object,
    get size() { return geometry.instanceCount; },
    /** Leaves the mark `kind` where `area` was hit. */
    mark(kind, area, time) {
      const style = SCARS[kind];
      if (!style) return;
      // A guardian's blows fall on the same spot again and again: each one clears the soot of the last, or it would turn black.
      const { place, look } = values;
      for (let i = 0; i < geometry.instanceCount; i++) {
        if (owners[i] === kind && Math.hypot(place.getX(i) - area.x, place.getY(i) - area.z) < 9) look.setW(i, Math.min(look.getW(i), Math.max(0, time - look.getZ(i)) + 1.2));
      }
      for (const { x, z, dx, dz, width, length, angle, inner } of partsOf(area)) {
        const i = next++ % SCAR_LIMIT;
        owners[i] = GUARDIANS.has(kind) ? kind : null;
        values.place.setXYZW(i, x, z, dx, dz);
        values.size.setXYZW(i, width * style.scale, length * (angle < 0 ? 1 : style.scale), angle, inner);
        values.look.setXYZW(i, LOOKS[style.look], random(), time, style.life);
        values.glow.setXYZW(i, ...style.glow, style.dark);
        geometry.instanceCount = Math.max(geometry.instanceCount, i + 1);
      }
      for (const value of Object.values(values)) value.needsUpdate = true;
    },
    /** Arrows that came down inside a circle and stay in the ground, all leaning the way they fell. */
    plant({ x, z, radius }, count, time, { life = 5 } = {}) {
      for (let n = 0; n < count; n++) {
        const i = nextShaft++ % SHAFT_LIMIT, turn = random() * Math.PI * 2, far = radius * Math.sqrt(random()) * 0.95;
        standing[i] = { x: x + Math.sin(turn) * far, z: z + Math.cos(turn) * far, lean: 1.02 + random() * 0.24, yaw: 1.98 + (random() - 0.5) * 0.3, born: time, life: life * (0.8 + random() * 0.4), sunk: 0.04 + random() * 0.12 };
      }
    },
    /** Sets a patch of ground alight for as long as `area` lasts. */
    burn({ x, z, duration, remaining = duration, shape: { radius } }, time) { patches[nextPatch++ % PATCHES] = { x, z, radius, from: time, until: time + remaining }; },
    update(time) {
      for (const [n, patch] of patches.entries()) {
        const { x, z, radius, from, until } = patch, up = Math.min(1, (time - from) * 7, (until - time) * 3);
        // Unlit, or going out: the flames sink into the ground.
        for (const [i, { turn, far }] of spread.entries()) {
          tongues.setXYZ(n * TONGUES + i, x + Math.sin(turn + n) * far * radius, up > 0 ? up - 1.04 : OUT, z + Math.cos(turn + n) * far * radius);
        }
        tongues.needsUpdate = true;
      }
      fires.visible = patches.some(({ from, until }) => time >= from && time < until);
      for (const [i, shaft] of standing.entries()) {
        if (!shaft) continue;
        // The picture runs a little behind the game, so an arrow can be planted before it is due.
        const age = Math.max(0, time - shaft.born), left = Math.min(1, (shaft.life - age) * 2);
        if (left <= 0) { delete standing[i]; shafts.setMatrixAt(i, HIDDEN); continue; }
        // It quivers as it lands, and sinks out of sight at the end.
        body.rotation.set(shaft.lean + Math.sin(age * 70) * 0.09 * Math.exp(-age * 9), shaft.yaw, 0, "YXZ");
        body.position.set(shaft.x, 0.42 - shaft.sunk - (1 - left) * 0.6, shaft.z);
        body.scale.setScalar(1.25);
        body.updateMatrix();
        shafts.setMatrixAt(i, body.matrix);
      }
      shafts.instanceMatrix.needsUpdate = true;
      shafts.visible = standing.some(Boolean);
      marks.visible = geometry.instanceCount > 0;
    },
    clear() {
      next = nextShaft = nextPatch = patches.length = geometry.instanceCount = 0;
      for (let i = 0; i < tongues.count; i++) tongues.setY(i, OUT);
      for (const i of standing.keys()) { delete standing[i]; shafts.setMatrixAt(i, HIDDEN); }
    },
    dispose() {
      geometry.dispose();
      marks.material.dispose();
      model.geometry.dispose();
      model.material.dispose();
      shafts.dispose();
      for (const { geometry: own, material } of fires.children) { own.dispose(); material.dispose(); }
    },
  };
}

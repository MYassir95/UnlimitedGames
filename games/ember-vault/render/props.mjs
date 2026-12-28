import * as THREE from "../vendor/three/three.module.js";
import { mergeGeometries } from "../vendor/three/addons/utils/BufferGeometryUtils.js";
import { TILE_SIZE, hazardPhase, worldAt } from "../zone.mjs";
import { MIST, NOISE } from "./materials.mjs";
import { createNoise } from "./terrain.mjs";

function painted(geometry, color) {
  const paint = new THREE.Color(color), flat = geometry.index ? geometry.toNonIndexed() : geometry;
  const colors = new Float32Array(flat.attributes.position.count * 3);
  for (let i = 0; i < colors.length; i += 3) paint.toArray(colors, i);
  flat.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return flat;
}

const place = (geometry, x, y, z, rx = 0, ry = 0, rz = 0) => geometry
  .applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));

/** A wrought-iron tripod brazier. The flame sits at about 1.3 units. */
export function brazierGeometry() {
  const iron = "#5b5350", dark = "#3a3432", parts = [];
  const bowl = [[0.05, 0.98], [0.2, 1.0], [0.31, 1.1], [0.37, 1.24], [0.4, 1.25], [0.4, 1.29], [0.34, 1.29], [0.28, 1.16], [0, 1.12]].map(([r, y]) => new THREE.Vector2(r, y));
  parts.push(painted(new THREE.LatheGeometry(bowl, 20), iron));
  parts.push(painted(place(new THREE.TorusGeometry(0.4, 0.022, 6, 24), 0, 1.27, 0, Math.PI / 2), dark));
  parts.push(painted(place(new THREE.TorusGeometry(0.2, 0.016, 6, 18), 0, 0.55, 0, Math.PI / 2), dark));
  for (let i = 0; i < 3; i++) {
    const angle = i / 3 * Math.PI * 2, reach = (r, y) => new THREE.Vector3(Math.sin(angle) * r, y, Math.cos(angle) * r);
    const curve = new THREE.CatmullRomCurve3([reach(0.36, 1.2), reach(0.27, 0.95), reach(0.18, 0.58), reach(0.26, 0.24), reach(0.42, 0.02)]);
    parts.push(painted(new THREE.TubeGeometry(curve, 14, 0.024, 6), iron));
    parts.push(painted(place(new THREE.ConeGeometry(0.03, 0.17, 6), reach(0.42, 0).x, 1.35, reach(0.42, 0).z), dark));
  }
  return mergeGeometries(parts);
}

/** Broken columns are baked in place, so stone texture keeps one scale whatever their height. */
export function columnGeometry(item, seed) {
  const noise = createNoise(`${seed}:column:${item.x.toFixed(2)}:${item.z.toFixed(2)}`);
  const radius = item.scale, height = item.height, around = 40, levels = Math.max(6, Math.round(height / 0.14));
  const position = [], uv = [], index = [];
  const flutes = radius > 0.3 ? 14 : 10;
  const lean = noise(item.x, item.z) * 20, drop = Math.min(0.34, height * 0.3);
  const topAt = (angle) => height - drop * (0.5 + 0.5 * Math.cos(angle - lean)) - 0.05 * noise(Math.cos(angle) * 5, Math.sin(angle) * 5);
  for (let row = 0; row <= levels + 2; row++) for (let i = 0; i <= around; i++) {
    const angle = i / around * Math.PI * 2, cap = Math.max(0, row - levels), t = Math.min(1, row / levels), rise = topAt(i === around ? 0 : angle);
    const y = rise * t;
    const base = y < 0.12 ? 1.28 : y < 0.2 ? 1.14 : 1;
    const flute = y > 0.22 ? 1 - 0.055 * Math.abs(Math.sin(angle * flutes / 2)) ** 0.6 : 1;
    const seam = y > 0.3 && Math.abs((y % 0.62) - 0.31) > 0.295 ? 0.965 : 1;
    const worn = 1 + 0.05 * noise(Math.cos(angle) * 2.4 + y, Math.sin(angle) * 2.4 + y * 1.3);
    const r = radius * base * flute * seam * worn * (cap === 0 ? 1 : cap === 1 ? 0.55 : 0.001);
    const depth = cap ? 0.03 * noise(Math.cos(angle) * 3 + 20, Math.sin(angle) * 3) : 0, middle = height - drop / 2;
    position.push(item.x + Math.cos(angle) * r, item.y + (cap === 2 ? middle : cap ? middle + (y - middle) * 0.55 - depth : y), item.z + Math.sin(angle) * r);
    uv.push(i / around * Math.max(1, Math.round(radius * 4.5)), (y + cap * radius * 0.5) / 1.6);
  }
  const wide = around + 1;
  for (let row = 0; row < levels + 2; row++) for (let i = 0; i < around; i++) {
    const a = row * wide + i;
    index.push(a, a + wide, a + 1, a + 1, a + wide, a + wide + 1);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

export function pebbleGeometries() {
  return [1, 2, 3].map((seed) => {
    const noise = createNoise(`pebble:${seed}`), geometry = new THREE.IcosahedronGeometry(1, 2), p = geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = 0.72 + 0.5 * noise(x * 1.9 + z, y * 1.9 - z) + 0.16 * noise(x * 5 - z, y * 5 + z);
      p.setXYZ(i, x * r, y * r, z * r);
    }
    geometry.computeVertexNormals();
    return geometry;
  });
}

const GLOW = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide };
const OUTPUT = "#include <tonemapping_fragment>\n#include <colorspace_fragment>";

/** Fires for every brazier in two draw calls: the flames themselves and the sparks they throw. */
export function createFlames(points, shared, { high, size = 1, power = 1 }) {
  const quad = new THREE.PlaneGeometry(size, size).translate(0, size / 2, 0);
  const flame = new THREE.InstancedBufferGeometry();
  flame.index = quad.index;
  flame.attributes.position = quad.attributes.position;
  flame.attributes.uv = quad.attributes.uv;
  flame.setAttribute("place", new THREE.InstancedBufferAttribute(new Float32Array(points.flatMap((p, i) => [p.x, p.y, p.z, i * 1.37])), 4));
  flame.instanceCount = points.length;
  const flames = new THREE.Mesh(flame, new THREE.ShaderMaterial({
    ...GLOW, uniforms: { uTime: shared.uTime, uFocus: shared.uFocus, uPower: { value: power } },
    vertexShader: /* glsl */`attribute vec4 place; varying vec2 vUv; varying float vSeed; varying float vFar; uniform vec3 uFocus;
      void main() {
        vUv = uv; vSeed = place.w; vFar = smoothstep(16.0, 34.0, length(place.xz - uFocus.xz));
        vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        up = normalize(mix(up, vec3(0.0, 1.0, 0.0), 0.55));
        vec3 at = place.xyz + right * position.x * 0.95 + up * position.y * 1.15;
        gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
      }`,
    fragmentShader: /* glsl */`varying vec2 vUv; varying float vSeed; varying float vFar; uniform float uTime, uPower; ${NOISE}
      void main() {
        vec2 p = vec2((vUv.x - 0.5) * 2.0, vUv.y); float t = uTime * 1.7 + vSeed * 5.0;
        float sway = (noise2(vec2(p.y * 2.2 - t * 1.4, vSeed)) - 0.5) * 0.62 * p.y;
        float tongues = noise2(vec2(p.x * 3.4 + vSeed * 3.0, p.y * 2.6 - t * 2.3)) * 0.62 + noise2(vec2(p.x * 7.0, p.y * 5.2 - t * 3.6)) * 0.38;
        float width = mix(0.7, 0.12, p.y) * smoothstep(-0.05, 0.16, p.y);
        float body = 1.0 - abs(p.x + sway) / max(width, 0.001);
        float heat = clamp(body, 0.0, 1.0) * (1.2 - p.y * 0.35) - (1.0 - tongues) * (0.3 + p.y * 1.25) - p.y * p.y * 0.28;
        float shape = smoothstep(0.0, 0.3, heat);
        vec3 color = mix(vec3(1.0, 0.16, 0.02), vec3(1.0, 0.5, 0.12), smoothstep(0.05, 0.4, heat));
        color = mix(color, vec3(1.0, 0.86, 0.5), smoothstep(0.38, 0.8, heat));
        float halo = pow(max(0.0, 1.0 - length(vec2(p.x * 0.95, (p.y - 0.28) * 1.35))), 2.4) * 0.16;
        gl_FragColor = vec4(color * shape * (1.3 + heat * 2.6) + vec3(1.0, 0.36, 0.09) * halo, shape * 0.55) * (1.0 - vFar * 0.75);
        gl_FragColor.rgb *= uPower;
        ${OUTPUT}
      }`,
  }));
  flames.frustumCulled = false;
  flames.renderOrder = 10;
  const group = new THREE.Group();
  group.add(flames);
  if (high) {
    const each = 7, sparks = new THREE.BufferGeometry(), origin = [], seed = [];
    points.forEach((p, i) => { for (let k = 0; k < each; k++) { origin.push(p.x, p.y + 0.3, p.z); seed.push((i * 7.31 + k * 1.93) % 17); } });
    sparks.setAttribute("position", new THREE.Float32BufferAttribute(origin, 3));
    sparks.setAttribute("seed", new THREE.Float32BufferAttribute(seed, 1));
    const embers = new THREE.Points(sparks, new THREE.ShaderMaterial({
      ...GLOW, uniforms: { uTime: shared.uTime, uScale: { value: 1 } },
      vertexShader: /* glsl */`attribute float seed; uniform float uTime, uScale; varying float vLife;
        void main() {
          float life = fract(uTime * (0.22 + fract(seed * 0.37) * 0.16) + seed * 0.61); vLife = life;
          vec3 at = position + vec3(sin(seed * 9.0 + life * 5.0) * (0.12 + life * 0.5), life * 2.3, cos(seed * 5.0 + life * 4.0) * (0.12 + life * 0.5));
          gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
          gl_PointSize = uScale * (0.045 - life * 0.022) / gl_Position.w;
        }`,
      fragmentShader: /* glsl */`varying float vLife;
        void main() {
          float fall = max(0.0, 1.0 - length(gl_PointCoord - 0.5) * 2.0);
          gl_FragColor = vec4(vec3(1.0, 0.42, 0.1) * fall * 5.0 * (1.0 - vLife) * smoothstep(0.0, 0.1, vLife), 0.0);
          ${OUTPUT}
        }`,
    }));
    embers.frustumCulled = false;
    embers.renderOrder = 11;
    group.add(embers);
    group.userData.scale = embers.material.uniforms.uScale;
  }
  return group;
}

// Trap markings stay below attack warnings. The broken brass edging fills in
// from the corners, then the whole mechanism fires on the same clock as damage.
const TRAP = /* glsl */`
  {
    vec2 p = vMapUv * 2.0 - 1.0, q = abs(p);
    float edge = max(q.x, q.y), along = min(q.x, q.y);
    float grain = noise2(vWorld.xz * 16.0), wear = 0.65 + 0.5 * grain;
    float rim = band(edge, 0.93, 0.064), rivet = length(q - 0.8);
    vec3 face = texture2D(map, vWorld.xz * 0.58).rgb;
    vec3 iron = vec3(0.056, 0.063, 0.068) * wear + face * 0.08;
    vec3 brass = vec3(0.32, 0.17, 0.043) * wear;
    vec3 metal = mix(iron, brass, band(edge, 0.8, 0.022) + band(rivet, 0.055, 0.034));
    float opening, hot;
    #ifdef BLADES
      float slot = abs(mod(p.x + 0.25, 0.5) - 0.25);
      float inside = 1.0 - smoothstep(0.63, 0.68, q.y);
      opening = inside * (1.0 - smoothstep(0.045, 0.082, slot));
      metal += vec3(0.24, 0.27, 0.3) * band(slot, 0.106, 0.027) * inside;
      hot = opening * (0.25 + 0.75 * band(slot, 0.0, 0.055));
    #elif defined(VENT)
      float d = length(p);
      float slots = abs(mod(p.y + 0.11, 0.22) - 0.11);
      opening = (1.0 - smoothstep(0.58, 0.61, d)) * smoothstep(0.026, 0.05, slots);
      metal += brass * (band(d, 0.68, 0.05) + band(d, 0.58, 0.02));
      hot = opening * (0.44 + 0.56 * noise2(p * 4.0 - uClock * 2.0));
    #else
      // Fractures open under the loose flags, leaving a dark hollow with falling fragments.
      vec2 uv = vWorld.xz * 1.7 + 0.17 * grain;
      float fault = min(abs(noise2(uv) - 0.5), abs(noise2(uv * 1.3 + 7.0) - 0.5));
      float collapse = uStrike * (1.0 - smoothstep(0.45, 0.95, edge + 0.16 * grain));
      float width = 0.022 + 0.028 * uHeat + collapse * (0.13 + 0.2 * uProgress);
      opening = 1.0 - smoothstep(width, width + 0.03, fault);
      metal = face * vec3(0.5, 0.43, 0.29) * (0.3 + 0.7 * smoothstep(width, width + 0.12, fault));
      hot = max(band(fault, width, 0.024), opening * 0.15) * (1.0 - 0.8 * uStrike);
    #endif
    vec3 color = mix(metal, vec3(0.005, 0.003, 0.002), opening);
    float teeth = smoothstep(0.075, 0.14, abs(fract(along * 3.0) - 0.5));
    float advance = smoothstep(0.96 - uHeat, 1.04 - uHeat, along);
    float flare = 0.75 + 0.25 * sin(uClock * 18.0);
    vec3 ember = mix(vec3(0.62, 0.225, 0.042), vec3(1.0, 0.51, 0.075), uHeat);
    ember = mix(ember, vec3(1.0, 0.136, 0.018), uStrike);
    vec3 light = hot * ember * (0.13 + uHeat * 0.65 + uStrike * 0.34);
    light += ember * (0.05 * uHeat + 0.095 * uStrike) * wear;
    #ifdef LEDGE
      light *= 1.0 - 0.96 * collapse * opening;
      light += vec3(0.014, 0.033, 0.035) * collapse * noise2(p * 2.3 + uClock * 0.2);
      rim *= smoothstep(0.1, 0.7, grain + uHeat);
    #endif
    color = mix(color, vec3(0.012), smoothstep(0.85, 0.91, edge));
    diffuseColor.rgb = color;
    totalEmissiveRadiance += light + rim * teeth * ember * (0.17 * wear + advance * flare * 0.82 + uStrike * 0.4);
  }`;

export function createHazard(hazard, textures, shared, materials) {
  const group = new THREE.Group(), points = hazard.cells.map(worldAt);
  const uniforms = { uHeat: { value: 0 }, uStrike: { value: 0 }, uProgress: { value: 0 },
    uClock: { value: 0 } };
  const plate = materials.prop({ map: textures.stone_color, normalMap: textures.stone_normal,
    roughness: 0.72, metalness: hazard.kind === "ledge" ? 0 : 0.43 }, hazard.kind, TRAP, {
    uniforms, fragmentHead: `#define ${hazard.kind.toUpperCase()}
      uniform float uHeat, uStrike, uProgress, uClock;
      float band(float a, float b, float w) { return 1.0 - smoothstep(w * 0.5, w, abs(a - b)); }`,
  });
  const tiles = points.map(({ x, z }) => new THREE.PlaneGeometry(TILE_SIZE, TILE_SIZE).rotateX(-Math.PI / 2).translate(x, 0.025, z));
  const surface = new THREE.Mesh(mergeGeometries(tiles), plate);
  surface.receiveShadow = true;
  group.add(surface);
  let action;
  if (hazard.kind === "vent") {
    const jets = points.flatMap(({ x, z }) => [-1, 0, 1].map((i) => ({ x: x + i * 0.36, y: 0.02, z: z + i * 0.17 })));
    action = createFlames(jets, { uTime: uniforms.uClock, uFocus: shared.uFocus }, { high: false, size: 1.8, power: 0.32 });
  } else {
    const blades = hazard.kind === "blades";
    const parts = [];
    for (const { x, z } of points) for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) {
      const piece = blades ? new THREE.ConeGeometry(0.22, 1.02, 4).scale(0.36, 1, 1)
        : new THREE.DodecahedronGeometry(0.11 + 0.035 * (i + j)).scale(1, 0.52, 1);
      parts.push(place(piece, x + i * 0.5, blades ? 0.51 : 0.42 + i * j * 0.22, z + j * 0.42, blades ? 0 : j));
    }
    action = new THREE.Mesh(mergeGeometries(parts), materials.prop({
      color: blades ? "#dedde4" : "#776b54", emissive: blades ? "#725c3c" : "#302319", flatShading: true, transparent: true, depthWrite: false,
    }, "trap-action"));
    action.renderOrder = 8;
  }
  group.add(action);
  group.userData.update = (time) => {
    const { phase, progress } = hazardPhase(hazard, time);
    const active = phase === "active";
    uniforms.uClock.value = time;
    uniforms.uProgress.value = progress;
    uniforms.uHeat.value = active ? 1 : phase === "warn" ? 0.25 + 0.75 * progress : 0;
    uniforms.uStrike.value = Number(active);
    action.visible = active;
    if (active && hazard.kind === "blades") action.scale.y = Math.min(1, 0.2 + progress * 10, 0.2 + (1 - progress) * 10);
    if (active && hazard.kind === "ledge") action.scale.y = 4 * progress * (1 - progress);
  };
  return group;
}

/** A slow veil of ground mist that catches the torchlight. */
export function createMist(shared) {
  const mist = new THREE.Mesh(new THREE.PlaneGeometry(90, 90).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    ...GLOW, uniforms: { ...shared },
    vertexShader: "varying vec3 vWorld; void main() { vWorld = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0); }",
    fragmentShader: /* glsl */`varying vec3 vWorld; uniform sampler2D uBake; uniform vec4 uBakeRect; uniform vec3 uTorch, uFocus; uniform float uTime; ${NOISE}
      void main() {
        vec4 torch = texture2D(uBake, (vWorld.xz - uBakeRect.xy) * uBakeRect.zw);
        vec2 p = vWorld.xz * 0.16; float t = uTime * 0.035;
        float n = noise2(p + vec2(t * 2.0, t)) * 0.55 + noise2(p * 2.3 - vec2(t * 3.0, t * 1.4)) * 0.3 + noise2(p * 5.1 + t * 4.0) * 0.15;
        float amount = smoothstep(0.42, 0.85, n) * 0.2 * smoothstep(40.0, 18.0, length(vWorld.xz - uFocus.xz));
        vec3 light = vec3(0.045, 0.06, 0.085) + uTorch * min(torch.z, 0.8) * 0.055;
        gl_FragColor = vec4(light * amount * 2.0, amount * 0.7);
        ${OUTPUT}
      }`,
  }));
  mist.position.y = 0.55;
  mist.frustumCulled = false;
  mist.renderOrder = 5;
  return mist;
}

const MIST_UNIFORMS = "uniform vec3 uFog, uSunlit, uSun, uFocus; uniform vec2 uFogRange; uniform float uTime;";

/** What lies under the drop: a sea of mist, with a thinner layer above it that slides against it as the camera moves. */
export function createAbyss(shared, { high }) {
  const uniforms = { ...shared }, group = new THREE.Group();
  const layer = (y, opaque) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(260, 260).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      uniforms, transparent: !opaque, depthWrite: opaque, defines: high ? { RICH_MIST: "" } : {},
      vertexShader: "varying vec3 vWorld; void main() { vWorld = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0); }",
      fragmentShader: /* glsl */`varying vec3 vWorld; ${MIST_UNIFORMS} ${NOISE} ${MIST}
        void main() {
          vec4 mist = mistAt(vWorld); vec2 p = vWorld.xz * 0.095 + uTime * vec2(0.012, 0.007);
          float billow = noise2(p) * 0.55 + noise2(p * 2.3 + 4.0) * 0.3 + noise2(p * 5.3 - uTime * 0.02) * 0.15;
          #ifdef RICH_MIST
            // Torn wisps drift over darker hollows, so even a small gap between walls shows depth.
            vec2 torn = vWorld.xz * 0.3 + (noise2(vWorld.xz * 0.23 + 9.0) - 0.5) * 0.7 - uTime * vec2(0.05, 0.02);
            billow = mix(billow, noise2(torn) * 0.5 + noise2(torn * 2.3 + 5.0) * 0.3 + noise2(torn * 5.1 + 2.0) * 0.2, 0.5);
          #endif
          gl_FragColor = vec4(mist.rgb * mix(0.3, 1.5, smoothstep(0.22, 0.78, billow)), ${opaque ? "1.0" : "smoothstep(0.42, 0.75, billow) * 0.6"});
          ${OUTPUT}
        }`,
    }));
    mesh.position.y = y;
    mesh.frustumCulled = false;
    mesh.renderOrder = opaque ? 1 : 4;
    group.add(mesh);
  };
  layer(-12.5, true);
  if (high) layer(-5.2, false);
  return group;
}

/** Sunlight standing in the haze. Each shaft turns about its own length to face the eye. */
export function createShafts(shafts, shared) {
  const uniforms = { ...shared }, geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.setAttribute("foot", new THREE.InstancedBufferAttribute(new Float32Array(shafts.flatMap(({ x, z, width, strength }) => [x, z, width, strength])), 4));
  geometry.instanceCount = shafts.length;
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    ...GLOW, uniforms,
    vertexShader: `attribute vec4 foot; uniform vec3 uSun; varying vec2 vPlace; varying vec2 vFoot; varying float vStrength; varying vec3 vWorld; void main() {
      vPlace = position.xy; vFoot = foot.xy; vStrength = foot.w;
      vec3 at = vec3(foot.x, 0.0, foot.y) + uSun * position.y * 17.0;
      at += normalize(cross(uSun, at - cameraPosition)) * position.x * foot.z * (0.75 + 0.25 * position.y);
      vWorld = at;
      gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0); }`,
    fragmentShader: /* glsl */`varying vec2 vPlace, vFoot; varying float vStrength; varying vec3 vWorld; uniform vec3 uSunlit, uFocus; uniform float uTime; ${NOISE}
      void main() {
        float across = 1.0 - vPlace.x * vPlace.x, streaks = 0.45 + 0.55 * noise2(vec2(vPlace.x * 3.2 + vFoot.x, uTime * 0.05 + vFoot.y));
        float amount = across * across * streaks * smoothstep(0.0, 0.16, vPlace.y) * smoothstep(1.0, 0.45, vPlace.y) * vStrength;
        // A shaft between the camera and the fight would wash out the hero, so it thins around that line of sight.
        vec3 sight = normalize(vWorld - cameraPosition), hero = uFocus + vec3(0.0, 1.0, 0.0) - cameraPosition;
        amount *= mix(0.12, 1.0, smoothstep(1.5, 7.0, length(hero - sight * dot(hero, sight))));
        gl_FragColor = vec4(uSunlit * amount, 0.0);
        ${OUTPUT}
      }`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 6;
  return mesh;
}

/** Relics and the shop's ware float above a flush stone seal, because actors can walk through them. */
export function createRelic(color, shared) {
  const group = new THREE.Group(), glow = new THREE.Color(color);
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.2).scale(0.8, 1.35, 0.8),
    new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.75, roughness: 0.2, metalness: 0.2, flatShading: true }));
  const cage = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.016, 8, 40), new THREE.MeshStandardMaterial({ color: "#b08d57", roughness: 0.35, metalness: 0.9 }));
  const cage2 = cage.clone();
  const seal = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    ...GLOW, uniforms: { uTime: shared.uTime, uColor: { value: glow } },
    vertexShader: "varying vec2 vUv; void main() { vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: /* glsl */`varying vec2 vUv; uniform float uTime; uniform vec3 uColor; ${NOISE}
      void main() {
        float d = length(vUv), a = atan(vUv.y, vUv.x) + uTime * 0.15;
        float ring = (1.0 - smoothstep(0.0, 0.026, abs(d - 0.72))) + (1.0 - smoothstep(0.0, 0.018, abs(d - 0.6))) * 0.7;
        ring += (1.0 - smoothstep(0.0, 0.03, abs(d - 0.66))) * step(0.6, fract(a * 12.0 / 6.28318));
        // Old carving: worn away in places, dark where it is cut, with only a little light left in it.
        float worn = smoothstep(0.34, 0.62, noise2(vUv * 4.3 + 7.0) * 0.65 + noise2(vUv * 13.0) * 0.35), breath = 0.8 + 0.2 * sin(uTime * 1.3 + noise2(vUv * 2.0) * 6.0);
        float glow = pow(max(0.0, 1.0 - d), 2.0) * 0.12, cut = min(ring, 1.0) * worn;
        gl_FragColor = vec4(uColor * (cut * 0.42 + glow) * breath, min(ring, 1.0) * (0.25 + 0.35 * worn));
        ${OUTPUT}
      }`,
  }));
  seal.position.y = 0.045;
  seal.renderOrder = 4;
  gem.castShadow = cage.castShadow = cage2.castShadow = true;
  group.add(gem, cage, cage2, seal);
  group.userData.update = (time) => {
    const y = 1 + Math.sin(time * 1.8) * 0.07;
    gem.position.y = cage.position.y = cage2.position.y = y;
    gem.rotation.y = time * 0.8;
    cage.rotation.set(time * 0.5, time * 0.9, 0);
    cage2.rotation.set(Math.PI / 2 - time * 0.4, 0, time * 0.7);
  };
  return group;
}

const EVENT_LIGHT = { shrine: "#63dfeb", ambush: "#c198ff", champion: "#ffd27a" };

// These are suspended apparitions, so actors can walk through them. The only
// permanent part of each site is the flush, weathered seal in the paving.
function emblem(kind, color) {
  const gold = "#b98c48", dark = "#302428", silver = "#dfd9bd", parts = [];
  const add = (geometry, tint, ...pose) => parts.push(painted(place(geometry, ...pose), tint));
  const bar = (w, h, d, tint, ...pose) => add(new THREE.BoxGeometry(w, h, d), tint, ...pose);
  if (kind === "shrine") {
    // A tall reliquary, framed by the halves of a pointed arch.
    add(new THREE.OctahedronGeometry(0.39).scale(0.72, 1.65, 0.72), color, 0, 0, 0);
    for (const side of [-1, 1]) {
      const arc = new THREE.CatmullRomCurve3([[-0.1, -0.83], [0.41, -0.31], [0.42, 0.3], [0, 0.94]]
        .map(([x, y]) => new THREE.Vector3(x * side, y, 0)));
      add(new THREE.TubeGeometry(arc, 16, 0.055, 6), gold, 0, 0, 0);
      add(new THREE.OctahedronGeometry(0.12), silver, side * 0.51, 0.08, 0);
    }
    add(new THREE.TorusGeometry(0.62, 0.025, 6, 32), gold, 0, 0, 0, 0.95);
  } else if (kind === "ambush") {
    // Iron straps over a barrel lid and a heavy seal on the front.
    bar(1.38, 0.62, 0.84, dark, 0, -0.16, 0);
    add(new THREE.CylinderGeometry(0.42, 0.42, 1.36, 16), "#71432d", 0, 0.12, 0, 0, 0, Math.PI / 2);
    for (const side of [-1, 1]) {
      const x = side * 0.52;
      bar(0.105, 0.65, 0.91, gold, x, -0.16, 0);
      add(new THREE.CylinderGeometry(0.454, 0.454, 0.105, 16), gold, x, 0.12, 0, 0, 0, Math.PI / 2);
    }
    for (const y of [-0.44, 0.1]) bar(1.43, 0.08, 0.9, gold, 0, y, 0);
    bar(0.32, 0.32, 0.08, gold, 0, 0.06, -0.48, 0, 0, Math.PI / 4);
    add(new THREE.OctahedronGeometry(0.16), color, 0, 0.06, -0.57);
  } else {
    // A downturned sword, with a swept guard and a faceted pommel.
    add(new THREE.CylinderGeometry(0.19, 0.12, 1.2, 4), silver, 0, -0.17, 0);
    add(new THREE.ConeGeometry(0.12, 0.33, 4), silver, 0, -0.93, 0, Math.PI);
    bar(0.15, 0.6, 0.14, dark, 0, 0.68, 0);
    for (const side of [-1, 1]) {
      bar(0.63, 0.11, 0.17, gold, side * 0.29, 0.44, 0, 0, 0, side * 0.32);
      add(new THREE.OctahedronGeometry(0.12), color, side * 0.59, 0.55, 0);
    }
    for (const y of [0.37, 1.01]) add(new THREE.OctahedronGeometry(0.2), gold, 0, y, 0);
    add(new THREE.TorusGeometry(0.64, 0.032, 6, 36), gold, 0, 0, 0.12);
  }
  return mergeGeometries(parts);
}

export function createEventSite(event, shared, materials) {
  const group = new THREE.Group(), color = EVENT_LIGHT[event.kind], point = worldAt(event.cell);
  group.position.set(point.x, 0, point.z);
  const metal = materials.prop({ vertexColors: true, roughness: 0.34, metalness: 0.6,
    emissive: color, transparent: true, depthWrite: false }, "site");
  const sign = new THREE.Mesh(emblem(event.kind, color), metal);
  const strength = { value: 1 };
  const seal = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 4.6).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    ...GLOW, side: THREE.FrontSide, uniforms: { ...shared, uStrength: strength, uColor: { value: new THREE.Color(color) } },
    vertexShader: `varying vec2 vUv; varying vec3 vWorld;
      void main() {
        vUv = uv * 2.0 - 1.0;
        vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
      }`,
    fragmentShader: /* glsl */`varying vec2 vUv; varying vec3 vWorld;
      uniform vec3 uColor, uBlastColor; uniform vec4 uBlast; uniform float uStrength, uTime; ${NOISE}
      float line(float d, float w) { return 1.0 - smoothstep(w * 0.4, w, abs(d)); }
      void main() {
        float r = length(vUv), angle = atan(vUv.y, vUv.x);
        float wear = 0.32 + noise2(vUv * 17.0) * 0.55 + noise2(vUv * 48.0) * 0.33;
        float fold = abs(fract(angle * 8.0 / 6.28318 + 0.5) - 0.5);
        float star = line(abs(r - 0.6) + fold * 0.55 - 0.3, 0.024);
        float carving = max(star, max(line(r - 0.72, 0.022), line(r - 0.47, 0.016)));
        float lights = line(r - 0.59, 0.035) * line(fold, 0.065);
        float spark = 0.7 + 0.3 * sin(uTime * 2.5 - angle * 4.0);
        float glow = (lights * 1.1 + star * spark * 0.52 + max(0.0, 1.0 - r) * 0.26) * uStrength;
        float stone = 1.0 - smoothstep(0.73, 0.83, r + 0.045 * wear);
        vec3 delta = uBlast.xyz - vWorld;
        vec3 bronze = vec3(0.19, 0.12, 0.051) * (1.0 + uBlastColor * uBlast.w / (1.0 + dot(delta, delta)));
        gl_FragColor = vec4((uColor * glow + bronze * carving) * wear, stone * 0.52 + carving * 0.4);
        ${OUTPUT}
      }`,
  }));
  seal.position.y = 0.035;
  seal.renderOrder = 4;
  sign.renderOrder = 7;
  group.add(seal, sign);
  group.userData.color = color;
  group.userData.update = (time, state = "untouched") => {
    const active = state === "active";
    sign.visible = state !== "used";
    strength.value = !sign.visible ? 0 : active ? 2 + 0.4 * Math.sin(time * 5) : 0.8;
    metal.emissiveIntensity = active ? 0.58 : 0.15;
    const near = Math.hypot(shared.uFocus.value.x - point.x, shared.uFocus.value.z - point.z);
    metal.opacity = 0.18 + 0.8 * THREE.MathUtils.smoothstep(near, 0.65, 2.1);
    sign.position.y = (active ? 1.78 : 1.31) + Math.sin(time * 1.7) * 0.1;
    sign.rotation.set(0.52, active ? time * 1.4 : 0.24 * Math.sin(time), event.kind === "champion" ? 0.38 : 0, "YXZ");
  };
  return group;
}

export function createPortal(shared) {
  const group = new THREE.Group();
  const veil = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 4.8).translate(0, 2.05, 0), new THREE.ShaderMaterial({
    ...GLOW, uniforms: { uTime: shared.uTime },
    vertexShader: "varying vec2 vUv; void main() { vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: /* glsl */`varying vec2 vUv; uniform float uTime; ${NOISE}
      void main() {
        float d = length(vUv), a = atan(vUv.y, vUv.x);
        float turn = a + d * 2.6 - uTime * 0.5;
        float swirl = noise2(vec2(cos(turn), sin(turn)) * (1.4 + d * 2.0) + vec2(d * 2.0 + uTime * 0.35, 3.0)) * 0.6 + noise2(vUv * vec2(3.2, 5.6) + vec2(sin(turn), uTime * -0.4)) * 0.4;
        float edge = 0.8 + 0.14 * (noise2(vUv * vec2(2.6, 4.2) + vec2(0.0, uTime * 0.3)) - 0.5) + 0.07 * (noise2(vUv * vec2(8.0, 13.0) - vec2(0.0, uTime * 0.6)) - 0.5);
        float inside = 1.0 - smoothstep(edge - 0.12, edge + 0.03, d), wisp = smoothstep(0.38, 0.8, swirl);
        float rim = smoothstep(edge - 0.2, edge - 0.03, d) * (1.0 - smoothstep(edge - 0.03, edge + 0.07, d)) * (0.3 + 0.9 * wisp);
        // A dark opening with grey mist turning in it; a little cold light comes from deep inside and frays at the rim.
        vec3 color = vec3(0.05, 0.075, 0.083) * inside * (0.25 + wisp * 1.3) + vec3(0.4, 0.55, 0.58) * rim * 0.62;
        color += vec3(0.17, 0.27, 0.29) * pow(max(0.0, 1.0 - d * 1.4), 2.0) * (0.4 + 0.5 * wisp);
        // Weighted by its alpha last, or the faint mist would come out too bright without post-processing.
        float cover = max(inside * 0.88, rim * 0.5);
        gl_FragColor = vec4(color / max(cover, 0.001), cover);
        ${OUTPUT}
        gl_FragColor.rgb *= cover;
      }`,
  }));
  // Leaning back towards the raised camera keeps the tall oval from flattening into a disc.
  veil.rotation.order = "YXZ";
  veil.rotation.x = -0.5;
  veil.renderOrder = 12;
  const seal = createRelic("#6d98a3", shared).children[3];
  seal.scale.setScalar(1.5);
  group.add(veil, seal);
  group.userData.update = (_time, yaw) => { veil.rotation.y = yaw + Math.PI; };
  return group;
}

export function createArrow() {
  const wood = painted(place(new THREE.CylinderGeometry(0.018, 0.018, 0.78, 6), 0, 0, 0, Math.PI / 2), "#8d6f4a");
  const head = painted(place(new THREE.ConeGeometry(0.05, 0.16, 4), 0, 0, 0.46, Math.PI / 2), "#c9d0d6");
  const vane = (turn) => painted(place(new THREE.BoxGeometry(0.004, 0.11, 0.2), 0, 0, -0.32, 0, 0, turn), "#d8cdb4");
  return new THREE.Mesh(mergeGeometries([wood, head, vane(0), vane(Math.PI / 2)]),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.2, emissive: "#6a5a3c", emissiveIntensity: 0.7 }));
}

/** A small pale core inside a churning, smoky shell, soft-edged so it reads as energy rather than a pebble. */
export function createBolt(shared) {
  return new THREE.Mesh(new THREE.SphereGeometry(0.3, 20, 14).scale(0.85, 0.85, 1.5), new THREE.ShaderMaterial({
    ...GLOW, side: THREE.FrontSide, uniforms: { uTime: shared.uTime },
    vertexShader: `varying float vFace; varying vec3 vSpot;
      void main() {
        vSpot = position;
        vec4 at = modelViewMatrix * vec4(position, 1.0);
        vFace = dot(normalize(normalMatrix * normal), normalize(-at.xyz));
        gl_Position = projectionMatrix * at;
      }`,
    fragmentShader: `varying float vFace; varying vec3 vSpot; uniform float uTime; ${NOISE}
      void main() {
        float churn = noise2(vSpot.xy * 9.0 + vec2(vSpot.z * 7.0 + uTime * 7.0, uTime * 3.0)) * 0.6 + noise2(vSpot.zy * 19.0 - uTime * 9.0) * 0.4;
        float glow = max(0.0, vFace), shell = pow(glow, 2.2) * smoothstep(0.2, 0.75, churn + glow * 0.3), core = smoothstep(0.88, 0.99, glow + (churn - 0.5) * 0.12);
        gl_FragColor = vec4(vec3(0.3, 0.22, 0.52) * shell * 0.8 + vec3(1.25, 1.12, 1.5) * core, max(shell * 0.45, core * 0.7));
        ${OUTPUT}
      }`,
  }));
}

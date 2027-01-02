import * as THREE from "../vendor/three/three.module.js";

export const SHADOW_ACTORS = 12;

/** Uniforms every material in the vault shares, so one write per frame reaches them all. */
export function createSharedUniforms() {
  const blank = new THREE.DataTexture(new Float32Array([0, 0, 0, 1]), 1, 1, THREE.RGBAFormat, THREE.FloatType);
  blank.needsUpdate = true;
  return {
    uBake: { value: blank }, uBakeRect: { value: new THREE.Vector4(0, 0, 1, 1) },
    uTorch: { value: new THREE.Color(1, 0.48, 0.18).multiplyScalar(9) }, uTime: { value: 0 },
    uForward: { value: new THREE.Vector2(0, 1) }, uFocus: { value: new THREE.Vector3() },
    uFog: { value: new THREE.Color(0.088, 0.122, 0.146) }, uSunlit: { value: new THREE.Color(0.33, 0.295, 0.23) }, uFogRange: { value: new THREE.Vector2(17, 66) },
    uSun: { value: new THREE.Vector3(17, 21, 20).normalize() },
    uBlast: { value: new THREE.Vector4() }, uBlastColor: { value: new THREE.Color() },
    uActors: { value: Array.from({ length: SHADOW_ACTORS }, () => new THREE.Vector4(0, 0, 0, 0)) },
    uArena: { value: new THREE.Vector4(0, 0, 0, 0) },
    uTheme: { value: 0 }, uStone: { value: new THREE.Color(1, 1, 1) }, uBelow: { value: new THREE.Color(0, 0, 0) },
    // How the arena is paved: 0 in rings, 1 in rows along the given direction, 2 in great broken wedges.
    uHall: { value: new THREE.Vector3(0, 0, 1) },
  };
}

export const NOISE = /* glsl */`
float hash21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise2(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1, 0)), f.x), mix(hash21(i + vec2(0, 1)), hash21(i + vec2(1, 1)), f.x), f.y);
}`;

/**
 * The arena's great flagstones, laid to suit its hall. Some are cracked, some gone, more so towards the rim. The floor
 * and the attack warnings both read them from here, so heat always rises through the gaps that are really there.
 * `within` is the distance to the stone's edge, `crack` the distance to a crack through it. Expects NOISE.
 */
export const SLABS = /* glsl */`uniform vec4 uArena; uniform vec3 uHall; uniform float uTheme;
struct Slab { float laid, id, other, within, crack, gone, aisle; vec2 cell, gap, along; };
Slab slabAt(vec2 p) {
  Slab s; vec2 q = p - uArena.xy; float d = length(q);
  s.laid = 1.0 - smoothstep(uArena.z * 0.86, uArena.z * 0.94, d + (noise2(p * 0.8) - 0.5) * 2.4);
  bool route = uTheme >= 2.0 && d >= uArena.z, bridge = route && uTheme == 3.0;
  bool rows = route || (uHall.x > 0.5 && uHall.x < 1.5), wedges = !route && uHall.x > 1.5;
  vec2 onward = route ? vec2(0.0, 1.0) : uHall.yz, across = vec2(-onward.y, onward.x);
  float deep = bridge ? 1.0 : rows ? 1.5 : wedges ? 2.1 : 1.2, wide;
  float ringAt = rows ? dot(q, onward) / deep + 60.0 : d / deep, ring = floor(ringAt), turnAt, place;
  if (rows) {
    wide = bridge ? 2.5 : 2.1;
    turnAt = dot(q, across) / wide + 60.5 + (bridge ? mod(ring, 2.0) * 0.5 : 0.0);
    place = floor(turnAt);
  }
  else {
    float many = max(5.0, floor((ring + 0.5) * deep * 6.28318 / (wedges ? 2.9 : 1.85)));
    turnAt = (atan(q.y, q.x) / 6.28318 + 0.5 + hash21(vec2(ring, 3.0))) * many; place = mod(floor(turnAt), many); wide = 6.28318 * d / many;
  }
  s.id = hash21(vec2(ring * 7.1 + 1.3, place * 3.7 + 0.9)); s.other = hash21(vec2(place * 5.3 + 2.1, ring * 1.9 + 4.0));
  s.cell = vec2(fract(ringAt), fract(turnAt)) - 0.5; s.gap = (0.5 - abs(s.cell)) * vec2(deep, wide);
  s.within = min(s.gap.x, s.gap.y) + (noise2(p * 2.7) - 0.5) * 0.09 + (noise2(p * 9.0) - 0.5) * 0.05 - 0.012;
  s.crack = s.other > (wedges ? 0.2 : 0.55) ? abs(noise2(p * 0.9 + s.id * 40.0) - 0.5) * 1.1 + abs(noise2(p * 6.0) - 0.5) * 0.06 : 1.0;
  s.gone = step(s.id, 0.07 + 0.42 * smoothstep(0.5, 0.92, d / uArena.z));
  if (route) {
    s.laid = smoothstep(uArena.z, uArena.z + 1.8, d);
    s.gone = step(s.id, bridge ? 0.13 : 0.05);
  }
  s.aisle = rows && place == 60.0 ? 1.0 : 0.0; s.along = rows ? onward : q / max(d, 0.01);
  return s;
}`;

/**
 * Mist that thickens below the floor and fills the drop. It is worked out from the view ray, so it needs no
 * depth texture and every surface agrees on it. Expects `uFog`, `uSunlit`, `uSun`, `uFogRange`, `uFocus` and `uTime`.
 */
export const MIST = /* glsl */`
uniform vec3 uBelow;
vec4 mistAt(vec3 p) {
  vec3 ray = p - cameraPosition; float far = length(ray), low = max(p.y, -16.0);
  float drift = noise2(p.xz * 0.075 + uTime * vec2(0.021, 0.013));
  #ifdef RICH_MIST
    drift = drift * 0.62 + noise2(p.xz * 0.21 + p.y * 0.12 - uTime * vec2(0.03, 0.017)) * 0.38;
  #endif
  // Exponential height fog, integrated along the ray from the eye.
  float through = (exp(-0.33 * low) - exp(-0.33 * cameraPosition.y)) / (0.33 * max(cameraPosition.y - low, 0.5)) * far;
  float amount = 1.0 - exp(-through * 0.026 * (0.35 + 1.3 * drift));
  amount += smoothstep(0.5, 0.85, drift) * 0.13 * exp(-abs(p.y) * 1.7);
  float reach = smoothstep(uFogRange.x, uFogRange.y, length(p.xz - uFocus.xz));
  amount = 1.0 - (1.0 - clamp(amount, 0.0, 1.0)) * (1.0 - reach * 0.92);
  float sunward = 0.5 + 0.5 * dot(normalize(ray.xz), normalize(uSun.xz));
  vec3 haze = mix(uFog, uSunlit, sunward * sunward * 0.62) * (0.8 + 0.4 * drift);
  haze += uBelow * smoothstep(0.0, 9.0, -low) * (0.55 + drift);
  return vec4(haze, amount);
}`;

/** Burns a figure away from noise-shaped edges; returns how close this point is to the burning edge. */
/** A cooled black crust split by hot seams, except in the chest and eyes, which stay fully lit. */
const MOLTEN = /* glsl */`
  vec2 seam = vec2(vBody.x + vBody.z * 0.7, vBody.y + vBody.z * 0.5) * 7.0;
  float ridge = min(abs(noise2(seam + 3.1) - 0.5), abs(noise2(seam * 1.7 + 11.0) - 0.5) * 1.3);
  float hot = smoothstep(0.055, 0.0, ridge) * (0.55 + 0.45 * noise2(vBody.xy * 3.0 + vec2(0.0, uTime * 0.6)));
  float core = max(smoothstep(0.3, 0.12, distance(vBody.xy, vec2(0.0, 1.31))) * step(0.0, vBody.z), step(1.58, vBody.y));
  diffuseColor.rgb = mix(vec3(0.012, 0.009, 0.009) + uGlow * hot * 0.75, diffuseColor.rgb * mix(0.4 + hot * 0.5, 1.0, step(1.58, vBody.y)), core);`;
const DISSOLVE = /* glsl */`
float dissolve() {
  if (uDissolve <= 0.0) return 0.0;
  float grain = noise2(vBody.xy * 11.0 + vBody.zx * 9.0) * 0.7 + noise2(vBody.zy * 27.0 + 3.0) * 0.3;
  if (grain < uDissolve * 1.05) discard;
  return 1.0 - smoothstep(0.0, 0.11, grain - uDissolve * 1.05);
}`;

const DYE = /* glsl */`
  float strongest = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)), weakest = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));
  float cloth = uDyed * smoothstep(0.35, 0.7, (strongest - weakest) / max(strongest, 0.001));
  diffuseColor.rgb = mix(diffuseColor.rgb, uCloth * strongest * 1.9, cloth);`;
/** A guardian at half its strength: what drives it glows through every crack, and the cracks keep moving. */
const FURY = /* glsl */`
  if (uFury.r + uFury.g > 0.001) {
    vec2 crack = vec2(vBody.x + vBody.z * 0.7, vBody.y + vBody.z * 0.5) * 5.0;
    float near = min(abs(noise2(crack + 3.1) - 0.5), abs(noise2(crack * 2.1 + 11.0) - 0.5) * 1.4);
    float open = smoothstep(0.42, 0.68, noise2(vBody.xy * 2.3 + vec2(vBody.z, -uTime * 0.35)));
    // Iron and stone split. Cloth only smoulders here and there.
    float splits = mix(0.12 * open, 0.35 + open, max(uStony, smoothstep(0.15, 0.6, metalnessFactor)));
    totalEmissiveRadiance += uFury * (smoothstep(0.04, 0.0, near) * splits * 2.3 + smoothstep(0.16, 0.0, near) * open * splits * 0.22);
  }`;
const actorFinish = (hostile, cloth = "1.0") => /* glsl */`
  // A stride stretches robes until their smoothed normals turn edge-on; the true surface angle keeps the rim on real outlines.
  vec3 toEye = normalize(vViewPosition);
  float slope = abs(dot(normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))), toEye));
  float rimAmount = pow(1.0 - clamp(max(dot(normal, toEye), slope), 0.0, 1.0), ${hostile ? "3.3" : "3.6"});
  vec3 upward = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
  // Seen from above, a figure is its head and shoulders: they catch the light, and the legs fall away into the ground.
  outgoingLight *= mix(0.6, 1.14, smoothstep(0.15, 1.45, vBody.y));
  // A light of their own from over the viewer's shoulder lifts everyone who fights off the ground they stand on.
  float lit = clamp(dot(normal, normalize(vec3(-0.5, 0.55, 0.67))) * 0.6 + 0.4, 0.0, 1.0);
  outgoingLight += diffuseColor.rgb * uKey * lit * lit;
  outgoingLight += uRim * rimAmount * (0.32 + 0.68 * clamp(dot(normal, upward) + 0.35, 0.0, 1.0)) * ${hostile ? "0.65" : "0.85"} * ${cloth};
  outgoingLight = mix(vec3(dot(outgoingLight, vec3(0.3, 0.59, 0.11))), outgoingLight, 0.4 + 0.6 * uCrowd) * uCrowd;
  // Brightest along the outline, so a struck figure keeps its shape and its own colours.
  float edge = 1.0 - clamp(max(dot(normal, toEye), slope), 0.0, 1.0);
  outgoingLight += uFlash * (outgoingLight * 0.65 + vec3(1.0, 0.72, 0.5) * (0.025 + 0.65 * edge * edge * edge));`;

const COMMON = /* glsl */`
uniform sampler2D uBake; uniform vec4 uBakeRect; uniform vec3 uTorch; uniform float uTime; uniform vec3 uFocus;
uniform vec3 uFog, uSunlit, uSun, uStone; uniform vec2 uFogRange; uniform vec4 uBlast; uniform vec3 uBlastColor;
varying vec3 vWorld; varying vec3 vSample;
${NOISE}
${MIST}
vec4 torchAt(vec3 p) { return texture2D(uBake, (p.xz - uBakeRect.xy) * uBakeRect.zw); }
float flicker(vec2 p) { return 0.93 + 0.05 * sin(uTime * 7.3 + p.x * 0.21) + 0.04 * sin(uTime * 11.7 + p.y * 0.17 + 1.3); }
/** Clouds let the sun through in slow pools, and it never leaves the fight. That is what draws the eye to it. */
float sunAt(vec3 p) {
  vec2 lands = p.xz - uSun.xz / uSun.y * p.y;
  float cloud = noise2(lands * 0.1 + uTime * vec2(0.016, 0.011)) * 0.68 + noise2(lands * 0.27 - uTime * vec2(0.012, 0.02)) * 0.32;
  float near = 1.0 - smoothstep(3.5, 13.0, length(p.xz - uFocus.xz));
  return mix(0.16, 1.0, max(smoothstep(0.4, 0.68, cloud), near));
}
/** How far a place belongs to the fight. The world beyond it sinks into dusk, but keeps its torchlight. */
float fightAt(vec3 p) { return 1.0 - smoothstep(6.0, 15.0, length(p.xz - uFocus.xz)); }
`;

const LIGHT = /* glsl */`
float sunshine = sunAt(vWorld) * SURROUNDINGS(0.7);
reflectedLight.directDiffuse *= sunshine; reflectedLight.directSpecular *= sunshine;
if (uBlast.w > 0.0) {
  vec3 toBlast = uBlast.xyz - vWorld; float gap = dot(toBlast, toBlast);
  float faces = dot(normal, normalize((viewMatrix * vec4(toBlast, 0.0)).xyz));
  reflectedLight.directDiffuse += diffuseColor.rgb * uBlastColor * uBlast.w * max(faces * 0.75 + 0.25, 0.0) / (1.0 + gap);
}
vec4 torch = torchAt(vSample);
#if defined( RE_Direct )
if (torch.z > 0.002) {
  vec2 flatDir = torch.xy / torch.z;
  float up = sqrt(max(0.06, 1.0 - dot(flatDir, flatDir))) * mix(1.0, 0.35, clamp(vWorld.y / 1.6, 0.0, 1.0));
  directLight.direction = normalize((viewMatrix * vec4(flatDir.x, up, flatDir.y, 0.0)).xyz);
  directLight.color = uTorch * torch.z * flicker(vWorld.xz) * torchShade(torch);
  directLight.visible = true;
  RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
}
#endif
#include <lights_fragment_end>
`;

const FINISH = /* glsl */`
vec4 mist = mistAt(vWorld);
outgoingLight = mix(outgoingLight, mist.rgb + uTorch * torch.z * 0.02, mist.a);
#include <opaque_fragment>
`;

/**
 * Opens a view past tall scenery. Follows the eye ray on to the ground and returns how much the point is in the way of
 * somewhere people could be standing near the hero. Shadows stay, so the building still feels present.
 */
const VEIL = (openness) => /* glsl */`
float veilAt(vec3 veiled) {
  vec3 ray = veiled - cameraPosition; vec2 lands = cameraPosition.xz + ray.xz * (cameraPosition.y - 0.5) / max(-ray.y, 0.05);
  float ground = smoothstep(0.3, 0.56, ${openness}) * smoothstep(0.95, 1.35, veiled.y) * step(ray.y, -0.05);
  return max(ground * (1.0 - smoothstep(12.0, 19.0, length(lands - uFocus.xz))), 1.0 - smoothstep(3.0, 6.0, length(ray)));
}`;

/** Whole stones draw back into the wall one after another. They stay opaque, so nothing is ever speckled. */
const STONE_VEIL = /* glsl */`
uniform sampler2D uBake; uniform vec4 uBakeRect; uniform vec3 uFocus;
${VEIL("texture2D(uBake, (lands - uBakeRect.xy) * uBakeRect.zw).w")}
vec3 withdrawn(vec3 point, vec3 middle) {
  float order = fract(sin(dot(middle, vec3(12.99, 78.23, 37.72))) * 4375.85) * 0.12;
  return mix(point, middle, smoothstep(0.38 + order, 0.52 + order, veilAt(middle)));
}`;

/** Trees and statues are cut along one clean, uneven edge. */
const CLEAN_CUT = /* glsl */`
{
  float cut = veilAt(vWorld) - 0.5 + (noise2(vWorld.xz * 0.9 + vWorld.y * 0.7) - 0.5) * 0.3;
  #ifdef SOFT_VEIL
    // Coverage changes across a single pixel, which smooths the edge without a dotted band.
    diffuseColor.a = clamp(0.5 - cut / max(fwidth(cut), 0.0001), 0.0, 1.0);
    if (diffuseColor.a < 0.02) discard;
  #else
    if (cut > 0.0) discard;
  #endif
}`;

/** Adds baked torchlight, corner darkening and distance haze to a standard material. */
function patch(material, shared, { key, vertexHead = "", vertex = "", sample = "", fragmentHead = "", shade = "return 1.0;", replace = {}, finish = "", uniforms = {}, veil = false, rich = false }) {
  if (rich) material.defines = { ...material.defines, RICH_MIST: "" };
  if (rich && veil) { material.defines.SOFT_VEIL = ""; material.alphaToCoverage = true; }
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vWorld; varying vec3 vSample; ${vertexHead}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>\n${vertex}`)
      .replace("#include <worldpos_vertex>", `#include <worldpos_vertex>
        vec4 placed = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          placed = instanceMatrix * placed;
        #endif
        vWorld = (modelMatrix * placed).xyz; vSample = vWorld; ${sample}`);
    let fragment = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${COMMON}\n#define SURROUNDINGS(dusk) ${finish ? "1.0" : "mix(dusk, 1.0, fightAt(vWorld))"}\n${fragmentHead}\nfloat torchShade(vec4 torch) { ${shade} }`)
      .replace("#include <lights_fragment_end>", LIGHT)
      .replace("#include <aomap_fragment>", `#include <aomap_fragment>
        float openness = mix(0.35, 1.0, torch.w) * surfaceOcclusion;
        reflectedLight.indirectDiffuse *= openness * SURROUNDINGS(0.55); reflectedLight.indirectSpecular *= openness;`)
      .replace("#include <opaque_fragment>", `${finish}\n${FINISH}`);
    if (veil) fragment = fragment.replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>\n${CLEAN_CUT}`)
      .replace("float torchShade(vec4 torch)", `${VEIL("torchAt(vec3(lands.x, 0.0, lands.y)).w")}\nfloat torchShade(vec4 torch)`);
    if (!fragment.includes("float surfaceOcclusion =")) fragment = fragment.replace("void main() {", "void main() {\nfloat surfaceOcclusion = 1.0;");
    for (const [from, to] of Object.entries(replace)) fragment = fragment.replace(from, to);
    shader.fragmentShader = fragment;
  };
  material.name = key.replaceAll("-", "_");
  material.customProgramCacheKey = () => key;
  return material;
}

/** Lowers any rock that would hide walkable ground from the current camera angle. Player position plays no part. */
const CUT = /* glsl */`
attribute vec2 top; attribute vec2 toward; uniform vec2 uForward; uniform sampler2D uBake; uniform vec4 uBakeRect;
float groundAt(vec2 p) { return smoothstep(0.3, 0.56, texture2D(uBake, (p - uBakeRect.xy) * uBakeRect.zw).w); }
float cutHeight() {
  float hidden = max(groundAt(position.xz + uForward * 1.0), groundAt(position.xz + uForward * 1.9));
  float faces = smoothstep(0.1, 0.62, dot(toward, uForward));
  return mix(top.y, top.x, max(faces, hidden));
}
`;

export function createMaterials(shared, textures, { high }) {
  const quality = high ? "high" : "low";
  const maps = (name) => ({ uColor: { value: textures[`${name}_color`] }, uNormalMap: { value: textures[`${name}_normal`] }, uArh: { value: textures[`${name}_arh`] } });
  const tileFree = high ? /* glsl */`
    // Blends two offset copies chosen by slow noise, so the photograph never repeats as a grid.
    vec4 loose(sampler2D map, vec2 uv, vec4 offsets, float mixing) {
      vec2 dx = dFdx(uv), dy = dFdy(uv);
      return mix(textureGrad(map, uv + offsets.xy, dx, dy), textureGrad(map, uv + offsets.zw, dx, dy), mixing);
    }
    vec4 pickOffsets(vec2 uv, out float mixing) {
      float k = noise2(uv * 0.55 + 5.0) * 9.0, i = floor(k), f = fract(k);
      mixing = smoothstep(0.32, 0.68, f);
      return vec4(sin(vec2(3.0, 7.0) * i), sin(vec2(3.0, 7.0) * (i + 1.0)));
    }` : /* glsl */`
    vec4 loose(sampler2D map, vec2 uv, vec4 offsets, float mixing) { return texture2D(map, uv); }
    vec4 pickOffsets(vec2 uv, out float mixing) { mixing = 0.0; return vec4(0.0); }`;

  const floor = patch(new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 }), shared, {
    rich: high, key: `floor-${quality}`,
    vertexHead: "attribute float way; varying float vWay;", vertex: "vWay = way;",
    uniforms: { ...maps("floor"), uGround: { value: textures.ground_color }, uGroundNormal: { value: textures.ground_normal }, uGroundArh: { value: textures.ground_arh },
      uSlab: { value: textures.stone_color }, uSlabNormal: { value: textures.stone_normal }, uSlabArh: { value: textures.stone_arh } },
    fragmentHead: `uniform sampler2D uColor, uNormalMap, uArh, uGround, uGroundNormal, uGroundArh, uSlab, uSlabNormal, uSlabArh;
      uniform vec4 uActors[${SHADOW_ACTORS}]; ${SLABS} ${tileFree}
      varying float vWay; vec3 floorNormal; float floorRough;
      float ringLine(float d, float r, float w) { return 1.0 - smoothstep(w * 0.45, w, abs(d - r)); }`,
    // Actors block torchlight, throwing a soft shadow away from the strongest fire.
    shade: `float light = 1.0; vec2 away = -torch.xy / max(length(torch.xy), 0.001);
      ${high ? `for (int i = 0; i < ${SHADOW_ACTORS}; i++) {
        vec4 a = uActors[i]; if (a.w <= 0.0) continue;
        vec2 d = vWorld.xz - a.xy; float along = dot(d, away), across = abs(dot(d, vec2(-away.y, away.x)));
        float width = a.z * (0.34 + max(0.0, along) * 0.16);
        light *= 1.0 - 0.72 * a.w * (1.0 - smoothstep(width * 0.4, width, across)) * smoothstep(-0.25, 0.05, along) * (1.0 - smoothstep(0.4, 2.3 * a.z, along));
      }` : ""} return light;`,
    replace: {
      "#include <map_fragment>": /* glsl */`
        vec2 uv = vec2(vWorld.x, -vWorld.z) / 3.7, dirtUv = vec2(vWorld.x, -vWorld.z) / 3.1;
        float mixing, dirtMixing; vec4 offsets = pickOffsets(uv, mixing);
        vec4 arh = loose(uArh, uv, offsets, mixing);
        vec3 stone = loose(uColor, uv, offsets, mixing).rgb;
        vec4 dirtOffsets = pickOffsets(dirtUv + 11.0, dirtMixing);
        vec3 dirt = loose(uGround, dirtUv, dirtOffsets, dirtMixing).rgb;
        vec4 dirtArh = loose(uGroundArh, dirtUv, dirtOffsets, dirtMixing);
        float edge = torchAt(vWorld).w;
        float patchy = noise2(vWorld.xz * 0.16) * 0.62 + noise2(vWorld.xz * 0.55 + 7.0) * 0.38;
        float arenaDistance = length(vWorld.xz - uArena.xy);
        float inArena = uArena.z > 0.0 ? 1.0 - smoothstep(uArena.z * 0.82, uArena.z, arenaDistance) : 0.0;
        float laid = 0.0, slab = 0.0, slabTone = 1.0; vec2 slabTilt = vec2(0.0); vec3 slabNormal = vec3(0.0, 0.0, 1.0);
        if (uArena.z > 0.0 && (arenaDistance < uArena.z || uTheme >= 2.0)) {
          Slab s = slabAt(vWorld.xz);
          laid = s.laid;
          slab = smoothstep(0.0, 0.06, s.within) * smoothstep(0.004, 0.026, s.crack) * (1.0 - s.gone) * laid;
          vec2 slabUv = vWorld.xz / 2.1 + vec2(s.id, s.other) * 9.0;
          vec3 slabArh = texture2D(uSlabArh, slabUv).rgb, face = texture2D(uSlab, slabUv).rgb;
          // A paler aisle leads to the throne.
          slabTone = 0.4 + 0.34 * s.other + 0.2 * s.aisle;
          if (uTheme == 3.0) slabTone = 0.21 + 0.24 * s.other;
          slabNormal = texture2D(uSlabNormal, slabUv).xyz * 2.0 - 1.0;
          float rounded = smoothstep(0.2, 0.0, s.within);
          vec2 lean = s.gap.x < s.gap.y ? s.along * sign(s.cell.x) : vec2(-s.along.y, s.along.x) * sign(s.cell.y);
          slabTilt = lean * rounded * 0.75 + (vec2(s.id, s.other) - 0.5) * 0.13;
          arh = mix(arh, vec4(slabArh, 1.0), slab); stone = mix(stone, face * slabTone, slab);
        }
        float cover = patchy + (1.0 - edge) * 0.42 - inArena * 0.5;
        float bank = smoothstep(0.7, 2.85, vWay + (patchy - 0.5) * 2.6);
        if (uTheme == 1.0) cover += (0.32 * bank - 0.22) * (1.0 - inArena);
        float soil = smoothstep(-0.12, 0.12, cover - 0.62 + (dirtArh.b - arh.b) * 0.24);
        soil = max(soil * (1.0 - slab * 0.75), laid * (1.0 - slab));
        float macro = 0.5 + 0.55 * noise2(vWorld.xz * 0.31 + 3.0) + 0.4 * noise2(vWorld.xz * 0.09 + 17.0);
        float grey = dot(stone, vec3(0.3, 0.59, 0.11));
        vec3 paving = mix(vec3(grey), stone, 0.3) * vec3(0.96, 1.0, 1.0) * 1.05;
        float dirtGrey = dot(dirt, vec3(0.3, 0.59, 0.11));
        vec3 loam = mix(vec3(dirtGrey), dirt, 0.4) * vec3(0.52, 0.5, 0.48);
        vec3 ground = mix(paving, loam, soil) * macro;
        float growth = smoothstep(0.5, 0.78, noise2(vWorld.xz * 0.27 + 71.0) * 0.7 + noise2(vWorld.xz * 1.9) * 0.3 + (1.0 - edge) * 0.25) * smoothstep(0.62, 0.3, mix(arh.b, 0.35, soil));
        if (uTheme == 1.0) {
          ground *= vec3(0.91, 1.0, 0.84);
          growth = min(1.0, growth * 1.4 + (0.22 * soil + 0.19) * bank * (1.0 - inArena));
        }
        if (uTheme < 2.0) ground = mix(ground, vec3(0.055, 0.062, 0.026) * (0.6 + arh.b), growth * 0.75);
        if (uTheme == 2.0) {
          // A dark marble processional way with a double brass fillet, worn through at the joints.
          float x = abs(vWorld.x - uArena.x);
          float aisle = (1.0 - smoothstep(2.94, 3.04, x)) * (1.0 - inArena);
          float inlay = max(ringLine(x, 2.79, 0.09), ringLine(x, 2.52, 0.045));
          float diamond = abs(x - 2.655) + abs(fract(vWorld.z / 1.5) - 0.5) * 1.5;
          inlay = max(inlay, ringLine(diamond, 0.23, 0.05));
          ground *= mix(vec3(0.74, 0.81, 0.9), vec3(0.36, 0.46, 0.57), aisle);
          float gilding = smoothstep(0.23, 0.69, noise2(vWorld.xz * 4.0) * 0.6 + patchy * 0.4);
          ground = mix(ground, vec3(0.34, 0.21, 0.084) * macro, inlay * slab * (1.0 - inArena) * gilding);
        }
        float binding = 0.0;
        if (uTheme == 3.0) {
          ground *= vec3(0.62, 0.62, 0.67);
          // A dark iron binding follows both roads, worn down through to the rust.
          float trace = vWay + (arh.b - 0.5) * 0.09;
          float exposed = smoothstep(0.18, 0.6, patchy + (arh.b - 0.5) * 0.6);
          binding = ringLine(trace, 1.72, 0.12) * slab * exposed * (1.0 - inArena);
          float bevel = ringLine(abs(trace - 1.72), 0.115, 0.042) * slab * (1.0 - inArena);
          ground *= mix(vec3(0.84, 0.92, 1.0), vec3(1.0, 0.8, 0.69), bank * (1.0 - inArena));
          ground = mix(ground, vec3(0.19, 0.09, 0.041) * macro, binding) * (1.0 - bevel * 0.45);
        }
        // Rain has gathered wherever the paving has sunk.
        float hollow = noise2(vWorld.xz * 0.21 + 31.0) * 0.78 + noise2(vWorld.xz * 0.83 + 9.0) * 0.22;
        float damp = smoothstep(0.48, 0.62, hollow), pool = smoothstep(0.6, 0.655, hollow - (mix(arh.b, dirtArh.b, soil) - 0.5) * 0.16);
        ground *= (1.0 - damp * 0.4) * (1.0 - pool * 0.5);
        surfaceOcclusion = mix(arh.r, dirtArh.r, soil);
        floorRough = mix(mix(mix(arh.g, dirtArh.g, soil), 0.42, damp * 0.7), 0.24, pool);
        floorRough = mix(floorRough, 0.34, binding);
        vec3 n1 = loose(uNormalMap, uv, offsets, mixing).xyz * 2.0 - 1.0, n2 = loose(uGroundNormal, dirtUv, dirtOffsets, dirtMixing).xyz * 2.0 - 1.0;
        n1 = mix(n1, vec3(slabNormal.xy + vec2(slabTilt.x, -slabTilt.y), slabNormal.z), slab);
        vec3 n = mix(n1, n2, soil); n.xy *= mix(mix(1.45, 0.9, damp), 0.03, pool);
        float carve = 0.0, rune = 0.0;
        if (inArena > 0.0) {
          vec2 q = vWorld.xz - uArena.xy; float angle = atan(q.y, q.x);
          float outer = uArena.z * 0.7, inner = uArena.z * 0.4;
          carve = max(max(ringLine(arenaDistance, outer, 0.09), ringLine(arenaDistance, outer - 0.75, 0.06)), max(ringLine(arenaDistance, inner, 0.08), ringLine(arenaDistance, 0.95, 0.06)));
          float sector = abs(fract(angle / 6.28318 * 24.0) - 0.5) * 6.28318 / 24.0 * arenaDistance;
          rune = (1.0 - smoothstep(0.02, 0.05, sector)) * step(outer - 0.75, arenaDistance) * step(arenaDistance, outer);
          float spoke = abs(fract(angle / 6.28318 * 8.0) - 0.5) * 6.28318 / 8.0 * arenaDistance;
          rune = max(rune, (1.0 - smoothstep(0.025, 0.06, spoke)) * step(0.95, arenaDistance) * step(arenaDistance, inner));
          carve = max(carve, rune) * smoothstep(0.3, 0.55, noise2(vWorld.xz * 0.9 + 4.0) * 0.6 + noise2(vWorld.xz * 3.7) * 0.4 + 0.08);
          // Two bands of paler stone ring the floor, so the arena is laid out like a building and not like a target.
          float band = smoothstep(0.12, 0.0, abs(arenaDistance - outer + 0.375) - 0.36) + smoothstep(0.12, 0.0, abs(arenaDistance - inner) - 0.3);
          ground *= 1.0 + band * 0.18 * (1.0 - soil) * (1.0 - pool);
          ground *= 1.0 - carve * 0.8; surfaceOcclusion *= 1.0 - carve * 0.5;
          float pulse = 0.55 + 0.45 * sin(uTime * 1.4 - arenaDistance * 0.55);
          float coals = smoothstep(0.38, 0.8, noise2(vWorld.xz * 2.3 + uTime * 0.1) * 0.6 + noise2(vWorld.xz * 6.1 - uTime * 0.16) * 0.4);
          totalEmissiveRadiance += vec3(1.0, 0.2, 0.035) * 0.55 * carve * uArena.w * pulse * coals * smoothstep(0.1, 0.5, arh.b + 0.15) * (1.0 - pool);
        }
        float contact = 1.0;
        for (int i = 0; i < ${SHADOW_ACTORS}; i++) { vec4 a = uActors[i]; contact *= 1.0 - 0.62 * a.w * (1.0 - smoothstep(0.1 * a.z, 0.62 * a.z, length(vWorld.xz - a.xy))); }
        surfaceOcclusion *= contact; ground *= mix(1.0, contact, 0.55);
        floorNormal = normalize(vec3(n.x, n.z, -n.y));
        diffuseColor.rgb = ground;`,
      "#include <roughnessmap_fragment>": "float roughnessFactor = clamp(floorRough, 0.12, 1.0);",
      // Lamps have no size, so a puddle would mirror each as a glowing ball.
      "#include <aomap_fragment>": "reflectedLight.directSpecular *= 0.09 / (0.09 + max(reflectedLight.directSpecular.r, reflectedLight.directSpecular.g));\n#include <aomap_fragment>",
      "#include <normal_fragment_maps>": "normal = normalize((viewMatrix * vec4(floorNormal, 0.0)).xyz);",
    },
  });

  const wall = patch(new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 }), shared, {
    rich: high, key: `wall-${quality}`, uniforms: maps("wall"),
    vertexHead: `${CUT} attribute float along; attribute float rise; varying vec3 vFace; varying float vAlong; varying float vTop;`,
    vertex: "float tall = cutHeight(); transformed.y = rise * tall; vTop = tall; vFace = normal; vAlong = along;",
    sample: "vSample = vWorld + vec3(normal.x, 0.0, normal.z) * 0.55;",
    fragmentHead: "uniform sampler2D uColor, uNormalMap, uArh; varying vec3 vFace; varying float vAlong; varying float vTop; vec3 wallNormal; float wallRough;",
    replace: {
      "#include <map_fragment>": /* glsl */`
        vec2 uv = abs(vFace.y) > 0.5 ? vWorld.xz / 3.4 : vec2(-vAlong, vWorld.y / 3.4);
        vec3 stone = texture2D(uColor, uv).rgb; vec3 arh = texture2D(uArh, uv).rgb;
        vec3 n = texture2D(uNormalMap, uv).xyz * 2.0 - 1.0; n.xy *= 1.25;
        float grey = dot(stone, vec3(0.3, 0.59, 0.11));
        float grime = smoothstep(0.9, 0.0, vWorld.y) * 0.45 + 0.3 * noise2(vec2(vWorld.x + vWorld.z, vWorld.y * 0.6) * 1.4);
        diffuseColor.rgb = mix(vec3(grey), stone, 0.5) * vec3(1.0, 0.98, 0.93) * (0.72 - 0.4 * grime) * (0.8 + 0.4 * noise2(vWorld.xz * 0.4));
        diffuseColor.rgb *= uStone;
        surfaceOcclusion = arh.r * (0.55 + 0.45 * smoothstep(0.0, 0.5, vWorld.y));
        wallRough = arh.g;
        vec3 up = vec3(0.0, 1.0, 0.0), face = normalize(vFace);
        wallNormal = abs(face.y) > 0.5 ? normalize(vec3(n.x, n.z, n.y)) : normalize(cross(up, face) * n.x + up * n.y + face * n.z);`,
      "#include <roughnessmap_fragment>": "float roughnessFactor = clamp(wallRough, 0.3, 1.0);",
      "#include <normal_fragment_maps>": "normal = normalize((viewMatrix * vec4(wallNormal, 0.0)).xyz);",
    },
  });

  const rock = patch(new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 }), shared, {
    rich: high, key: `rock-${quality}`, uniforms: maps("rock"),
    vertexHead: `${CUT} attribute float depth; varying float vDepth; varying vec3 vUp;`,
    vertex: "transformed.y = cutHeight(); vDepth = depth; vUp = normal;",
    fragmentHead: "uniform sampler2D uColor, uNormalMap, uArh; varying float vDepth; varying vec3 vUp; vec3 rockNormal; float rockRough;",
    replace: {
      "#include <map_fragment>": /* glsl */`
        // Projected from three sides, so steep faces are not smeared.
        vec3 slope = normalize(vUp), side = pow(abs(slope), vec3(4.0)); side /= side.x + side.y + side.z;
        vec2 flatUv = vec2(vWorld.x, -vWorld.z) / 4.6, acrossUv = vec2(vWorld.z, vWorld.y) / 4.6, alongUv = vec2(vWorld.x, vWorld.y) / 4.6;
        vec3 arh = texture2D(uArh, flatUv).rgb * side.y + texture2D(uArh, acrossUv).rgb * side.x + texture2D(uArh, alongUv).rgb * side.z;
        vec3 stone = texture2D(uColor, flatUv).rgb * side.y + texture2D(uColor, acrossUv).rgb * side.x + texture2D(uColor, alongUv).rgb * side.z;
        vec3 n = texture2D(uNormalMap, flatUv).xyz * 2.0 - 1.0, na = texture2D(uNormalMap, acrossUv).xyz * 2.0 - 1.0, nb = texture2D(uNormalMap, alongUv).xyz * 2.0 - 1.0;
        float grass = smoothstep(0.62, 0.9, slope.y) * smoothstep(0.35, 0.7, noise2(vWorld.xz * 0.6 + 8.0) * 0.7 + noise2(vWorld.xz * 2.7) * 0.3);
        diffuseColor.rgb = mix(vec3(dot(stone, vec3(0.3, 0.59, 0.11))), stone, 0.45) * vec3(1.08, 1.02, 0.94) * 1.5 * (0.6 + 0.7 * noise2(vWorld.xz * 0.5));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.085, 0.078, 0.036) * (0.5 + arh.b), grass * 0.8) * uStone;
        totalEmissiveRadiance += uBelow * smoothstep(0.0, 3.0, -vWorld.y) * arh.r;
        surfaceOcclusion = arh.r * mix(0.45, 0.9, smoothstep(-6.0, 0.0, vWorld.y)); rockRough = arh.g;
        rockNormal = normalize(slope + 1.5 * (vec3(n.x, 0.0, -n.y) * side.y + vec3(0.0, na.y, na.x) * side.x + vec3(nb.x, nb.y, 0.0) * side.z));`,
      "#include <roughnessmap_fragment>": "float roughnessFactor = clamp(rockRough, 0.4, 1.0);",
      "#include <normal_fragment_maps>": "normal = normalize((viewMatrix * vec4(rockNormal, 0.0)).xyz);",
    },
  });

  /** Depth material that lowers the same walls the camera sees lowered, so shadows match. */
  const terrainDepth = (kind) => {
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    depth.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, { uForward: shared.uForward, uBake: shared.uBake, uBakeRect: shared.uBakeRect });
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", `#include <common>\n${CUT}\n${kind === "wall" ? "attribute float rise;" : ""}`)
        .replace("#include <begin_vertex>", `#include <begin_vertex>\ntransformed.y = ${kind === "wall" ? "rise * " : ""}cutHeight();`);
    };
    depth.name = `depth_${kind}`;
    depth.customProgramCacheKey = () => `depth-${kind}`;
    return depth;
  };

  /** Loose props keep their own maps and only gain the shared lighting. */
  const prop = (parameters, key, tint = "", { veil = false, uniforms, fragmentHead } = {}) => patch(new THREE.MeshStandardMaterial(parameters), shared, {
    rich: high, key: `prop-${key}-${quality}`, sample: "vSample = vWorld;", veil, uniforms, fragmentHead,
    replace: tint ? { "#include <color_fragment>": `#include <color_fragment>\n${tint}` } : {},
  });

  /** Coursed stone: weather runs down it, and moss sits on every ledge. */
  const masonry = patch(new THREE.MeshStandardMaterial({ map: textures.stone_color, normalMap: textures.stone_normal, roughnessMap: textures.stone_arh, vertexColors: true, roughness: 1, metalness: 0 }), shared, {
    rich: high, key: `masonry-${quality}`, vertexHead: `attribute vec3 seat; varying vec3 vFacing; ${STONE_VEIL}`, vertex: "vFacing = normal; transformed = withdrawn(transformed, seat);", fragmentHead: "varying vec3 vFacing;",
    replace: {
      // A stone's faces are laid out separately, so its worn edges would smear the photograph. They take it from the world instead.
      "#include <normalmap_pars_fragment>": "vec2 stoneUv;\n#define vNormalMapUv stoneUv\n#include <normalmap_pars_fragment>",
      "#include <map_fragment>": /* glsl */`
        stoneUv = vMapUv;
        vec3 acrossX = dFdx(vWorld), acrossY = dFdy(vWorld);
        if (max(dot(dFdx(vMapUv), dFdx(vMapUv)), dot(dFdy(vMapUv), dFdy(vMapUv))) > 0.8 * max(dot(acrossX, acrossX), dot(acrossY, acrossY))) {
          vec3 facet = abs(cross(acrossX, acrossY));
          stoneUv = (facet.y > max(facet.x, facet.z) ? vWorld.xz : facet.x > facet.z ? vWorld.zy : vWorld.xy) / 1.7;
        }
        diffuseColor *= texture2D(map, stoneUv);`,
      "#include <roughnessmap_fragment>": "float roughnessFactor = roughness * texture2D(roughnessMap, stoneUv).g;",
      "#include <color_fragment>": /* glsl */`#include <color_fragment>
        diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))), diffuseColor.rgb, 0.4) * vec3(1.0, 1.0, 0.96) * 0.86;
        float stain = noise2(vec2(vWorld.x + vWorld.z, vWorld.y * 0.16) * 1.7) * 0.6 + noise2(vec2(vWorld.x - vWorld.z, vWorld.y * 0.3) * 4.3) * 0.4;
        diffuseColor.rgb *= mix(1.12, 0.5, smoothstep(0.42, 0.78, stain)) * mix(0.55, 1.0, smoothstep(-0.2, 1.1, vWorld.y + noise2(vWorld.xz * 1.6) * 0.6));
        float moss = smoothstep(0.35, 0.95, vFacing.y + (noise2(vWorld.xz * 2.6 + vWorld.y) - 0.5) * 1.1) * smoothstep(0.35, 0.65, noise2(vWorld.xz * 0.33 + 60.0));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.06, 0.068, 0.028), moss * 0.8) * uStone;`,
    },
  });

  const grass = patch(new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, side: THREE.DoubleSide }), shared, {
    rich: high, key: `grass-${quality}`, vertexHead: "attribute vec2 tone; varying vec2 vTone; uniform float uTime;",
    vertex: `vTone = tone; vec2 root = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xz;
      float gust = sin(uTime * 1.5 + root.x * 0.5 + root.y * 0.35) * 0.6 + sin(uTime * 3.7 + root.x * 1.9) * 0.4;
      transformed.xz += vec2(0.05, 0.03) * tone.y * tone.y * (gust + 0.6);`,
    fragmentHead: "varying vec2 vTone;",
    replace: { "#include <color_fragment>": "#include <color_fragment>\ndiffuseColor.rgb = mix(vec3(0.07, 0.068, 0.03), vec3(0.3, 0.24, 0.12), vTone.y) * vTone.x * (0.65 + 0.7 * noise2(vWorld.xz * 0.4));",
      "#include <normal_fragment_begin>": "vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;" },
  });

  return {
    quality, floor, masonry, grass, wall, rock, wallDepth: terrainDepth("wall"), rockDepth: terrainDepth("rock"), prop,
    /** Skinned figures bring baked maps; this adds the shared torchlight, hit flash, dissolve and rim light. */
    figure(source, { hostile = false, toMetres = new THREE.Matrix4(), affix, molten = false } = {}) {
      const uniforms = { uFlash: { value: 0 }, uCrowd: { value: 1 }, uDissolve: { value: 0 }, uRim: { value: new THREE.Color(affix?.light ?? (hostile ? "#b9b4b4" : "#8fb4dc")).multiplyScalar(affix ? 2.4 : 1) }, uCloth: { value: new THREE.Color(affix?.cloth ?? "#000000") }, uDyed: { value: affix ? 1 : 0 }, uFury: { value: new THREE.Color(0, 0, 0) }, uStony: { value: molten ? 1 : 0 }, uKey: { value: new THREE.Color(hostile ? "#ffdcc0" : "#e6ecff").multiplyScalar(hostile ? 0.42 : 1.25) }, uToMetres: { value: toMetres } };
      const { map, normalMap, roughnessMap } = source;
      const material = patch(new THREE.MeshStandardMaterial({ map, normalMap, roughnessMap, metalnessMap: roughnessMap, aoMap: roughnessMap, roughness: 1, metalness: 1, side: THREE.DoubleSide }), shared, {
        rich: high, key: `figure-${quality}-${hostile}`, uniforms,
        vertexHead: "uniform mat4 uToMetres; varying vec3 vBody;", vertex: "vBody = (uToMetres * vec4(position, 1.0)).xyz;",
        fragmentHead: `uniform float uFlash, uCrowd, uDissolve, uDyed, uStony; uniform vec3 uRim, uKey, uCloth, uFury; varying vec3 vBody; ${DISSOLVE}`,
        replace: {
          // Only cloth has a strong colour of its own, so only cloth takes the dye.
          "#include <map_fragment>": `#include <map_fragment>\n${hostile ? DYE : ""}\nfloat emberEdge = dissolve();\ndiffuseColor.rgb *= ${hostile ? "1.75" : "1.45"};`,
          // Polished steel catches the sun without turning into a strip of light.
          "#include <aomap_fragment>": "reflectedLight.directSpecular *= 0.8 / (0.8 + max(reflectedLight.directSpecular.r, reflectedLight.directSpecular.g));\n#include <aomap_fragment>",
          "#include <emissivemap_fragment>": `totalEmissiveRadiance += vec3(1.0, 0.32, 0.07) * emberEdge * 5.0;\n${hostile ? FURY : ""}`,
        },
        finish: actorFinish(hostile, "mix(0.3, 1.0, metalnessFactor)"),
      });
      material.userData.uniforms = uniforms;
      return material;
    },
    /** Eyes, runes, lava and crystals: bright enough to bloom, and they vanish with the rest of the figure. */
    glow(color, { strength = 3, molten = false, toMetres = new THREE.Matrix4() } = {}) {
      const uniforms = { uDissolve: { value: 0 }, uFlash: { value: 0 }, uTime: shared.uTime, uGlow: { value: new THREE.Color(color).multiplyScalar(strength) }, uToMetres: { value: toMetres } };
      const material = new THREE.MeshBasicMaterial({ color: "#ffffff" });
      material.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, uniforms);
        shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nuniform mat4 uToMetres; varying vec3 vBody;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvBody = (uToMetres * vec4(position, 1.0)).xyz;");
        shader.fragmentShader = shader.fragmentShader
          .replace("#include <common>", `#include <common>\n${NOISE}\nuniform float uDissolve, uTime; uniform vec3 uGlow; varying vec3 vBody; ${DISSOLVE}`)
          .replace("#include <color_fragment>", `dissolve(); float heat = noise2(vBody.xy * 9.0 + vec2(0.0, -uTime * 0.5)) * 0.6 + 0.7;
            diffuseColor.rgb = uGlow * heat * (0.9 + 0.1 * sin(uTime * 4.0));
            ${molten ? MOLTEN : ""}`);
      };
      material.name = molten ? "molten_glow" : "figure_glow";
      material.customProgramCacheKey = () => `figure-glow-${molten}`;
      material.userData.uniforms = uniforms;
      return material;
    },
    dispose() {
      for (const material of [floor, wall, rock, masonry, grass, this.wallDepth, this.rockDepth]) material.dispose();
    },
  };
}

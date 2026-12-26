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
    uFog: { value: new THREE.Color("#0a0c12") }, uFogRange: { value: new THREE.Vector2(15, 44) },
    uActors: { value: Array.from({ length: SHADOW_ACTORS }, () => new THREE.Vector4(0, 0, 0, 0)) },
    uArena: { value: new THREE.Vector4(0, 0, 0, 0) },
  };
}

export const NOISE = /* glsl */`
float hash21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise2(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1, 0)), f.x), mix(hash21(i + vec2(0, 1)), hash21(i + vec2(1, 1)), f.x), f.y);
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

const actorFinish = (hostile, cloth = "1.0") => /* glsl */`
  float rimAmount = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), ${hostile ? "3.3" : "3.6"});
  vec3 upward = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
  outgoingLight += uRim * rimAmount * (0.32 + 0.68 * clamp(dot(normal, upward) + 0.35, 0.0, 1.0)) * ${hostile ? "0.65" : "0.5"} * ${cloth};
  // Brightest along the outline, so a struck figure keeps its shape.
  float edge = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
  outgoingLight += uFlash * (outgoingLight * 0.9 + vec3(1.0, 0.72, 0.5) * (0.07 + 0.55 * edge * edge));`;

const COMMON = /* glsl */`
uniform sampler2D uBake; uniform vec4 uBakeRect; uniform vec3 uTorch; uniform float uTime; uniform vec3 uFocus;
uniform vec3 uFog; uniform vec2 uFogRange;
varying vec3 vWorld; varying vec3 vSample;
${NOISE}
vec4 torchAt(vec3 p) { return texture2D(uBake, (p.xz - uBakeRect.xy) * uBakeRect.zw); }
float flicker(vec2 p) { return 0.93 + 0.05 * sin(uTime * 7.3 + p.x * 0.21) + 0.04 * sin(uTime * 11.7 + p.y * 0.17 + 1.3); }
`;

const LIGHT = /* glsl */`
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
float focusDistance = length(vWorld.xz - uFocus.xz);
float haze = smoothstep(uFogRange.x, uFogRange.y, focusDistance);
vec3 hazeColor = uFog + uTorch * torch.z * 0.006;
outgoingLight = mix(outgoingLight, hazeColor, haze * 0.94);
#include <opaque_fragment>
`;

/** Adds baked torchlight, corner darkening and distance haze to a standard material. */
function patch(material, shared, { key, vertexHead = "", vertex = "", sample = "", fragmentHead = "", shade = "return 1.0;", replace = {}, finish = "", uniforms = {} }) {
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
      .replace("#include <common>", `#include <common>\n${COMMON}\n${fragmentHead}\nfloat torchShade(vec4 torch) { ${shade} }`)
      .replace("#include <lights_fragment_end>", LIGHT)
      .replace("#include <aomap_fragment>", `#include <aomap_fragment>
        float openness = mix(0.35, 1.0, torch.w) * surfaceOcclusion;
        reflectedLight.indirectDiffuse *= openness; reflectedLight.indirectSpecular *= openness;`)
      .replace("#include <opaque_fragment>", `${finish}\n${FINISH}`);
    if (!fragment.includes("float surfaceOcclusion =")) fragment = fragment.replace("void main() {", "void main() {\nfloat surfaceOcclusion = 1.0;");
    for (const [from, to] of Object.entries(replace)) fragment = fragment.replace(from, to);
    shader.fragmentShader = fragment;
  };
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
    key: `floor-${quality}`,
    uniforms: { ...maps("floor"), uGround: { value: textures.ground_color }, uGroundNormal: { value: textures.ground_normal }, uGroundArh: { value: textures.ground_arh } },
    fragmentHead: `uniform sampler2D uColor, uNormalMap, uArh, uGround, uGroundNormal, uGroundArh;
      uniform vec4 uActors[${SHADOW_ACTORS}]; uniform vec4 uArena; ${tileFree}
      vec3 floorNormal; float floorRough;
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
        float cover = patchy + (1.0 - edge) * 0.42 - inArena * 0.5;
        float soil = smoothstep(-0.12, 0.12, cover - 0.62 + (dirtArh.b - arh.b) * 0.24);
        float macro = 0.72 + 0.5 * noise2(vWorld.xz * 0.31 + 3.0);
        float grey = dot(stone, vec3(0.3, 0.59, 0.11));
        vec3 paving = mix(vec3(grey), stone, 0.42) * vec3(0.96, 1.0, 1.06) * 1.25;
        float dirtGrey = dot(dirt, vec3(0.3, 0.59, 0.11));
        vec3 loam = mix(vec3(dirtGrey), dirt, 0.55) * vec3(0.62, 0.56, 0.52);
        vec3 ground = mix(paving, loam, soil) * macro;
        float damp = smoothstep(0.56, 0.74, noise2(vWorld.xz * 0.23 + 31.0)) * (1.0 - soil) * smoothstep(0.75, 0.35, arh.b);
        ground *= 1.0 - damp * 0.42;
        surfaceOcclusion = mix(arh.r, dirtArh.r, soil);
        floorRough = mix(mix(arh.g, dirtArh.g, soil), 0.36, damp * 0.8);
        vec3 n1 = loose(uNormalMap, uv, offsets, mixing).xyz * 2.0 - 1.0, n2 = loose(uGroundNormal, dirtUv, dirtOffsets, dirtMixing).xyz * 2.0 - 1.0;
        vec3 n = mix(n1, n2, soil); n.xy *= mix(1.3, 0.6, damp);
        float carve = 0.0, rune = 0.0;
        if (inArena > 0.0) {
          vec2 q = vWorld.xz - uArena.xy; float angle = atan(q.y, q.x);
          float outer = uArena.z * 0.72, inner = uArena.z * 0.4;
          carve = max(max(ringLine(arenaDistance, outer, 0.09), ringLine(arenaDistance, outer - 0.75, 0.06)), max(ringLine(arenaDistance, inner, 0.08), ringLine(arenaDistance, 0.95, 0.06)));
          float sector = abs(fract(angle / 6.28318 * 24.0) - 0.5) * 6.28318 / 24.0 * arenaDistance;
          rune = (1.0 - smoothstep(0.02, 0.05, sector)) * step(outer - 0.75, arenaDistance) * step(arenaDistance, outer);
          float spoke = abs(fract(angle / 6.28318 * 8.0) - 0.5) * 6.28318 / 8.0 * arenaDistance;
          rune = max(rune, (1.0 - smoothstep(0.025, 0.06, spoke)) * step(0.95, arenaDistance) * step(arenaDistance, inner));
          carve = max(carve, rune) * smoothstep(0.3, 0.55, noise2(vWorld.xz * 0.9 + 4.0) * 0.6 + noise2(vWorld.xz * 3.7) * 0.4 + 0.08);
          ground *= 1.0 - carve * 0.82;
          float pulse = 0.55 + 0.45 * sin(uTime * 1.4 - arenaDistance * 0.55);
          float coals = smoothstep(0.38, 0.8, noise2(vWorld.xz * 2.3 + uTime * 0.1) * 0.6 + noise2(vWorld.xz * 6.1 - uTime * 0.16) * 0.4);
          totalEmissiveRadiance += vec3(1.0, 0.2, 0.035) * carve * uArena.w * (0.05 + pulse * coals * 1.1) * smoothstep(0.1, 0.5, arh.b + 0.15);
        }
        float contact = 1.0;
        for (int i = 0; i < ${SHADOW_ACTORS}; i++) { vec4 a = uActors[i]; contact *= 1.0 - 0.62 * a.w * (1.0 - smoothstep(0.1 * a.z, 0.62 * a.z, length(vWorld.xz - a.xy))); }
        surfaceOcclusion *= contact; ground *= mix(1.0, contact, 0.55);
        floorNormal = normalize(vec3(n.x, n.z, -n.y));
        diffuseColor.rgb = ground;`,
      "#include <roughnessmap_fragment>": "float roughnessFactor = clamp(floorRough, 0.12, 1.0);",
      "#include <normal_fragment_maps>": "normal = normalize((viewMatrix * vec4(floorNormal, 0.0)).xyz);",
    },
  });

  const wall = patch(new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 }), shared, {
    key: `wall-${quality}`, uniforms: maps("wall"),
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
        diffuseColor.rgb = mix(vec3(grey), stone, 0.5) * vec3(0.92, 0.97, 1.05) * (0.62 - 0.36 * grime) * (0.8 + 0.4 * noise2(vWorld.xz * 0.4));
        surfaceOcclusion = arh.r * (0.55 + 0.45 * smoothstep(0.0, 0.5, vWorld.y));
        wallRough = arh.g;
        vec3 up = vec3(0.0, 1.0, 0.0), face = normalize(vFace);
        wallNormal = abs(face.y) > 0.5 ? normalize(vec3(n.x, n.z, n.y)) : normalize(cross(up, face) * n.x + up * n.y + face * n.z);`,
      "#include <roughnessmap_fragment>": "float roughnessFactor = clamp(wallRough, 0.3, 1.0);",
      "#include <normal_fragment_maps>": "normal = normalize((viewMatrix * vec4(wallNormal, 0.0)).xyz);",
    },
  });

  const rock = patch(new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 }), shared, {
    key: `rock-${quality}`, uniforms: maps("rock"),
    vertexHead: `${CUT} attribute float depth; varying float vDepth; varying vec3 vUp;`,
    vertex: "transformed.y = cutHeight(); vDepth = depth; vUp = normal;",
    fragmentHead: "uniform sampler2D uColor, uNormalMap, uArh; varying float vDepth; varying vec3 vUp; vec3 rockNormal; float rockRough;",
    replace: {
      "#include <map_fragment>": /* glsl */`
        vec2 uv = vec2(vWorld.x, -vWorld.z) / 4.6; vec3 arh = texture2D(uArh, uv).rgb;
        vec3 n = texture2D(uNormalMap, uv).xyz * 2.0 - 1.0; n.xy *= 1.6;
        float fade = smoothstep(3.6, 0.0, vDepth);
        diffuseColor.rgb = texture2D(uColor, uv).rgb * vec3(1.0, 1.04, 1.12) * mix(0.14, 1.35, fade) * (0.7 + 0.6 * noise2(vWorld.xz * 0.5));
        surfaceOcclusion = arh.r * mix(0.12, 0.8, fade); rockRough = arh.g;
        rockNormal = normalize(normalize(vUp) + vec3(n.x, 0.0, -n.y));`,
      "#include <roughnessmap_fragment>": "float roughnessFactor = clamp(rockRough, 0.4, 1.0);",
      "#include <normal_fragment_maps>": "normal = normalize((viewMatrix * vec4(rockNormal, 0.0)).xyz);",
    },
    finish: "outgoingLight *= mix(0.1, 1.0, smoothstep(6.4, 1.0, vDepth));",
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
    depth.customProgramCacheKey = () => `depth-${kind}`;
    return depth;
  };

  /** Loose props keep their own maps and only gain the shared lighting. */
  const prop = (parameters, key, tint = "") => patch(new THREE.MeshStandardMaterial(parameters), shared, {
    key: `prop-${key}-${quality}`, sample: "vSample = vWorld;",
    replace: tint ? { "#include <color_fragment>": `#include <color_fragment>\n${tint}` } : {},
  });

  return {
    quality, floor, wall, rock, wallDepth: terrainDepth("wall"), rockDepth: terrainDepth("rock"), prop,
    /** Skinned figures bring baked maps; this adds the shared torchlight, hit flash, dissolve and rim light. */
    figure(source, { hostile = false, toMetres = new THREE.Matrix4() } = {}) {
      const uniforms = { uFlash: { value: 0 }, uDissolve: { value: 0 }, uRim: { value: new THREE.Color(hostile ? "#b9b4b4" : "#8fb4dc") }, uToMetres: { value: toMetres } };
      const { map, normalMap, roughnessMap } = source;
      const material = patch(new THREE.MeshStandardMaterial({ map, normalMap, roughnessMap, metalnessMap: roughnessMap, aoMap: roughnessMap, roughness: 1, metalness: 1, side: THREE.DoubleSide }), shared, {
        key: `figure-${quality}-${hostile}`, uniforms,
        vertexHead: "uniform mat4 uToMetres; varying vec3 vBody;", vertex: "vBody = (uToMetres * vec4(position, 1.0)).xyz;",
        fragmentHead: `uniform float uFlash, uDissolve; uniform vec3 uRim; varying vec3 vBody; ${DISSOLVE}`,
        replace: {
          "#include <map_fragment>": `#include <map_fragment>\nfloat emberEdge = dissolve();\ndiffuseColor.rgb *= ${hostile ? "1.75" : "1.45"};`,
          "#include <emissivemap_fragment>": "totalEmissiveRadiance += vec3(1.0, 0.32, 0.07) * emberEdge * 5.0;",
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
      material.customProgramCacheKey = () => `figure-glow-${molten}`;
      material.userData.uniforms = uniforms;
      return material;
    },
    dispose() {
      for (const material of [floor, wall, rock, this.wallDepth, this.rockDepth]) material.dispose();
    },
  };
}

import * as THREE from "../vendor/three/three.module.js";
import { NOISE } from "./materials.mjs";

const BAND = 4;

/**
 * Camera-facing soft quads and ribbons in one draw call, with the same interface as the template's
 * WebGL soft batch so effects written for it run unchanged. Smoke, chips, splinters and blade trails are lit by the
 * scene: the sun with its shadows, the braziers' baked light and the dim sky.
 */
export function createSoftBatch({ maxQuads = 512, shared = {} } = {}) {
  const position = new THREE.BufferAttribute(new Float32Array(maxQuads * 12), 3).setUsage(THREE.DynamicDrawUsage);
  const shape = new THREE.BufferAttribute(new Float32Array(maxQuads * 8), 2).setUsage(THREE.DynamicDrawUsage);
  const color = new THREE.BufferAttribute(new Float32Array(maxQuads * 16), 4).setUsage(THREE.DynamicDrawUsage);
  const look = new THREE.BufferAttribute(new Float32Array(maxQuads * 12), 3).setUsage(THREE.DynamicDrawUsage);
  const index = new Uint16Array(maxQuads * 6);
  for (let i = 0; i < maxQuads; i++) index.set([0, 1, 2, 0, 2, 3].map((k) => k + i * 4), i * 6);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", position);
  geometry.setAttribute("shape", shape);
  geometry.setAttribute("tint", color);
  geometry.setAttribute("look", look);
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  geometry.setDrawRange(0, 0);
  const material = new THREE.ShaderMaterial({
    name: "effects",
    lights: true,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights), uBake: { value: null }, uBakeRect: { value: new THREE.Vector4() },
      uTorch: { value: new THREE.Color() }, uSun: { value: new THREE.Vector3(0, 1, 0) }, ...shared,
      uGain: { value: 1.6 }, uBandLift: { value: 1.9 } },
    vertexShader: `attribute vec2 shape; attribute vec4 tint; attribute vec3 look; uniform float uBandLift; uniform vec3 uSun;
      varying vec2 vShape; varying vec4 vTint; varying vec3 vLook; varying vec3 vWorld; varying vec3 vSunSeen;
      #include <common>
      #include <shadowmap_pars_vertex>
      void main() {
        vShape = shape; vTint = tint; vLook = look; vWorld = position; vSunSeen = mat3(viewMatrix) * uSun;
        #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
          vDirectionalShadowCoord[0] = directionalShadowMatrix[0] * vec4(position, 1.0);
        #endif
        vec3 seen = (viewMatrix * vec4(position, 1.0)).xyz;
        // Bands move towards the eye along the view ray: nearby bodies cannot hide them, yet they stay put on screen.
        if (look.x > 3.5 && look.x < 4.5) seen *= 1.0 - uBandLift / max(length(seen), uBandLift * 2.0);
        gl_Position = projectionMatrix * vec4(seen, 1.0);
      }`,
    fragmentShader: `uniform float uGain; uniform sampler2D uBake; uniform vec4 uBakeRect; uniform vec3 uTorch;
      varying vec2 vShape; varying vec4 vTint; varying vec3 vLook; varying vec3 vWorld; varying vec3 vSunSeen;
      #include <common>
      #include <shadowmap_pars_fragment>
      ${NOISE}
      float sunAt() {
        #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
          DirectionalLightShadow sun = directionalLightShadows[0];
          return getShadow(directionalShadowMap[0], sun.shadowMapSize, sun.shadowIntensity, sun.shadowBias, sun.shadowRadius, vDirectionalShadowCoord[0]);
        #else
          return 0.6;
        #endif
      }
      vec3 lightAt(float facing) {
        float torch = min(texture2D(uBake, (vWorld.xz - uBakeRect.xy) * uBakeRect.zw).z, 0.8);
        return vec3(0.16, 0.19, 0.23) + vec3(1.0, 0.89, 0.75) * 1.15 * facing * sunAt() + uTorch * torch * 0.22;
      }
      void main() {
        float form = vLook.x, seed = vLook.y, age = vLook.z, r2 = dot(vShape, vShape), fall = max(0.0, 1.0 - r2);
        // The tint is premultiplied; alpha below its brightness makes the quad glow instead of cover.
        if (form < 0.5) gl_FragColor = vec4(vTint.rgb * uGain, vTint.a) * fall * fall;
        else if (form < 1.5) {
          // Smoke: a loose cloud that thins into the ground and tears into wisps as it ages. It scatters light, so shade dims it less.
          vec2 p = vShape * 1.7 + seed * 37.0 + vec2(0.0, -age * 0.7);
          float billow = noise2(p * 1.6) * 0.58 + noise2(p * 3.7 + 5.0) * 0.28 + noise2(p * 8.1 + 9.0) * 0.14;
          float body = smoothstep(0.42 + age * 0.26, 1.02 + age * 0.1, billow + fall * 0.4) * fall * smoothstep(0.0, 0.4, vWorld.y);
          vec3 bulge = normalize(vec3(vShape + (billow - 0.5) * 0.9, sqrt(fall) + 0.35));
          gl_FragColor = vec4(vTint.rgb * (lightAt(0.3 + 0.4 * max(0.0, dot(bulge, vSunSeen))) + 0.2), vTint.a) * body;
        } else if (form < 3.5) {
          // Debris: a tumbling shard with straight broken sides, or a splinter that points along its flight.
          float cut, facing;
          if (form < 2.5) {
            float turn = seed * 40.0 + (seed - 0.5) * 26.0 * age, c = cos(turn), s = sin(turn);
            vec2 p = mat2(c, s, -s, c) * vShape; p.y /= 0.45 + 0.55 * abs(cos(turn * 0.7 + seed * 9.0));
            cut = 0.0;
            for (int i = 0; i < 5; i++) {
              float side = float(i) * 1.2566 + hash21(vec2(seed * 91.0, float(i))) * 0.7;
              cut = max(cut, dot(p, vec2(cos(side), sin(side))) / (0.42 + 0.36 * hash21(vec2(float(i) + 7.0, seed * 53.0))));
            }
            facing = 0.3 + 0.7 * abs(sin(turn * 0.7 + seed * 5.0));
          } else {
            cut = abs(vShape.x) / max(0.04, 0.75 * (1.0 - vShape.y * vShape.y) * (0.7 + 0.3 * sin(vShape.y * 5.0 + seed * 20.0)));
            facing = 0.55 + 0.3 * vShape.x;
          }
          float soft = max(fwidth(cut), 0.02);
          gl_FragColor = vec4(vTint.rgb * lightAt(facing), vTint.a) * (1.0 - smoothstep(1.0 - soft, 1.0, cut));
        } else if (form > 4.5) {
          // A narrow glint in a dark, broken lip. Premultiply after conversion on Low,
          // so the fading part of a skill's rim stays dim against pale paving.
          float grain = noise2(vWorld.xz * 19.0);
          float edge = abs(vShape.x + (grain - 0.5) * 0.38);
          float core = 1.0 - smoothstep(0.12, 0.68, edge);
          vec3 metal = vTint.rgb / max(0.001, vTint.a);
          gl_FragColor = vec4(metal * (0.03 + core * (0.7 + 0.55 * grain)), vTint.a * (1.0 - smoothstep(0.7, 1.0, edge)));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          gl_FragColor.rgb *= gl_FragColor.a;
          return;
        } else {
          // Blade trails: a sheen on moving steel, drawn out into fine streaks along the sweep.
          float streaks = 0.5 + 0.5 * noise2(vec2(vShape.x * 9.0, 3.0)) + 0.35 * (noise2(vec2(vShape.x * 27.0, 8.0)) - 0.5);
          gl_FragColor = vec4(vTint.rgb * uGain * streaks * (0.6 + 0.6 * sunAt()), vTint.a) * fall * fall;
        }
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  const object = new THREE.Mesh(geometry, material);
  object.frustumCulled = false;
  object.renderOrder = 20;
  object.receiveShadow = true;
  const right = { x: 1, y: 0, z: 0 }, up = { x: 0, y: 1, z: 0 }, forward = [0, 0, 1], linear = new THREE.Color();
  let count = 0;

  const vertex = (k, x, y, z, u, v, rgb, opacity, solid, form, seed, age) => {
    position.array[k * 3] = x; position.array[k * 3 + 1] = y; position.array[k * 3 + 2] = z;
    shape.array[k * 2] = u; shape.array[k * 2 + 1] = v;
    linear.setRGB(rgb[0], rgb[1], rgb[2], THREE.SRGBColorSpace);
    color.array[k * 4] = linear.r * opacity; color.array[k * 4 + 1] = linear.g * opacity; color.array[k * 4 + 2] = linear.b * opacity;
    color.array[k * 4 + 3] = opacity * solid;
    look.array[k * 3] = form; look.array[k * 3 + 1] = seed; look.array[k * 3 + 2] = age;
  };

  return {
    object, forward,
    get count() { return count; },
    clear() {
      count = 0;
      geometry.setDrawRange(0, 0);
    },
    begin(matrix) {
      count = 0;
      const row = (out, a, b, c) => {
        const size = Math.hypot(matrix[a], matrix[b], matrix[c]) || 1;
        out.x = matrix[a] / size; out.y = matrix[b] / size; out.z = matrix[c] / size;
      };
      row(right, 0, 4, 8);
      row(up, 1, 5, 9);
      const facing = { x: 0, y: 0, z: 0 };
      row(facing, 3, 7, 11);
      forward[0] = facing.x; forward[1] = facing.y; forward[2] = facing.z;
    },
    sprite(x, y, z, halfWidth, halfLength, rgb, opacity, solid = 0, axis = null, form = 0, seed = 0, age = 0) {
      if (count >= maxQuads || !(opacity > 0)) return;
      let ux = up.x, uy = up.y, uz = up.z, rx = right.x, ry = right.y, rz = right.z;
      if (axis) {
        // Streaks lie along the axis as seen on screen, shortening when it points at the camera.
        const depth = axis.x * forward[0] + axis.y * forward[1] + axis.z * forward[2];
        const px = axis.x - forward[0] * depth, py = axis.y - forward[1] * depth, pz = axis.z - forward[2] * depth;
        const seen = Math.hypot(px, py, pz);
        if (seen > 1e-5) {
          ux = px / seen; uy = py / seen; uz = pz / seen;
          rx = uy * forward[2] - uz * forward[1];
          ry = uz * forward[0] - ux * forward[2];
          rz = ux * forward[1] - uy * forward[0];
          halfLength = Math.max(halfWidth, halfLength * seen / Math.hypot(axis.x, axis.y, axis.z));
        } else halfLength = halfWidth;
      }
      const k = count++ * 4;
      for (const [i, u, v] of [[0, -1, -1], [1, 1, -1], [2, 1, 1], [3, -1, 1]]) {
        vertex(k + i, x + rx * u * halfWidth + ux * v * halfLength, y + ry * u * halfWidth + uy * v * halfLength, z + rz * u * halfWidth + uz * v * halfLength, u, v, rgb, opacity, solid, form, seed, age);
      }
    },
    band(a0, b0, opacity0, a1, b1, opacity1, rgb, solid = 0, rim = false) {
      if (count >= maxQuads || !(opacity0 > 0 || opacity1 > 0)) return;
      const k = count++ * 4;
      const form = rim ? 5 : BAND;
      vertex(k, a0.x, a0.y, a0.z, -1, 0, rgb, opacity0, solid, form, 0, 0);
      vertex(k + 1, b0.x, b0.y, b0.z, 1, 0, rgb, opacity0, solid, form, 0, 0);
      vertex(k + 2, b1.x, b1.y, b1.z, 1, 0, rgb, opacity1, solid, form, 0, 0);
      vertex(k + 3, a1.x, a1.y, a1.z, -1, 0, rgb, opacity1, solid, form, 0, 0);
    },
    flush() {
      geometry.setDrawRange(0, count * 6);
      for (const attribute of [position, shape, color, look]) attribute.needsUpdate = true;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}

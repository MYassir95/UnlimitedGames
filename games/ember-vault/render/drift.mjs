import * as THREE from "../vendor/three/three.module.js";
import { NOISE } from "./materials.mjs";

const COUNT = 220;
/** The box of air around the camera's focus that the flecks fill, in metres. */
const AIR = [30, 6.5, 26];

/**
 * Ash and embers on the wind. They fill a box that goes along with the view and wrap round at its sides, so the air is
 * never empty and none of it has to be simulated. Everything moves by the drawn clock.
 */
export function createDrift(shared, random = Math.random) {
  const seeds = new Float32Array(COUNT * 4).map(() => random());
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(COUNT * 3), 3));
  geometry.setAttribute("seed", new THREE.BufferAttribute(seeds, 4));
  const pixels = { value: 1 };
  const material = new THREE.ShaderMaterial({
    name: "drift",
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { ...shared, uPixels: pixels },
    vertexShader: /* glsl */`attribute vec4 seed; uniform vec3 uFocus, uTorch, uSunlit; uniform float uTime, uPixels; uniform sampler2D uBake; uniform vec4 uBakeRect;
      uniform float uTheme;
      varying vec4 vTint; varying float vTurn; ${NOISE}
      void main() {
        vec3 air = vec3(${AIR.map((side) => side.toFixed(1)).join(", ")});
        // Wind through the ravine, slow moonlit dust indoors and updrafts from the shaft.
        bool court = uTheme == 2.0, shaft = uTheme == 3.0;
        float ember = step(shaft ? 0.39 : court ? 0.9 : 0.62, seed.w);
        vec3 wind = mix(vec3(0.75, -0.22, 0.3), vec3(0.5, 0.42, 0.18), ember);
        if (court) wind *= 0.36;
        if (shaft) wind = vec3(0.19, 0.36 + 0.64 * ember, 0.07);
        vec3 at = seed.xyz * air + uTime * (0.6 + 0.8 * seed.w) * wind;
        at += 0.5 * vec3(sin(uTime * 0.7 + seed.x * 40.0), 0.35 * sin(uTime * 1.3 + seed.y * 40.0), cos(uTime * 0.6 + seed.z * 40.0));
        vec3 corner = vec3(uFocus.x, 0.05, uFocus.z) - vec3(air.x * 0.5, 0.0, air.z * 0.5);
        vec3 inside = mod(at - corner, air) / air; at = corner + inside * air;
        // Nothing pops in or out where the box wraps round.
        vec3 rim = smoothstep(0.0, 0.12, inside) * smoothstep(1.0, 0.88, inside); float shown = rim.x * rim.y * rim.z;
        vec4 bake = texture2D(uBake, (at.xz - uBakeRect.xy) * uBakeRect.zw);
        float torch = min(bake.z + (shaft ? (1.0 - bake.w) * 0.55 : 0.0), 1.0);
        float glint = 0.55 + 0.45 * sin(uTime * (2.0 + 5.0 * seed.x) + seed.y * 30.0);
        // Embers come from the fires, so there are more of them near one.
        float alive = mix(1.0, smoothstep(seed.x * 0.5, seed.x * 0.5 + 0.12, torch + 0.1), ember);
        vec3 ash = uSunlit * (0.75 + 0.5 * glint) + uTorch * torch * 0.05, hot = vec3(4.2, 1.25, 0.28) * glint;
        vTint = vec4(mix(ash * 0.8, hot, ember), mix(0.5, 0.0, ember)) * shown * alive;
        vTurn = seed.y * 6.0 + uTime * (seed.x - 0.5) * 3.0;
        vec4 seen = viewMatrix * vec4(at, 1.0);
        gl_PointSize = clamp(mix(0.05 + 0.05 * seed.x, 0.05, ember) * uPixels / max(-seen.z, 1.0), 1.5, 14.0);
        gl_Position = projectionMatrix * seen;
      }`,
    fragmentShader: /* glsl */`varying vec4 vTint; varying float vTurn;
      void main() {
        vec2 p = gl_PointCoord * 2.0 - 1.0; float c = cos(vTurn), s = sin(vTurn);
        p = mat2(c, s, -s, c) * p; p.y *= 1.0 + 0.9 * step(0.001, vTint.a);
        float body = smoothstep(1.0, 0.35, length(p));
        gl_FragColor = vTint * body;
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const object = new THREE.Points(geometry, material);
  object.frustumCulled = false;
  object.renderOrder = 6;
  object.userData.pixels = pixels;
  return object;
}

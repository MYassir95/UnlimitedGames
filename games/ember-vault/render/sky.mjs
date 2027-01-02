import * as THREE from "../vendor/three/three.module.js";
import { NOISE } from "./materials.mjs";

/**
 * The sky behind the ruins, for the shots that look up from the ground. It takes its colours from the haze, so what
 * stands far away melts into it, and torn clouds catch the low sun.
 */
export function createSky(shared) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), new THREE.ShaderMaterial({
    name: "sky",
    side: THREE.BackSide, depthWrite: false, uniforms: { ...shared },
    vertexShader: "varying vec3 vDirection; void main() { vDirection = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: /* glsl */`varying vec3 vDirection; uniform vec3 uFog, uSunlit, uSun; uniform float uTime; ${NOISE}
      float cloudAt(vec2 p) { return noise2(p) * 0.5 + noise2(p * 2.1 + 5.0) * 0.27 + noise2(p * 4.7 + 9.0) * 0.15 + noise2(p * 9.9 + 2.0) * 0.08; }
      void main() {
        vec3 d = normalize(vDirection); float height = max(d.y, 0.0), sun = max(0.0, dot(d, uSun));
        float sunward = 0.5 + 0.5 * dot(normalize(d.xz + 0.0001), normalize(uSun.xz));
        vec3 haze = mix(uFog, uSunlit, sunward * sunward * 0.62);
        vec3 color = mix(haze, uFog * vec3(0.42, 0.5, 0.66), smoothstep(0.0, 0.55, height));
        // Laid out on a ceiling, so the clouds draw together towards the horizon.
        vec2 p = d.xz / (height + 0.16) * vec2(0.9, 1.5) + uTime * vec2(0.006, 0.002);
        float cloud = cloudAt(p), thick = smoothstep(0.43, 0.72, cloud), toSun = cloudAt(p + normalize(uSun.xz) * 0.16);
        float edge = clamp((cloud - toSun) * 5.0 + 0.35, 0.0, 1.0);
        vec3 lit = mix(uFog * 1.15, uSunlit * 1.9, sunward) * (0.35 + 1.25 * edge);
        color = mix(color, lit, thick * 0.8 * smoothstep(0.0, 0.14, height));
        color += uSunlit * (pow(sun, 6.0) * 0.7 + pow(sun, 90.0) * 5.0 * (1.0 - thick * 0.8));
        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  return { object: mesh, dispose() { mesh.geometry.dispose(); mesh.material.dispose(); } };
}

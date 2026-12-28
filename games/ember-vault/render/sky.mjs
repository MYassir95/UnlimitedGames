import * as THREE from "../vendor/three/three.module.js";
import { NOISE } from "./materials.mjs";

/** The light behind the start screen: a low sun ahead of the camera, so the ruins stand dark against it. The levels keep their own. */
export const DUSK = {
  sun: new THREE.Vector3(-15, 12.5, -28), color: new THREE.Color("#ffc48a"), intensity: 7, sunlit: new THREE.Color(0.95, 0.6, 0.31),
  /** The drawn disc hangs lower than the light, which must clear the walls to reach the hero. */
  disc: new THREE.Vector3(-15.6, 2.7, -28).normalize(),
};

/** The sky itself. The game looks down from high up and never sees it, so only the start screen draws one. */
export function createSky(shared) {
  const sky = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { uFog: shared.uFog, uSunlit: shared.uSunlit, uTime: shared.uTime, uDisc: { value: DUSK.disc } },
    vertexShader: `varying vec3 vRay; void main() { vRay = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`varying vec3 vRay; uniform vec3 uFog, uSunlit, uDisc; uniform float uTime; ${NOISE}
      void main() {
        vec3 ray = normalize(vRay); float height = max(ray.y, 0.0), sun = max(0.0, dot(ray, uDisc));
        vec2 to = normalize(uDisc.xz); float around = atan(ray.x * to.y - ray.z * to.x, dot(ray.xz, to)), sunward = 0.5 + 0.5 * dot(normalize(ray.xz), to);
        // Long torn banks of cloud, drawn out along the horizon and drifting slowly.
        vec2 at = vec2(around * 4.0 + uTime * 0.006, height * 15.0 + around * 0.8);
        float cloud = noise2(at) * 0.5 + noise2(at * 2.3 + 7.0) * 0.28 + noise2(at * vec2(4.6, 5.9) - uTime * 0.01) * 0.22;
        cloud = smoothstep(0.38, 0.72, cloud);
        vec3 mist = mix(uFog, uSunlit, pow(sunward, 34.0) * 0.5), above = mix(uFog * 0.8, uSunlit * 0.36, pow(sun, 18.0) * 0.8);
        vec3 color = mix(mist, above, smoothstep(0.0, 0.26, height));
        color = mix(color, color * 0.45 + uSunlit * pow(sun, 24.0) * 0.4, cloud * smoothstep(0.02, 0.16, height));
        color += uSunlit * (pow(sun, 60.0) * 0.4 + pow(sun, 900.0) * 0.7 * (1.0 - cloud * 0.6));
        // The picture is kept in few steps per colour, which would show as bands across a smooth sky.
        color *= 1.0 + (hash21(gl_FragCoord.xy) - 0.5) * 0.05;
        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  sky.renderOrder = -10;
  sky.visible = false;
  return sky;
}

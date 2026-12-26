import * as THREE from "../vendor/three/three.module.js";

/**
 * Camera-facing soft quads and ribbons in one draw call, with the same interface as the template's
 * WebGL soft batch so effects written for it run unchanged.
 */
export function createSoftBatch({ maxQuads = 512 } = {}) {
  const position = new THREE.BufferAttribute(new Float32Array(maxQuads * 12), 3).setUsage(THREE.DynamicDrawUsage);
  const shape = new THREE.BufferAttribute(new Float32Array(maxQuads * 8), 2).setUsage(THREE.DynamicDrawUsage);
  const color = new THREE.BufferAttribute(new Float32Array(maxQuads * 16), 4).setUsage(THREE.DynamicDrawUsage);
  const index = new Uint16Array(maxQuads * 6);
  for (let i = 0; i < maxQuads; i++) index.set([0, 1, 2, 0, 2, 3].map((k) => k + i * 4), i * 6);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", position);
  geometry.setAttribute("shape", shape);
  geometry.setAttribute("tint", color);
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  geometry.setDrawRange(0, 0);
  const material = new THREE.ShaderMaterial({
    uniforms: { uGain: { value: 1.6 }, uBandLift: { value: 1.9 } },
    vertexShader: `attribute vec2 shape; attribute vec4 tint; uniform float uBandLift; varying vec2 vShape; varying vec4 vTint;
      void main() {
        vShape = shape; vTint = tint;
        vec3 seen = (viewMatrix * vec4(position, 1.0)).xyz;
        // Bands move towards the eye along the view ray: nearby bodies cannot hide them, yet they stay put on screen.
        if (shape.y == 0.0) seen *= 1.0 - uBandLift / max(length(seen), uBandLift * 2.0);
        gl_Position = projectionMatrix * vec4(seen, 1.0);
      }`,
    fragmentShader: `varying vec2 vShape; varying vec4 vTint; uniform float uGain;
      void main() {
        float fall = max(0.0, 1.0 - dot(vShape, vShape)); fall *= fall;
        // The tint is premultiplied; alpha below its brightness makes the quad glow instead of cover.
        gl_FragColor = vec4(vTint.rgb * uGain, vTint.a) * fall;
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  const object = new THREE.Mesh(geometry, material);
  object.frustumCulled = false;
  object.renderOrder = 20;
  const right = { x: 1, y: 0, z: 0 }, up = { x: 0, y: 1, z: 0 }, forward = [0, 0, 1], linear = new THREE.Color();
  let count = 0;

  const vertex = (k, x, y, z, u, v, rgb, opacity, solid) => {
    position.array[k * 3] = x; position.array[k * 3 + 1] = y; position.array[k * 3 + 2] = z;
    shape.array[k * 2] = u; shape.array[k * 2 + 1] = v;
    linear.setRGB(rgb[0], rgb[1], rgb[2], THREE.SRGBColorSpace);
    color.array[k * 4] = linear.r * opacity; color.array[k * 4 + 1] = linear.g * opacity; color.array[k * 4 + 2] = linear.b * opacity;
    color.array[k * 4 + 3] = opacity * solid;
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
    sprite(x, y, z, halfWidth, halfLength, rgb, opacity, solid = 0, axis = null) {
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
        vertex(k + i, x + rx * u * halfWidth + ux * v * halfLength, y + ry * u * halfWidth + uy * v * halfLength, z + rz * u * halfWidth + uz * v * halfLength, u, v, rgb, opacity, solid);
      }
    },
    band(a0, b0, opacity0, a1, b1, opacity1, rgb, solid = 0) {
      if (count >= maxQuads || !(opacity0 > 0 || opacity1 > 0)) return;
      const k = count++ * 4;
      vertex(k, a0.x, a0.y, a0.z, -1, 0, rgb, opacity0, solid);
      vertex(k + 1, b0.x, b0.y, b0.z, 1, 0, rgb, opacity0, solid);
      vertex(k + 2, b1.x, b1.y, b1.z, 1, 0, rgb, opacity1, solid);
      vertex(k + 3, a1.x, a1.y, a1.z, -1, 0, rgb, opacity1, solid);
    },
    flush() {
      geometry.setDrawRange(0, count * 6);
      for (const attribute of [position, shape, color]) attribute.needsUpdate = true;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}

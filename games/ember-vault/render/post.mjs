import * as THREE from "../vendor/three/three.module.js";
import { FullScreenQuad } from "../vendor/three/addons/postprocessing/Pass.js";
import { UnrealBloomPass } from "../vendor/three/addons/postprocessing/UnrealBloomPass.js";

/** Stops at the finished glow. The stock pass goes on to draw it over the multisampled scene, which resolves every sample again. */
class Glow extends UnrealBloomPass {
  render(renderer, scene) {
    const draw = (material, target) => {
      this._fsQuad.material = material;
      renderer.setRenderTarget(target);
      this._fsQuad.render(renderer);
    };
    this.highPassUniforms.tDiffuse.value = scene;
    this.highPassUniforms.luminosityThreshold.value = this.threshold;
    draw(this.materialHighPassFilter, this.renderTargetBright);
    let input = this.renderTargetBright;
    this.separableBlurMaterials.forEach((blur, i) => {
      blur.uniforms.colorTexture.value = input.texture;
      blur.uniforms.direction.value = UnrealBloomPass.BlurDirectionX;
      draw(blur, this.renderTargetsHorizontal[i]);
      blur.uniforms.colorTexture.value = this.renderTargetsHorizontal[i].texture;
      blur.uniforms.direction.value = UnrealBloomPass.BlurDirectionY;
      draw(blur, input = this.renderTargetsVertical[i]);
    });
    this.compositeMaterial.uniforms.bloomStrength.value = this.strength;
    this.compositeMaterial.uniforms.bloomRadius.value = this.radius;
    draw(this.compositeMaterial, this.renderTargetsHorizontal[0]);
    return this.renderTargetsHorizontal[0].texture;
  }
}

/** Draws the scene once with smooth edges, then adds the glow and tone mapping in a single pass to the screen. */
export function createPost(renderer, { width, height }) {
  // Half the memory of half-float colour, which matters most with four samples a pixel. Nothing here needs alpha.
  const colour = renderer.extensions.has("EXT_color_buffer_float") ? { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat } : { type: THREE.HalfFloatType };
  const target = new THREE.WebGLRenderTarget(width, height, { ...colour, samples: 4, stencilBuffer: true, resolveDepthBuffer: false });
  const glow = new Glow(new THREE.Vector2(width, height), 0.32, 0.55, 1.1);
  const material = new THREE.ShaderMaterial({
    name: "composite",
    uniforms: { uScene: { value: target.texture }, uGlow: { value: null } }, depthTest: false, depthWrite: false,
    vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader: `uniform sampler2D uScene, uGlow; varying vec2 vUv; void main() {
      gl_FragColor = vec4(texture2D(uScene, vUv).rgb + texture2D(uGlow, vUv).rgb, 1.0);
      #include <tonemapping_fragment>
      // Cold shadows against the low gold sun, deep blacks, and corners that fall away from the fight.
      float light = dot(gl_FragColor.rgb, vec3(0.3, 0.59, 0.11));
      vec3 graded = mix(vec3(light), gl_FragColor.rgb, 1.06) * mix(vec3(0.72, 0.94, 1.24), vec3(1.09, 0.985, 0.9), smoothstep(0.012, 0.3, light));
      graded = pow(max(graded, 0.0), vec3(1.2)) * 1.3;
      vec2 corner = (vUv - vec2(0.5, 0.52)) * vec2(1.0, 0.92);
      gl_FragColor.rgb = graded * mix(1.0, 0.6, smoothstep(0.1, 0.52, dot(corner, corner) * 1.25));
      #include <colorspace_fragment>
    }`,
  });
  const quad = new FullScreenQuad(material);
  return {
    render(scene, camera, diagnostics) {
      let start = diagnostics && performance.now();
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      diagnostics?.add("scene", start);
      start = diagnostics && performance.now();
      material.uniforms.uGlow.value = glow.render(renderer, target.texture);
      diagnostics?.add("glow", start);
      start = diagnostics && performance.now();
      renderer.setRenderTarget(null);
      quad.render(renderer);
      diagnostics?.add("composite", start);
    },
    dispose() {
      target.dispose();
      glow.dispose();
      material.dispose();
      quad.dispose();
    },
  };
}

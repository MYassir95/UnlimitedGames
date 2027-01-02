import * as THREE from "../vendor/three/three.module.js";

/** What each pixel of an enemy is marked with, so only enemies let the hero show through. */
const ENEMY = 1;

/** Marks where this enemy is drawn. */
export function markEnemy(material) {
  Object.assign(material, { stencilWrite: true, stencilRef: ENEMY, stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp });
  return material;
}

/**
 * The hero's outline through any enemy that stands in front, so nobody loses sight of whom they are playing. It is
 * drawn after the enemies and before the hero, so the hero never shows through itself.
 */
export function addSilhouette(view, strength = 1) {
  const material = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.12, 0.3, 0.55).multiplyScalar(strength), blending: THREE.AdditiveBlending, depthFunc: THREE.GreaterDepth, depthWrite: false, side: THREE.DoubleSide, fog: false,
    // Each pixel is lit once, however many folds of cloak lie behind one another.
    stencilWrite: true, stencilRef: ENEMY, stencilFunc: THREE.EqualStencilFunc, stencilZPass: THREE.IncrementStencilOp });
  // Brightest where the body turns away, so it reads as an outline and the enemy keeps its own colours.
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vTurn, vEye;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvTurn = transformedNormal; vEye = -mvPosition.xyz;");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vTurn, vEye;")
      .replace("#include <color_fragment>", "float edge = 1.0 - abs(dot(normalize(vTurn), normalize(vEye)));\ndiffuseColor.rgb *= 0.1 + 0.9 * edge * edge;");
  };
  material.name = "silhouette";
  material.customProgramCacheKey = () => "silhouette";
  for (const mesh of view.meshes) {
    const shape = new THREE.SkinnedMesh(mesh.geometry, material);
    shape.bind(mesh.skeleton, mesh.bindMatrix);
    shape.frustumCulled = false;
    shape.renderOrder = 1;
    mesh.renderOrder = 2;
    view.object.add(shape);
  }
  return material;
}

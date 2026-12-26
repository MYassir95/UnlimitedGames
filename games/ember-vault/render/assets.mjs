import * as THREE from "../vendor/three/three.module.js";
import { GLTFLoader } from "../vendor/three/addons/loaders/GLTFLoader.js";

const ROOT = new URL("../assets/", import.meta.url).href;
const SURFACES = ["floor", "ground", "wall", "rock", "stone"];

/** Loads each file once; `model` returns the whole glTF, so animated characters keep their clips. */
export function createAssetLoader({ root = ROOT, onProgress = () => {} } = {}) {
  const manager = new THREE.LoadingManager();
  manager.onProgress = (_url, loaded, total) => onProgress(loaded / total);
  const textures = new THREE.TextureLoader(manager), models = new GLTFLoader(manager), cache = new Map();
  const once = (path, load) => {
    if (!cache.has(path)) {
      cache.set(path, load().catch((cause) => { throw new Error(`Could not load ${path}`, { cause }); }));
    }
    return cache.get(path);
  };
  return {
    texture: (path, { color = false } = {}) => once(path, async () => {
      const texture = await textures.loadAsync(`${root}${path}`);
      texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
      texture.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      return texture;
    }),
    model: (path) => once(path, () => models.loadAsync(`${root}${path}`)),
  };
}

/** Copies a glTF mesh into plain float geometry at the origin, scaled to a unit size. */
function normalized(mesh, { by }) {
  mesh.updateWorldMatrix(true, false);
  const source = mesh.geometry, geometry = new THREE.BufferGeometry();
  for (const [name, size] of [["position", 3], ["normal", 3], ["uv", 2]]) {
    const from = source.getAttribute(name), array = new Float32Array(from.count * size);
    for (let i = 0; i < from.count; i++) for (let c = 0; c < size; c++) array[i * size + c] = from.getComponent(i, c);
    geometry.setAttribute(name, new THREE.BufferAttribute(array, size));
  }
  geometry.setIndex(source.index);
  geometry.applyMatrix4(mesh.matrixWorld);
  geometry.computeBoundingBox();
  const box = geometry.boundingBox, center = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
  const scale = by === "height" ? 1 / size.y : 2 / Math.max(size.x, size.y, size.z);
  geometry.translate(-center.x, by === "height" ? -box.min.y : -center.y, -center.z).scale(scale, scale, scale);
  return geometry;
}

const meshesIn = (gltf) => {
  const found = [];
  gltf.scene.traverse((node) => { if (node.isMesh) found.push(node); });
  return found;
};

export async function loadVaultAssets(loader) {
  const textures = {};
  const jobs = SURFACES.flatMap((name) => ["color", "normal", "arh"].map(async (map) => {
    textures[`${name}_${map}`] = await loader.texture(`textures/${name}_${map}.webp`, { color: map === "color" });
  }));
  const [rocks, statue] = await Promise.all([loader.model("models/rocks.glb"), loader.model("models/statue.glb"), ...jobs]);
  const rockMeshes = meshesIn(rocks), [statueMesh] = meshesIn(statue);
  return {
    textures,
    rocks: { geometries: rockMeshes.map((mesh) => normalized(mesh, { by: "size" })), material: rockMeshes[0].material },
    statue: { geometry: normalized(statueMesh, { by: "height" }), material: statueMesh.material },
  };
}

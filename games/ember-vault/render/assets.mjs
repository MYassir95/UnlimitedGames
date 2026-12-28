import * as THREE from "../vendor/three/three.module.js";
import { GLTFLoader } from "../vendor/three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "../vendor/three/addons/libs/meshopt_decoder.module.js";
import { BOSSES, CLASSES } from "../data.mjs";
import { packModels } from "../sim/packs.mjs";
import { parseMotion } from "./motion.mjs";

const ROOT = new URL("../assets/", import.meta.url).href;
const SURFACES = ["floor", "ground", "wall", "rock", "stone"];

/** Loads each file once. */
export function createAssetLoader({ root = ROOT, onProgress = () => {} } = {}) {
  const manager = new THREE.LoadingManager();
  manager.onProgress = (_url, loaded, total) => onProgress(loaded / total);
  const textures = new THREE.TextureLoader(manager), models = new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder), files = new THREE.FileLoader(manager).setResponseType("arraybuffer"), cache = new Map();
  const once = (path, load) => {
    if (!cache.has(path)) {
      cache.set(path, load().catch((cause) => {
        cache.delete(path); // A failed prefetch can be retried on entry.
        throw new Error(`Could not load ${path}`, { cause });
      }));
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
    file: (path) => once(path, () => files.loadAsync(`${root}${path}`)),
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

/** Geometry, maps and joint list of a skinned figure. Every actor of that kind shares them. */
function figureFrom(gltf) {
  const parts = meshesIn(gltf).map((mesh) => ({ geometry: mesh.geometry, glow: mesh.material.name.startsWith("glow"), source: mesh.material, skeleton: mesh.skeleton }));
  const { bones, boneInverses } = parts[0].skeleton;
  // Packed positions run from -1 to 1; the bind pose holds the way back to metres.
  bones[0].updateWorldMatrix(true, false);
  const toMetres = bones[0].matrixWorld.clone().multiply(boneInverses[0]);
  return { toMetres, parts, joints: bones.map((bone) => bone.name), inverses: boneInverses, source: parts.find(({ glow }) => !glow).source };
}

/** Include reinforcements, and any extra kinds in the actual checkpoint (notably the two classic layouts). */
export function floorModels(level, enemies = []) {
  const kinds = packModels(level);
  kinds.add(BOSSES[level - 1].id);
  for (const { kind } of enemies) kinds.add(kind);
  return [...kinds];
}

export function figureLibrary(load) {
  const figures = {}, pending = new Map();
  function prepare(kinds) {
    const needed = kinds.filter((kind) => !figures[kind]);
    if (!needed.length) return;
    return Promise.all(needed.map((kind) => {
      if (!pending.has(kind)) pending.set(kind, load(kind).then((model) => { figures[kind] = model; }).finally(() => pending.delete(kind)));
      return pending.get(kind);
    }));
  }
  return { figures, prepare };
}

export async function loadVaultAssets(loader) {
  const textures = {};
  const jobs = SURFACES.flatMap((name) => ["color", "normal", "arh"].map(async (map) => {
    textures[`${name}_${map}`] = await loader.texture(`textures/${name}_${map}.webp`, { color: map === "color" });
  }));
  const library = figureLibrary(async (kind) => figureFrom(await loader.model(`models/${kind}.glb`)));
  jobs.push(library.prepare(CLASSES.map(({ id }) => id)));
  const [rocks, statue, cliff, motion] = await Promise.all([loader.model("models/rocks.glb"), loader.model("models/statue.glb"), loader.model("models/cliff.glb"), loader.file("models/motion.glb"), ...jobs]);
  const rockMeshes = meshesIn(rocks), [statueMesh] = meshesIn(statue), [cliffMesh] = meshesIn(cliff);
  return {
    textures, ...library, motion: parseMotion(motion),
    rocks: { geometries: rockMeshes.map((mesh) => normalized(mesh, { by: "size" })), material: rockMeshes[0].material },
    cliff: { geometry: normalized(cliffMesh, { by: "size" }), material: cliffMesh.material },
    statue: { geometry: normalized(statueMesh, { by: "height" }), material: statueMesh.material },
  };
}

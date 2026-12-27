/**
 * Turns Blender output into the files the game loads: node pack.mjs <name|motion> [map size]
 * FIGURE_WORK holds out/ with the baked maps; FIGURE_TOOLS is a folder with these npm packages installed:
 * @gltf-transform/core, @gltf-transform/extensions, @gltf-transform/functions, meshoptimizer, sharp.
 */
import { stat } from "node:fs/promises";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const need = createRequire(`${process.env.FIGURE_TOOLS}/`);
const load = (name) => import(pathToFileURL(need.resolve(name)).href);
const { NodeIO, Accessor } = await load("@gltf-transform/core");
const { ALL_EXTENSIONS, EXTMeshoptCompression, EXTTextureWebP } = await load("@gltf-transform/extensions");
const { copyToDocument, createDefaultPropertyResolver, dedup, meshopt, prune, resample, weld } = await load("@gltf-transform/functions");
const { MeshoptDecoder, MeshoptEncoder } = await load("meshoptimizer");
const sharp = need("sharp");
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);

const OUT = `${process.env.FIGURE_WORK}/out/`, MODELS = fileURLToPath(new URL("../../assets/models/", import.meta.url));
const [name, size = "1024"] = process.argv.slice(2);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.decoder": MeshoptDecoder, "meshopt.encoder": MeshoptEncoder });
let document = await io.read(`${OUT}${name}_raw.glb`);
const root = document.getRoot();

if (name === "motion") {
  await document.transform(resample({ tolerance: 2e-4 }), dedup());
  for (const animation of root.listAnimations()) for (const channel of animation.listChannels()) {
    const output = channel.getSampler().getOutput(), node = channel.getTargetNode(), path = channel.getTargetPath();
    // The player supplies the bind pose for absent tracks. Skip fixed sockets,
    // cloth and other bones that never leave it.
    const rest = path === "rotation" ? node.getRotation() : node.getTranslation();
    const fixed = output.getCount() <= 2 && Array.from({ length: output.getCount() }, (_, i) => output.getElement(i, []))
      .every((key) => key.every((v, j) => Math.abs(v - rest[j]) < 0.00004));
    if (fixed || path === "scale" || (path === "translation" && !["pelvis", "nock"].includes(node.getName()))) {
      channel.getSampler().dispose(); channel.dispose(); continue;
    }
    if (channel.getTargetPath() !== "rotation" || output.getNormalized()) continue;
    output.setArray(Int16Array.from(output.getArray(), (value) => Math.round(value * 32767))).setNormalized(true).setType(Accessor.Type.VEC4);
  }
  await document.transform(prune({ keepLeaves: true }));
  // When adding clips, keep existing keys exact across Blender versions and platforms.
  if (size === "--append") {
    const previous = await io.read(`${MODELS}motion.glb`), old = previous.getRoot();
    const clips = new Set(old.listAnimations().map((clip) => clip.getName()));
    const bones = new Map(old.listNodes().map((bone) => [bone.getName(), bone]));
    const resolve = createDefaultPropertyResolver(previous, document);
    copyToDocument(previous, document, root.listAnimations().filter((clip) => !clips.has(clip.getName())), (item) => {
      if (item.propertyType === "Buffer") return old.listBuffers()[0];
      if (item.propertyType === "Node") return bones.get(item.getName());
      return resolve(item);
    });
    document = previous;
    await document.transform(dedup());
  }
} else {
  const pixels = +size, map = (kind) => sharp(`${OUT}${name}_${kind}.png`).removeAlpha().resize(pixels, pixels, { kernel: "lanczos3" });
  const orm = await map("orm").raw().toBuffer(), ao = await map("ao").raw().toBuffer();
  for (let i = 0; i < orm.length; i += 3) orm[i] = Math.round(255 * (0.3 + 0.7 * Math.sqrt(ao[i] / 255)));
  document.createExtension(EXTTextureWebP).setRequired(true);
  const texture = async (kind, image, options) => document.createTexture(kind).setMimeType("image/webp").setImage(await image.webp({ effort: 6, ...options }).toBuffer());
  const color = await texture("color", map("color"), { quality: 74 });
  const normal = await texture("normal", map("normal"), { quality: 66, smartSubsample: true });
  const packed = await texture("orm", sharp(orm, { raw: { width: pixels, height: pixels, channels: 3 } }), { quality: 60 });
  const skin = root.listMaterials().find((material) => material.getName().startsWith("skin"));
  skin.setBaseColorTexture(color).setNormalTexture(normal).setMetallicRoughnessTexture(packed).setOcclusionTexture(packed)
    .setBaseColorFactor([1, 1, 1, 1]).setMetallicFactor(1).setRoughnessFactor(1);
  await document.transform(weld(), dedup(), meshopt({ encoder: MeshoptEncoder, level: "medium", quantizePosition: 12, quantizeNormal: 8, quantizeTexcoord: 12 }), prune());
}
const target = `${MODELS}${name}.glb`;
await io.write(target, document);
let triangles = 0;
for (const mesh of root.listMeshes()) for (const primitive of mesh.listPrimitives()) triangles += primitive.getIndices().getCount() / 3;
console.log(name, `${((await stat(target)).size / 1024).toFixed(0)} KB`, `${triangles} triangles`, root.listTextures().map((item) => `${item.getName()} ${(item.getImage().byteLength / 1024).toFixed(0)} KB`).join(", "),
  document.getRoot().listAnimations().map((item) => item.getName()).join(" "));

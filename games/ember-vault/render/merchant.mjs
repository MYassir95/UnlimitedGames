import { Group, MathUtils, Matrix4, Quaternion, Skeleton, SkinnedMesh, Vector3 } from "../vendor/three/three.module.js";
import { createPuppet, FRAME_RATE } from "./motion.mjs";

const UP = new Vector3(0, 1, 0), BACK = 0.94;

/** Distances are measured from the cart, where the interaction takes place.
 * Allow some space at the boundary before another approach can count. */
export function createGreeting() {
  let near = false, started = -Infinity;
  return (time, distance) => {
    if (distance > 5) near = false;
    if (!near && distance <= 4) {
      started = time;
      near = true;
    }
    return (time - started) * FRAME_RATE;
  };
}

/** A decorative skinned mesh in the stall, outside the combat actor list. */
export function createMerchant(stall, assets, materials) {
  const reduced = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)");
  const greet = createGreeting(), body = new Group(), rotation = new Quaternion();
  const last = assets.motion.clips.greet.frames - 1;
  let loading = false, disposed = false, puppet, skeleton, material, previous = null, turn = 0;

  async function load() {
    loading = true;
    const model = await assets.loadMerchant();
    if (disposed) return;
    puppet = createPuppet(assets.motion);
    body.add(puppet.root);
    skeleton = new Skeleton(model.joints.map(name => puppet.named[name]), model.inverses);
    material = materials.figure(model.source, { toMetres: model.toMetres });
    for (const { geometry } of model.parts) {
      const mesh = new SkinnedMesh(geometry, material);
      mesh.bind(skeleton, new Matrix4());
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      body.add(mesh);
    }
    body.name = "merchant";
    body.position.set(0, 0, BACK);
    body.rotation.y = Math.PI;
    stall.add(body);
  }

  return {
    update(time, hero, zone) {
      // The title and class preview have a hero and a floor, but no offers.
      if (disposed || !hero || !zone?.offers) return;
      if (!loading) load().catch(error => console.warn("Could not load the trader", error));
      if (!puppet) return;
      const x = hero.x - stall.position.x, z = hero.z - stall.position.z;
      const distance = Math.hypot(x, z), frame = greet(time, distance);
      const dt = previous === null ? 0 : MathUtils.clamp(time - previous, 0, 0.1);
      previous = time;
      body.visible = distance < 30;
      if (!body.visible) return;
      const quiet = reduced?.matches;
      const weight = MathUtils.smoothstep(frame, 0, 6) * (1 - MathUtils.smoothstep(frame, last - 10, last));
      puppet.lay("appraise", quiet ? 82 : time * FRAME_RATE, [1, 1, 1]);
      if (weight > 0) {
        const amount = quiet ? weight * 0.32 : weight;
        puppet.lay("greet", frame, [amount, amount, amount], false);
      }
      const toward = MathUtils.clamp(-x / Math.max(1, BACK - z), -0.57, 0.57);
      turn = MathUtils.damp(turn, toward * (1 - MathUtils.smoothstep(distance, 4, 7)), 5, dt);
      puppet.turn(puppet.named.Head, rotation.setFromAxisAngle(UP, turn));
    },
    dispose() {
      disposed = true;
      body.removeFromParent();
      skeleton?.dispose();
      material?.dispose();
    },
  };
}

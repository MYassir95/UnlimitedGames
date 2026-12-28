import * as THREE from "../vendor/three/three.module.js";

/** Clip frames per second; clip positions everywhere in the game are given in these frames. */
export const FRAME_RATE = 24;
const COMPONENTS = { SCALAR: 1, VEC3: 3, VEC4: 4 };
const LOWER = /^(root|pelvis|thigh|calf|foot|ball|tab)/, RIGHT = /^(clavicle_r|upperarm_r|lowerarm_r|hand_r|weapon)$/, LEFT = /^(clavicle_l|upperarm_l|lowerarm_l|hand_l)$/;

/** Reads the shared skeleton and clips. The file is uncompressed, so this works the same in the browser and in tests. */
export function parseMotion(buffer) {
  const view = new DataView(buffer), length = view.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, length))), start = 28 + length;
  const read = (index) => {
    const accessor = json.accessors[index], from = json.bufferViews[accessor.bufferView], count = accessor.count * COMPONENTS[accessor.type];
    const at = start + (from.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
    if (accessor.componentType === 5126) return new Float32Array(buffer.slice(at, at + count * 4));
    return Float32Array.from(new Int16Array(buffer.slice(at, at + count * 2)), (value) => Math.max(-1, value / 32767));
  };

  const parents = new Map(), order = [];
  json.nodes.forEach((node, index) => node.children?.forEach((child) => parents.set(child, index)));
  const visit = (index) => { order.push(index); json.nodes[index].children?.forEach(visit); };
  json.nodes.forEach((_, index) => { if (!parents.has(index)) visit(index); });
  const bones = order.map((index) => {
    const { name, translation = [0, 0, 0], rotation = [0, 0, 0, 1] } = json.nodes[index];
    return { name, parent: parents.has(index) ? order.indexOf(parents.get(index)) : -1, position: translation, rotation,
      group: LOWER.test(name) ? 0 : RIGHT.test(name) ? 2 : LEFT.test(name) ? 3 : 1 };
  });

  const clips = {}, a = new THREE.Quaternion(), b = new THREE.Quaternion();
  for (const animation of json.animations) {
    const inputs = animation.samplers.map((sampler) => read(sampler.input));
    const frames = Math.round(Math.max(...inputs.map((times) => times.at(-1))) * FRAME_RATE) + 1;
    const clip = { frames, turns: new Float32Array(frames * bones.length * 4), moves: new Map() };
    bones.forEach((bone, index) => { for (let f = 0; f < frames; f++) clip.turns.set(bone.rotation, (f * bones.length + index) * 4); });
    for (const { sampler, target } of animation.channels) {
      const times = inputs[sampler], values = read(animation.samplers[sampler].output), bone = order.indexOf(target.node);
      const moves = target.path === "translation" ? new Float32Array(frames * 3) : null;
      if (moves) clip.moves.set(bone, moves);
      for (let f = 0, key = 0; f < frames; f++) {
        const time = f / FRAME_RATE;
        while (key < times.length - 2 && times[key + 1] <= time) key++;
        const next = Math.min(times.length - 1, key + 1), t = next === key ? 0 : THREE.MathUtils.clamp((time - times[key]) / (times[next] - times[key]), 0, 1);
        if (moves) for (let c = 0; c < 3; c++) moves[f * 3 + c] = values[key * 3 + c] * (1 - t) + values[next * 3 + c] * t;
        else a.fromArray(values, key * 4).slerp(b.fromArray(values, next * 4), t).toArray(clip.turns, (f * bones.length + bone) * 4);
      }
    }
    clips[animation.name] = clip;
  }
  return { bones, clips };
}

/** One skeleton whose pose is built by laying clips over each other, with separate weights for legs, body and each arm. */
export function createPuppet(motion) {
  const bones = motion.bones.map(({ name, position, rotation }) => {
    const bone = new THREE.Bone();
    bone.name = name;
    bone.position.fromArray(position);
    bone.quaternion.fromArray(rotation);
    return bone;
  });
  motion.bones.forEach(({ parent }, index) => { if (parent >= 0) bones[parent].add(bones[index]); });
  const named = Object.fromEntries(bones.map((bone) => [bone.name, bone]));
  const rest = Object.fromEntries(motion.bones.map(({ name, rotation }) => [name, new THREE.Quaternion().fromArray(rotation)]));
  const held = bones.map((bone) => bone.quaternion.clone()), heldAt = bones.map((bone) => bone.position.clone());
  const a = new THREE.Quaternion(), b = new THREE.Quaternion(), above = new THREE.Quaternion(), from = new THREE.Vector3(), to = new THREE.Vector3();

  /** A bone's rotation in the figure's own space, read from the current pose. */
  function facing(bone, out) {
    out.identity();
    for (let node = bone; node?.isBone; node = node.parent) out.premultiply(node.quaternion);
    return out;
  }
  /** A bone's position in the figure's own space, read from the current pose. */
  function place(bone, out) {
    out.copy(bone.position);
    for (let node = bone.parent; node?.isBone; node = node.parent) out.applyQuaternion(node.quaternion).add(node.position);
    return out;
  }
  const hip = new THREE.Vector3(), knee = new THREE.Vector3(), ankle = new THREE.Vector3(), hinge = new THREE.Vector3(), bend = new THREE.Quaternion();
  let grip = 1;
  return {
    bones, named, rest, root: bones[0], facing, place,
    /** How far the legs are still standing or walking, rather than taken over by a one-off clip such as a fall. */
    get grip() { return grip; },
    /** Moves the pose towards a clip frame. Weights are [legs, body, right arm, left arm], the last following the body if left out; frames past the end wrap round. */
    lay(name, frame, weights, loop = true) {
      const clip = motion.clips[name], last = clip.frames - 1;
      const at = loop ? ((frame % last) + last) % last : THREE.MathUtils.clamp(frame, 0, last);
      const first = Math.min(last, Math.floor(at)), second = Math.min(last, first + 1), t = at - first, count = bones.length;
      if (!loop) grip *= 1 - Math.min(1, weights[0]);
      else if (weights[0] >= 1) grip = 1;
      for (let i = 0; i < count; i++) {
        const { group } = motion.bones[i], weight = group === 3 ? weights[3] ?? weights[1] : weights[group];
        if (!(weight > 0)) continue;
        a.fromArray(clip.turns, (first * count + i) * 4).slerp(b.fromArray(clip.turns, (second * count + i) * 4), t);
        if (weight >= 1) bones[i].quaternion.copy(a);
        else bones[i].quaternion.slerp(a, weight);
        const moves = clip.moves.get(i);
        if (moves) from.fromArray(moves, first * 3).lerp(to.fromArray(moves, second * 3), t);
        else from.fromArray(motion.bones[i].position);
        bones[i].position.lerp(from, Math.min(1, weight));
      }
    },
    /** Turns a bone by a rotation given in the figure's own space, carrying everything attached to it. */
    turn(bone, rotation, amount = 1) {
      facing(bone.parent, above);
      a.identity().slerp(rotation, amount).multiply(above).premultiply(b.copy(above).invert());
      bone.quaternion.premultiply(a);
    },
    /** Sets a bone's rotation in the figure's own space. */
    aim(bone, rotation, amount = 1) {
      a.copy(facing(bone.parent, above).invert()).multiply(rotation);
      bone.quaternion.slerp(a, amount);
    },
    /** Moves an ankle to a point in the figure's own space, bending the knee to fit and leaving the foot facing `sole`. */
    reach(side, target, sole) {
      const thigh = named[`thigh_${side}`], calf = named[`calf_${side}`], foot = named[`foot_${side}`];
      const upper = place(calf, knee).distanceTo(place(thigh, hip)), lower = place(foot, ankle).distanceTo(knee);
      const span = THREE.MathUtils.clamp(hip.distanceTo(target), Math.abs(upper - lower) + 0.05, (upper + lower) * 0.999);
      const bent = (length) => Math.acos(THREE.MathUtils.clamp((upper * upper + lower * lower - length * length) / (2 * upper * lower), -1, 1));
      const change = bent(ankle.distanceTo(hip)) - bent(span);
      hinge.crossVectors(knee.sub(hip), ankle.sub(place(calf, from)));
      if (hinge.lengthSq() < 1e-8) hinge.set(1, 0, 0).applyQuaternion(sole);
      this.turn(calf, bend.setFromAxisAngle(hinge.normalize(), change));
      place(foot, ankle).sub(hip).normalize();
      this.turn(thigh, bend.setFromUnitVectors(ankle, knee.copy(target).sub(hip).normalize()));
      this.aim(foot, sole);
    },
    /** Remembers the current pose, so `blend` can ease out of it after a sudden change. */
    hold() { bones.forEach((bone, i) => { held[i].copy(bone.quaternion); heldAt[i].copy(bone.position); }); },
    blend(weight) {
      if (weight > 0) bones.forEach((bone, i) => { bone.quaternion.slerp(held[i], weight); bone.position.lerp(heldAt[i], weight); });
    },
  };
}

const gaits = new WeakMap(), SAMPLES = 48;

/** How far ahead of its middle each foot is through a walking clip, so a step can be pointed in any direction. */
export function strideOf(motion, name) {
  if (!gaits.has(motion)) gaits.set(motion, {});
  const known = gaits.get(motion);
  if (!known[name]) {
    const puppet = createPuppet(motion), at = new THREE.Vector3();
    known[name] = Object.fromEntries(["l", "r"].map((side) => {
      const ahead = Array.from({ length: SAMPLES }, (_, i) => {
        puppet.lay(name, i / SAMPLES * (motion.clips[name].frames - 1), [1, 1, 1]);
        return puppet.place(puppet.named[`foot_${side}`], at).z;
      });
      const middle = (Math.max(...ahead) + Math.min(...ahead)) / 2;
      return [side, ahead.map((z) => z - middle)];
    }));
  }
  return (side, phase) => {
    const at = (phase - Math.floor(phase)) * SAMPLES, i = Math.floor(at) % SAMPLES, table = known[name][side];
    return table[i] + (table[(i + 1) % SAMPLES] - table[i]) * (at - Math.floor(at));
  };
}

import * as THREE from "../vendor/three/three.module.js";
import { actorSize } from "../visuals.mjs";
import { FIGURES, ROLL, SWINGS } from "./figures.mjs";
import { createPuppet, FRAME_RATE } from "./motion.mjs";

const { clamp, damp, smoothstep } = THREE.MathUtils;
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const STRIDE_PER_METRE = 2.8, CYCLE = { walk: 1.35, run: 3.5 };
/** Point in the cycle where the left foot comes down; the right one follows half a cycle later. */
const FOOTFALL = 0.07;
const SPINE = ["spine_01", "spine_02", "spine_03"];
/** The body meets the ground at frame 27, which is FALL_LANDS in effects.mjs. */
const FALL = [[0, 6], [0.2, 16], [0.55, 27], [1, 42]];
const all = (weight) => [weight, weight, weight];

/** Reads a frame from [progress, frame] pairs. */
export function frameAt(keys, progress) {
  let i = 0;
  while (i < keys.length - 2 && progress > keys[i + 1][0]) i++;
  const [a, from] = keys[i], [b, to] = keys[i + 1];
  return from + (to - from) * clamp((progress - a) / (b - a), 0, 1);
}

/**
 * A skinned figure driven by the shared clips. Everything follows the gameplay pose, so timing stays with the game:
 * feet move with distance covered, attacks and deaths with their progress. `geometry` may be left out in tests.
 */
export function createFigureActor({ kind, hostile = true, actor = null, motion, model = null, materials = [] }) {
  const figure = FIGURES[kind], puppet = createPuppet(motion), { named, rest } = puppet, size = actorSize(actor);
  const object = new THREE.Group(), meshes = [];
  object.name = kind;
  object.scale.setScalar(size);
  object.add(puppet.root);
  let skeleton = null;
  if (model) {
    skeleton = new THREE.Skeleton(model.joints.map((name) => named[name]), model.inverses);
    model.parts.forEach(({ geometry, glow }) => {
      const mesh = new THREE.SkinnedMesh(geometry, materials[Number(glow)]);
      mesh.bind(skeleton, new THREE.Matrix4());
      mesh.frustumCulled = false;
      mesh.castShadow = !glow;
      mesh.receiveShadow = !glow;
      object.add(mesh);
      meshes.push(mesh);
    });
  }
  const tip = new THREE.Object3D();
  tip.position.y = figure.reach;
  named.weapon.add(tip);

  let hash = 0;
  for (const letter of String(actor?.id ?? "")) hash = (hash * 31 + letter.charCodeAt(0)) >>> 0;
  const offset = hash % 97, start = actor ? offset / 97 : 0;
  const legs = new THREE.Quaternion(), turn = new THREE.Quaternion(), hang = new THREE.Quaternion(), swung = new THREE.Quaternion(), side = new THREE.Vector3(), down = new THREE.Vector3();
  const capes = [1, 2, 3, 4].map((n) => named[`cape_${n}`]);
  const capeRest = capes.map((bone) => puppet.facing(bone, new THREE.Quaternion()));
  let last = null, travelled = start, phase = start, stride = 0, twist = 0, reversed = false, attackWeight = 0, before = null, carry = 0, lastSwing = SWINGS.cleave;
  const cape = { tilt: 0.05, sway: 0, tiltSpeed: 0, swaySpeed: 0 };

  function locomotion(pose, time, dt, first) {
    const moving = smoothstep(pose.speed, 0.12, 1), running = figure.walkOnly ? 0 : smoothstep(pose.speed, 1.9, 3.4);
    const angle = Math.atan2(pose.strafe, pose.forward || 1e-6);
    if (Math.abs(angle) > 1.95) reversed = true;
    else if (Math.abs(angle) < 1.5) reversed = false;
    const heading = reversed ? angle - Math.sign(angle) * Math.PI : angle;
    const wanted = clamp(heading, -1.15, 1.15) * moving;
    twist = first ? wanted : damp(twist, wanted, 11, dt);
    let covered = (pose.stride - stride) / STRIDE_PER_METRE;
    if (first || Math.abs(covered) > 2) covered = 0;
    stride = pose.stride;
    travelled += covered / ((figure.cycle ?? (CYCLE.walk + (CYCLE.run - CYCLE.walk) * running)) * size) * (reversed ? -1 : 1);
    phase = travelled - Math.floor(travelled);
    const walk = figure.walk ?? "walk";
    puppet.lay(figure.idle, time * FRAME_RATE * (figure.idlePace ?? 1) + offset, all(1));
    if (figure.ease) puppet.lay("idle", time * FRAME_RATE + offset, figure.ease);
    puppet.lay(walk, phase * (motion.clips[walk].frames - 1), all(moving));
    puppet.lay("run", phase * (motion.clips.run.frames - 1), all(moving * running));
    // A drawn weapon stays closer to its guard than an empty hand would.
    if (figure.carry) puppet.lay(figure.idle, time * FRAME_RATE + offset, [0, moving * figure.carry[0], moving * figure.carry[1]]);
    if (figure.upright) for (const name of SPINE) puppet.turn(named[name], turn.setFromAxisAngle(X, -figure.upright * (0.35 + 0.65 * moving) * (1 - smoothstep(pose.death, 0, 0.1)) / SPINE.length));
    if (Math.abs(twist) > 0.001) {
      puppet.turn(named.pelvis, legs.setFromAxisAngle(Y, twist));
      for (const name of SPINE) puppet.turn(named[name], turn.setFromAxisAngle(Y, -twist / SPINE.length));
    } else legs.identity();
    return moving;
  }

  function strike(pose, windup, swing, moving, dt, first) {
    if (hostile && swing) lastSwing = SWINGS[swing];
    const { clip, keys, fade } = hostile ? lastSwing : figure.attack, attacking = pose.attack > 0;
    const progress = hostile ? (attacking ? 2 - pose.attack : windup) : 1 - pose.attack;
    const active = attacking || (hostile && windup > 0);
    const wanted = active ? smoothstep(progress, 0, fade[0]) * (1 - smoothstep(progress, fade[1], hostile ? 2 : 1)) : 0;
    attackWeight = first ? wanted : attackWeight + clamp(wanted - attackWeight, -dt * 16, dt * 24);
    // A loosed arrow is gone from the hand until the next one is drawn.
    if (figure.arrow) named.weapon.scale.setScalar(attacking && progress > 0.5 && progress < 0.86 ? 1e-3 : 1);
    if (attackWeight <= 0) return;
    const frame = active ? frameAt(keys, progress) : frameAt(keys, hostile ? 2 : 1);
    puppet.lay(clip, frame, [attackWeight * (1 - moving), attackWeight, attackWeight]);
  }

  function roll({ progress, yaw }, pose) {
    const weight = smoothstep(progress, 0, ROLL.fade[0]) * (1 - smoothstep(progress, ROLL.fade[1], ROLL.fade[2]));
    puppet.lay(ROLL.clip, frameAt(ROLL.keys, progress), all(weight), false);
    // The body turns to the direction of travel at once; by the end the gameplay facing has caught up.
    const turned = Math.atan2(Math.sin(yaw - pose.yaw), Math.cos(yaw - pose.yaw)) * smoothstep(progress, 0, 0.15);
    if (progress < 1) object.rotation.y = pose.yaw + turned;
  }

  function followCloth(pose, time, dt, first, moving) {
    for (const s of ["l", "r"]) {
      const upper = named[`upperarm_${s}`], pad = named[`pauldron_${s}`];
      turn.copy(upper.quaternion).multiply(swung.copy(rest[upper.name]).invert());
      pad.quaternion.identity().slerp(turn, 0.55).multiply(rest[pad.name]);
    }
    const settled = 1 - smoothstep(pose.death, 0.02, 0.3);
    // The front cloth rides over whichever thigh is further forward.
    side.copy(X).applyQuaternion(legs);
    let forward = 0;
    for (const name of ["thigh_l", "thigh_r"]) {
      down.copy(Y).applyQuaternion(puppet.facing(named[name], turn)).applyQuaternion(swung.copy(legs).invert());
      forward = Math.max(forward, Math.atan2(down.z, -down.y));
    }
    named.tab_1.quaternion.copy(rest.tab_1);
    named.tab_2.quaternion.copy(rest.tab_2);
    puppet.turn(named.tab_1, turn.setFromAxisAngle(side, -forward * 0.95 * settled));
    puppet.turn(named.tab_2, turn.setFromAxisAngle(side, (forward * 0.6 - 0.04 * Math.sin(time * 2.1 + offset)) * settled));

    const strikeLift = pose.attack > 0 ? Math.sin((1 - pose.attack) * Math.PI) : 0;
    const tilt = 0.05 + moving * Math.min(0.62, pose.speed * 0.13) * Math.max(0.25, pose.forward) + strikeLift * 0.2 + Math.sin(time * 1.7 + offset) * 0.025;
    const sway = -pose.strafe * moving * 0.3 + Math.sin(time * 1.3 + offset) * 0.02 + strikeLift * 0.16;
    if (first) Object.assign(cape, { tilt, sway, tiltSpeed: 0, swaySpeed: 0 });
    else for (const [key, speed, goal] of [["tilt", "tiltSpeed", tilt], ["sway", "swaySpeed", sway]]) {
      const step = Math.min(dt, 0.034);
      cape[speed] += ((goal - cape[key]) * 90 - cape[speed] * 11) * step;
      cape[key] += cape[speed] * step;
    }
    capes.forEach((bone, i) => {
      bone.quaternion.copy(rest[bone.name]);
      const share = [0.35, 0.75, 1, 1.15][i], ripple = moving * Math.sin(phase * Math.PI * 4 - i * 0.9) * 0.05 * i;
      hang.setFromAxisAngle(X, Math.max(0, cape.tilt) * share + ripple).premultiply(turn.setFromAxisAngle(Z, cape.sway * share)).multiply(capeRest[i]);
      puppet.aim(bone, hang, settled * [0.3, 0.8, 1, 1][i]);
    });
  }

  return {
    object, meshes, bones: named,
    anchors: { weapon: named.weapon, tip, head: named.Head, handR: named.hand_r, handL: named.hand_l, bow: named.bow, footR: named.foot_r, footL: named.foot_l },
    /** Feet put down so far. */
    get steps() { return Math.floor((travelled - FOOTFALL) * 2); },
    /** World position on the held weapon, `distance` from the grip towards its far end. */
    at(distance, out = new THREE.Vector3()) {
      named.weapon.updateWorldMatrix(true, false);
      return named.weapon.localToWorld(out.set(0, distance, 0));
    },
    reach: figure.reach,
    get bow() {
      if (!figure.arrow) return null;
      named.bow.updateWorldMatrix(true, false);
      return named.bow.getWorldPosition(new THREE.Vector3());
    },
    update(pose, { time = 0, windup = 0, swing = null, dodge = null } = {}) {
      object.visible = pose.death < 1;
      if (!object.visible) return;
      object.position.set(pose.x, 0, pose.z);
      object.rotation.y = pose.yaw;
      const first = last === null || time - last > 0.5, dt = first ? 0 : clamp(time - last, 0, 0.1);
      last = time;
      // A second blow or the start of a fall cuts across whatever was playing, so ease out of the old pose.
      if (!first && ((before.attack > 0.02 && pose.attack > before.attack + 0.2) || (before.death === 0 && pose.death > 0))) { puppet.hold(); carry = 1; }
      before = { attack: pose.attack, death: pose.death };
      const moving = locomotion(pose, time, dt, first);
      strike(pose, windup, swing, moving, dt, first);
      if (pose.hit > 0) {
        const flinch = Math.min(1, (1 - pose.hit) * 6) * pose.hit * (attackWeight > 0 ? 0.35 : 1) * (figure.flinch ?? 1);
        puppet.lay("hit", (1 - pose.hit) * 8, [0, flinch, flinch * 0.7], false);
      }
      if (dodge) roll(dodge, pose);
      if (pose.death > 0) puppet.lay("death", frameAt(FALL, pose.death), all(smoothstep(pose.death, 0, 0.12)), false);
      carry = first ? 0 : Math.max(0, carry - dt * 12);
      puppet.blend(smoothstep(carry, 0, 1));
      followCloth(pose, time, dt, first, moving);
    },
    dispose() {
      skeleton?.dispose();
      for (const material of materials) material.dispose();
    },
  };
}

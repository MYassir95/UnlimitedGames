import * as THREE from "../vendor/three/three.module.js";
import { actorSize, strikeAmount, weaponPose } from "../visuals.mjs";
import { bodyGeometry } from "./bodies.mjs";
import { BONES, createRig } from "./shapes.mjs";

const clamp01 = (value) => Math.max(0, Math.min(1, value));
const ease = (t) => t * t * (3 - 2 * t);
const DOWN = new THREE.Vector3(0, -1, 0);
const UPPER_ARM = 0.29, FOREARM = 0.28;

const target = new THREE.Vector3(), shoulder = new THREE.Vector3(), elbow = new THREE.Vector3(), pole = new THREE.Vector3();
const inverse = new THREE.Matrix4(), aim = new THREE.Quaternion(), parentTurn = new THREE.Quaternion();

/** Chooses the body for an enemy. Ordinary enemies mix two silhouettes by id, so the choice never flickers. */
export function enemyKind(enemy) {
  if (enemy.boss) return ["gatekeeper", "hollow-king", "vault-heart"].includes(enemy.id) ? enemy.id : "gatekeeper";
  if (enemy.elite) return "elite";
  let hash = 0;
  for (const letter of String(enemy.id)) hash = (hash * 31 + letter.charCodeAt(0)) >>> 0;
  return hash % 5 < 3 ? "husk" : "cultist";
}

/** Bends one arm so its hand reaches a point given in the root bone's space. */
function reach(bones, side, point, out) {
  const arm = bones[`arm${side}`], fore = bones[`fore${side}`];
  bones.root.updateMatrixWorld(true);
  inverse.copy(bones.chest.matrixWorld).invert();
  target.copy(point).applyMatrix4(bones.root.matrixWorld).applyMatrix4(inverse);
  shoulder.copy(arm.position);
  target.sub(shoulder);
  const length = Math.max(0.2, target.length()), total = UPPER_ARM + FOREARM;
  // A slight stretch covers the last few centimetres so a hand never leaves its weapon.
  const stretch = Math.max(1, length / (total * 0.985));
  const a = UPPER_ARM * stretch, b = FOREARM * stretch;
  const along = (a * a - b * b + length * length) / (2 * length), height = Math.sqrt(Math.max(0, a * a - along * along));
  target.normalize();
  pole.copy(out).addScaledVector(target, -out.dot(target)).normalize();
  elbow.copy(target).multiplyScalar(along).addScaledVector(pole, height);
  arm.quaternion.setFromUnitVectors(DOWN, elbow.clone().normalize());
  const hand = target.multiplyScalar(length).sub(elbow).normalize();
  aim.setFromUnitVectors(DOWN, hand);
  fore.quaternion.copy(parentTurn.copy(arm.quaternion).invert()).multiply(aim);
  fore.position.set(0, -a, 0);
  bones[`hand${side}`].position.set(0, -b, 0);
}

function poseLegs(bones, pose, crouch) {
  const amount = Math.min(1, pose.speed / 3), swing = Math.sin(pose.stride) * amount, lift = Math.cos(pose.stride) * amount;
  for (const [side, sign] of [["R", 1], ["L", -1]]) {
    // The knee folds while that leg travels forward, which is when its swing is increasing.
    const fold = Math.max(0, lift * sign * Math.sign(pose.forward || 1));
    bones[`leg${side}`].rotation.set(-swing * sign * pose.forward * 0.62 - fold * 0.35 - crouch * 0.5, 0, swing * sign * pose.strafe * 0.34 + sign * -0.03);
    bones[`shin${side}`].rotation.set(fold * 0.95 + amount * 0.12 + crouch, 0, 0);
  }
}

const poleRight = new THREE.Vector3(-0.8, -0.35, -0.6), poleLeft = new THREE.Vector3(0.8, -0.35, -0.6);
const grip = new THREE.Vector3(), support = new THREE.Vector3();

function animateHero(bones, kind, pose, time) {
  const strike = strikeAmount(pose), amount = Math.min(1, pose.speed / 3), gait = Math.sin(pose.stride) * amount;
  const breathe = Math.sin(time * 1.9), sink = ease(clamp01(pose.death / 0.7));
  bones.root.rotation.set(0, 0, 0);
  bones.hips.position.y = 0.96 - 0.018 * amount * (1 - Math.cos(pose.stride * 2)) - strike * 0.035 - sink * 0.42;
  bones.hips.rotation.set(0.05 * amount * pose.forward + strike * 0.08, -gait * 0.1 + strike * 0.12, gait * 0.03);
  bones.chest.rotation.set(0.03 + breathe * 0.012 + amount * 0.05 + strike * 0.14 - pose.hit * 0.22 + sink * 0.5, gait * 0.14 + strike * 0.42, 0);
  bones.head.rotation.set(-0.02 - strike * 0.12 + sink * 0.45, -gait * 0.05 - strike * 0.46, 0);
  poseLegs(bones, pose, sink * 1.35);
  const weapon = weaponPose(strike, kind), drop = sink * 0.35;
  bones.weapon.position.set(weapon.x, weapon.y - drop, weapon.z);
  bones.weapon.rotation.set(weapon.angle, weapon.turn, 0, "YXZ");
  reach(bones, "R", grip.set(weapon.x, weapon.y - drop, weapon.z), poleRight);
  bones.handR.rotation.set(0, 0, 0);
  if (kind === "ranger") {
    // The bow arm rises and extends as the shot is drawn.
    support.set(0.36 - strike * 0.12, 0.98 + strike * 0.36 - drop, 0.16 + strike * 0.34 - gait * 0.08);
  } else if (kind === "arcanist") {
    support.set(0.34 + strike * 0.04, 0.94 + strike * 0.28 + breathe * 0.01 - drop, 0.1 + strike * 0.3 + gait * 0.14);
  } else {
    support.set(0.33 + strike * 0.05, 0.92 - drop, 0.06 + gait * 0.24 - strike * 0.12);
  }
  reach(bones, "L", support, poleLeft);
  bones.handL.rotation.set(kind === "ranger" ? 0.25 - strike * 0.2 : 0, 0, 0);
  if (kind === "ranger") bones.handL.quaternion.premultiply(levelHand(bones, "L"));
}

/** Undoes the arm's rotation so a held bow stays upright. */
function levelHand(bones, side) {
  return parentTurn.copy(bones.chest.quaternion).multiply(bones[`arm${side}`].quaternion).multiply(bones[`fore${side}`].quaternion).invert();
}

const HUNCH = { husk: 0.3, cultist: 0.2, elite: 0.14, gatekeeper: 0.16, "hollow-king": 0.06, "vault-heart": 0.3 };

function animateEnemy(bones, kind, pose, time, windup) {
  const amount = Math.min(1, pose.speed / 3), gait = Math.sin(pose.stride) * amount, hunch = HUNCH[kind];
  const progress = pose.attack > 0 ? 1 - pose.attack : 0, raise = pose.attack > 0 ? 0 : ease(clamp01(windup));
  // Overhead during the wind-up, fully forward by the middle of the attack, then back to rest.
  const chop = pose.attack <= 0 ? 0 : progress < 0.35 ? -2.5 + ease(progress / 0.35) * 1.75 : -0.75 * (1 - ease(clamp01((progress - 0.55) / 0.45)));
  const strike = strikeAmount(pose), sway = Math.sin(time * 1.6 + pose.x) * 0.02;
  bones.root.rotation.set(pose.death * 1.3, 0, 0);
  bones.hips.position.y = 0.94 - 0.02 * amount * (1 - Math.cos(pose.stride * 2)) - raise * 0.03;
  bones.hips.rotation.set(0.04, -gait * 0.12, gait * 0.05);
  bones.chest.rotation.set(hunch + sway - raise * 0.24 + strike * 0.3 - pose.hit * 0.35, gait * 0.14 - raise * 0.4 + strike * 0.45, gait * 0.04);
  bones.head.rotation.set(-hunch * 0.75 + sway - strike * 0.2 + pose.death * 0.3, raise * 0.35 - strike * 0.4, sway * 2);
  poseLegs(bones, pose, 0.1 * (1 - amount));
  bones.armR.rotation.set(gait * 0.4 - 0.12 - raise * 2.4 + chop, 0, -0.16 - raise * 0.12);
  bones.foreR.rotation.set(-0.45 - raise * 0.5 + strike * 0.35, 0, 0);
  bones.armL.rotation.set(-gait * 0.4 - 0.12 + strike * 0.35 - raise * 0.3, 0, 0.18);
  bones.foreL.rotation.set(-0.5 - pose.death * 0.6, 0, 0);
  bones.handR.rotation.set(0, 0, 0);
  // The weapon hangs from the striking hand instead of floating on the shared weapon bone.
  bones.weapon.position.set(0, -0.055, 0);
  bones.weapon.rotation.set(1.75 - raise * 0.35, 0, 0);
}

function animateCloth(bones, pose, time) {
  const amount = Math.min(1, pose.speed / 3), strike = strikeAmount(pose);
  bones.cape.rotation.set(0.08 + amount * 0.34 * Math.max(0.3, pose.forward) + strike * 0.25 + Math.sin(time * 1.7) * 0.02, 0, Math.sin(pose.stride) * amount * 0.07 - pose.strafe * amount * 0.15);
  bones.hem.rotation.set(0.05 + amount * 0.26 + Math.sin(time * 2.3 + 1) * 0.04 + Math.sin(pose.stride * 2) * amount * 0.08, 0, Math.sin(time * 1.3) * 0.03);
}

/**
 * An actor view is `{ object, anchors, update(pose, state), dispose() }`. This one animates a body
 * built from primitives; `createGltfActor` implements the same contract for skinned models.
 */
export function createProceduralActor({ kind, hostile = true, actor = null, material }) {
  const bones = createRig(), size = actorSize(actor);
  const mesh = new THREE.SkinnedMesh(bodyGeometry(kind), material);
  const skeleton = new THREE.Skeleton(BONES.map((name) => bones[name]));
  mesh.add(bones.root);
  mesh.updateMatrixWorld(true);
  mesh.bind(skeleton);
  if (hostile) bones.handR.add(bones.weapon);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  const object = new THREE.Group();
  object.name = kind;
  object.add(mesh);
  object.scale.setScalar(size);
  const tip = new THREE.Object3D();
  tip.position.y = weaponPose(0).half;
  bones.weapon.add(tip);
  return {
    object, mesh, bones,
    anchors: { weapon: bones.weapon, tip, head: bones.head, handR: bones.handR, handL: bones.handL, footR: bones.shinR, footL: bones.shinL },
    update(pose, { time = 0, windup = 0 } = {}) {
      object.visible = pose.death < 1;
      if (!object.visible) return;
      object.position.set(pose.x, 0, pose.z);
      object.rotation.y = pose.yaw;
      if (hostile) animateEnemy(bones, kind, pose, time, windup);
      else animateHero(bones, kind, pose, time);
      animateCloth(bones, pose, time);
    },
    dispose() {
      skeleton.dispose();
      material.dispose();
    },
  };
}

/** Picks the animation state a pose calls for; death outranks attacks, attacks outrank movement. */
export function animationState(pose, { windup = 0 } = {}) {
  if (pose.death > 0) return "death";
  if (pose.attack > 0 || windup > 0) return "attack";
  if (pose.hit > 0.35) return "hit";
  if (pose.speed < 0.25) return "idle";
  return pose.speed > 2.2 ? "run" : "walk";
}

/**
 * Drives a skinned glTF model through the same contract. `clips` maps the state names returned by
 * `animationState` to clip names. Attack and death follow the pose, so gameplay timing stays in charge.
 */
export function createGltfActor({ asset, clips, clone, actor = null, material = null, facing = 0, blendTime = 0.16 }) {
  const model = clone(asset.scene), object = new THREE.Group(), size = actorSize(actor);
  model.rotation.y = facing;
  object.add(model);
  object.scale.setScalar(size);
  model.traverse((node) => {
    if (!node.isMesh) return;
    node.castShadow = node.receiveShadow = true;
    node.frustumCulled = false;
    if (material) node.material = material(node.material);
  });
  const mixer = new THREE.AnimationMixer(model), actions = {};
  for (const [state, name] of Object.entries(clips)) {
    const clip = asset.animations.find((entry) => entry.name === name);
    if (!clip) throw new Error(`Missing animation clip: ${name}`);
    actions[state] = mixer.clipAction(clip);
    if (state === "death") { actions[state].setLoop(THREE.LoopOnce); actions[state].clampWhenFinished = true; }
  }
  let current = null, lastTime = null;
  return {
    object, anchors: {},
    get state() { return current; },
    update(pose, { time = 0, windup = 0 } = {}) {
      object.visible = pose.death < 1;
      object.position.set(pose.x, 0, pose.z);
      object.rotation.y = pose.yaw;
      const wanted = animationState(pose, { windup }), next = actions[wanted] ? wanted : "idle";
      if (next !== current) {
        const action = actions[next].reset().play();
        if (current) action.crossFadeFrom(actions[current], blendTime);
        current = next;
      }
      const action = actions[current], duration = action.getClip().duration;
      const dt = lastTime === null ? 0 : Math.max(0, Math.min(0.1, time - lastTime));
      lastTime = time;
      const driven = current === "death" ? pose.death : current === "attack" ? (pose.attack > 0 ? 0.35 + 0.65 * (1 - pose.attack) : 0.35 * clamp01(windup)) : null;
      action.timeScale = driven === null ? (current === "walk" || current === "run" ? Math.max(0.5, pose.speed / (current === "run" ? 4 : 1.6)) * (pose.forward < -0.2 ? -1 : 1) : 1) : 0;
      if (driven !== null) action.time = driven * duration * 0.999;
      mixer.update(dt);
    },
    dispose() {
      mixer.stopAllAction();
      mixer.uncacheRoot(model);
    },
  };
}

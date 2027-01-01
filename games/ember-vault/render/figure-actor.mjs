import * as THREE from "../vendor/three/three.module.js";
import { createShieldFit } from "./warden-shield.mjs";
import { actorSize } from "../visuals.mjs";
import { BODY, FIGURES, ROLL, SWINGS, SKILL_CLIPS } from "./figures.mjs";
import { createPuppet, FRAME_RATE, strideOf } from "./motion.mjs";

const { clamp, damp, smoothstep } = THREE.MathUtils;
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const STRIDE_PER_METRE = 2.8, CYCLE = { walk: 1.35, run: 3.5 };
/** Point in the cycle where the left foot comes down; the right one follows half a cycle later. */
const FOOTFALL = 0.07;
/** Walking backwards plays a clip mirrored about this point, where a foot is lifted as the other direction puts it down. */
const MIRROR = { walk: 0.6, shamble: 0.6, run: 0.23 };
/** How far the hips turn from the chest towards the movement, and how far the feet may trail behind a turn. */
const HIP_LIMIT = 1.2, FOOT_LIMIT = 1.3;
/** Least sideways distance between the ankles. */
const CLEARANCE = 0.16;
/** Turning further than this on the spot takes a step; once the turn is over the feet settle closer. */
const STEP_AT = 0.8, SETTLE_AT = 0.3;
/** How far a swing runs on past its last moment in the rules, in the units of its keys, three to a second. */
export const RECOVERY = 0.6;
const SPINE = ["spine_01", "spine_02", "spine_03"];
/** The body meets the ground at frame 27, which is FALL_LANDS in effects.mjs. */
const FALL = [[0, 6], [0.2, 16, -1.4], [0.55, 27], [1, 42]];
/** A struck body gives way and springs back: how stiffly, how soon it settles, and how far a blow can bend it. */
const KNOCK = { stiff: 170, settle: 15, push: 6.4, most: 0.42 };
const wrap = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));
const all = (weight) => [weight, weight, weight];

/** Reads a frame from [progress, frame, shape] keys. A shape above 1 gathers speed on the way there, one below -1 settles. */
export function frameAt(keys, progress) {
  let i = 0;
  while (i < keys.length - 2 && progress > keys[i + 1][0]) i++;
  const [a, from] = keys[i], [b, to, shape = 1] = keys[i + 1], t = clamp((progress - a) / (b - a), 0, 1);
  return from + (to - from) * (shape < 0 ? 1 - (1 - t) ** -shape : t ** shape);
}

/**
 * A skinned figure driven by the shared clips. Everything follows the gameplay pose, so timing stays with the game:
 * feet move with distance covered, attacks and deaths with their progress. `geometry` may be left out in tests.
 */
export function createFigureActor({ kind, hostile = true, actor = null, motion, model = null, materials = [] }) {
  const figure = FIGURES[kind], puppet = createPuppet(motion), { named, rest } = puppet, size = actorSize(actor);
  const object = new THREE.Group(), meshes = [];
  const fitShield = kind === "warden" ? createShieldFit(puppet) : null;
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
  let last = null, travelled = start, phase = start, stride = 0, twist = 0, reversed = false, attackWeight = 0, spent = 0, before = { attack: 0, windup: 0, death: 0, hit: 0, skill: null, weight: 0 }, carry = 0, lastSwing = SWINGS.cleave;
  const cape = { tilt: 0.05, sway: 0, tiltSpeed: 0, swaySpeed: 0 };
  const strides = { walk: strideOf(motion, figure.walk ?? "walk"), run: strideOf(motion, "run") };
  const travel = { x: 0, z: 0, fromX: 0, fromZ: 0 }, toes = new THREE.Vector3();
  const feet = ["l", "r"].map((side) => ({ side, yaw: 0, from: 0, step: 1, ahead: 0, along: 0, swing: 0, turned: 0, at: new THREE.Vector3(), sole: new THREE.Quaternion() }));
  const knock = { x: 0, z: 0, speedX: 0, speedZ: 0 }, stance = [0, 0, 0, 0], ankles = [new THREE.Vector3(), new THREE.Vector3()], soles = [new THREE.Quaternion(), new THREE.Quaternion()];
  let flinch = 0, fallen = 0;
  let twistSpeed = 0, back = 0, faced = 0, turning = 0, calm = 0;

  /** Follows the direction of travel in the world, so turning the body does not disturb it. */
  function head(pose, dt, first) {
    let x = pose.x - travel.fromX, z = pose.z - travel.fromZ, length = Math.hypot(x, z);
    travel.fromX = pose.x;
    travel.fromZ = pose.z;
    if (first || length < 1e-5 || length > 2) {
      const sin = Math.sin(pose.yaw), cos = Math.cos(pose.yaw);
      x = pose.forward * sin + pose.strafe * cos;
      z = pose.forward * cos - pose.strafe * sin;
      length = Math.hypot(x, z);
    }
    if (length < 1e-5) return;
    travel.x = first ? x / length : damp(travel.x, x / length, 12, dt);
    travel.z = first ? z / length : damp(travel.z, z / length, 12, dt);
  }

  /** Lays a gait, mirrored in time by `back`, and adds up how far each foot is ahead of the hips and along the movement. */
  function stepOut(clip, strideAt, weight) {
    if (!(weight > 0)) return;
    const turned = smoothstep(back, 0, 1), last = motion.clips[clip].frames - 1, mirrored = MIRROR[clip] - phase;
    if (weight * turned < 1) puppet.lay(clip, phase * last, all(weight * (1 - turned) / (1 - weight * turned)));
    if (turned > 0) puppet.lay(clip, mirrored * last, all(weight * turned));
    for (const foot of feet) {
      const onward = strideAt(foot.side, phase) * (1 - turned), backward = turned > 0 ? strideAt(foot.side, mirrored) * turned : 0;
      foot.ahead += (onward + backward - foot.ahead) * weight;
      foot.along += (onward - backward - foot.along) * weight;
    }
  }

  /** Decides where each foot points: along with the hips while moving, otherwise planted until the body turns too far. */
  function turnFeet(moving, dt, first) {
    const yaw = object.rotation.y, spun = first ? 0 : wrap(yaw - faced);
    faced = yaw;
    if (dt > 0) turning = damp(turning, spun / dt, 30, dt);
    if (first) turning = 0;
    calm = Math.abs(turning) < 0.3 ? calm + dt : 0;
    if (first || puppet.grip < 0.01) {
      for (const foot of feet) Object.assign(foot, { yaw, step: 1 });
      return;
    }
    // Where the turn is heading: it slows down as it nears the cursor.
    const goal = yaw + clamp(turning / 12, -1.1, 1.1), pace = Math.min(1, Math.abs(turning) / 8);
    for (const foot of feet) foot.yaw = yaw + clamp(wrap(foot.yaw - yaw), -FOOT_LIMIT, FOOT_LIMIT);
    if (moving > 0.5) {
      for (const foot of feet) {
        foot.step = 1;
        foot.yaw = damp(foot.yaw, yaw + twist, (9 + 17 * foot.swing) * smoothstep(moving, 0.5, 1), dt);
      }
      return;
    }
    const [left, right] = feet, off = (foot) => Math.abs(goal - foot.yaw), lift = (foot) => Object.assign(foot, { from: foot.yaw, step: 0 });
    if (left.step >= 1 && right.step >= 1) {
      const limit = calm > 0.35 ? SETTLE_AT : attackWeight > 0 ? STEP_AT * 0.65 : STEP_AT;
      // The foot on the side of the turn opens first, so the legs never wind round each other.
      const opening = goal > (left.yaw + right.yaw) / 2 ? left : right, other = opening === left ? right : left;
      if (Math.max(off(left), off(right)) > limit) lift(off(opening) > limit * 0.5 ? opening : other);
    } else {
      const [moved, other] = left.step < 1 ? [left, right] : [right, left];
      if (other.step >= 1 && moved.step > 1 - 0.4 * pace && off(other) > 0.12) lift(other);
    }
    for (const foot of feet) if (foot.step < 1) {
      foot.step = Math.min(1, foot.step + dt / ((0.24 - 0.11 * pace) * Math.sqrt(size)));
      foot.yaw = foot.from + (goal - foot.from) * smoothstep(foot.step, 0, 1);
    }
  }

  /** Turns the hips towards the feet and puts each foot down where it belongs, with the chest still facing the aim. */
  function plant(moving, dt, first) {
    turnFeet(moving, dt, first);
    const { grip } = puppet, yaw = object.rotation.y, sin = Math.sin(yaw), cos = Math.cos(yaw), [left, right] = feet;
    for (const foot of feet) foot.turned = wrap(foot.yaw - yaw) * grip;
    const hips = twist * grip + (left.turned + right.turned) / 2 * 0.6 * (1 - moving);
    legs.setFromAxisAngle(Y, hips);
    const astray = Math.abs(travel.x * cos - travel.z * sin) * moving;
    if (Math.max(Math.abs(hips), Math.abs(left.turned), Math.abs(right.turned), astray) < 0.001) return;
    for (const foot of feet) {
      const { side, step, ahead, along, turned, at } = foot, bone = named[`foot_${side}`];
      puppet.place(bone, at);
      // A foot on the ground follows the movement; one swinging through the air follows the hips.
      foot.swing = smoothstep(at.y, 0.2, 0.4) * 0.8;
      const stride = along * (1 - foot.swing) * grip, free = ahead * foot.swing * grip;
      at.z -= ahead * grip;
      at.applyAxisAngle(Y, turned);
      at.x += (travel.x * cos - travel.z * sin) * stride + Math.sin(turned) * free;
      at.z += (travel.x * sin + travel.z * cos) * stride + Math.cos(turned) * free;
      if (step < 1) at.y += Math.sin(step * Math.PI) * 0.09 * grip;
      puppet.facing(bone, foot.sole).premultiply(turn.setFromAxisAngle(Y, turned));
    }
    // Legs never pass through each other, however far the movement is from where the hips can point.
    const gap = (left.at.x - right.at.x) * Math.cos(hips) - (left.at.z - right.at.z) * Math.sin(hips);
    if (gap < CLEARANCE) for (const { at } of feet) {
      const aside = (CLEARANCE - gap) / 2 * (at === left.at ? 1 : -1) * grip;
      at.x += aside * Math.cos(hips);
      at.z -= aside * Math.sin(hips);
    }
    puppet.turn(named.pelvis, legs);
    for (const name of SPINE) puppet.turn(named[name], turn.setFromAxisAngle(Y, -hips / SPINE.length));
    // Halfway between two gaits a foot can point down while it is low, so keep the toes out of the floor.
    const mixing = 4 * back * (1 - back) * grip;
    for (const { side, turned, at, sole } of feet) {
      if (mixing > 0) at.y += Math.max(0, 0.025 - at.y - toes.copy(named[`ball_${side}`].position).applyQuaternion(sole).y) * mixing;
      puppet.turn(named[`thigh_${side}`], turn.setFromAxisAngle(Y, (turned - hips) * 0.6));
      puppet.reach(side, at, sole);
    }
  }

  function locomotion(pose, time, dt, first) {
    const moving = smoothstep(pose.speed, 0.12, 1), running = figure.walkOnly ? 0 : smoothstep(pose.speed, 1.9, 3.4);
    head(pose, dt, first);
    const angle = wrap(Math.atan2(travel.x, travel.z) - pose.yaw);
    if (Math.abs(angle) > 1.95) reversed = true;
    else if (Math.abs(angle) < 1.5) reversed = false;
    const heading = reversed ? angle - Math.sign(angle) * Math.PI : angle;
    const wanted = clamp(heading, -HIP_LIMIT, HIP_LIMIT) * moving;
    // A spring, so the hips swing over smoothly when the figure starts walking backwards.
    const lag = twist - wanted, pull = Math.exp(-16 * dt), push = (twistSpeed + 16 * lag) * dt;
    twistSpeed = first ? 0 : clamp((twistSpeed - 16 * push) * pull, -10, 10);
    twist = first ? wanted : twist + clamp((lag + push) * pull - lag, -10 * dt, 10 * dt);
    back = first ? Number(reversed) : clamp(back + (reversed ? dt : -dt) / 0.16, 0, 1);
    let covered = (pose.stride - stride) / STRIDE_PER_METRE;
    if (first || Math.abs(covered) > 2) covered = 0;
    stride = pose.stride;
    travelled += covered / ((figure.cycle ?? (CYCLE.walk + (CYCLE.run - CYCLE.walk) * running)) * size);
    phase = travelled - Math.floor(travelled);
    const walk = figure.walk ?? "walk";
    puppet.lay(figure.idle, time * FRAME_RATE * (figure.idlePace ?? 1) + offset, all(1));
    if (figure.ease) puppet.lay("idle", time * FRAME_RATE + offset, figure.ease);
    // The motion rig is Z-up in the pelvis parent space.
    const idleHeight = named.pelvis.position.z;
    for (const foot of feet) foot.ahead = foot.along = 0;
    stepOut(walk, strides.walk, moving);
    stepOut("run", strides.run, moving * running);
    // A drawn weapon stays closer to its guard than an empty hand would.
    if (figure.carry) puppet.lay(figure.idle, time * FRAME_RATE + offset, [0, moving * figure.carry[0], moving * figure.carry[1]]);
    if (figure.gait && moving > 0) {
      // Keep the sampled footfalls in place while damping the clip's vertical travel.
      feet.forEach(({ side }, i) => {
        puppet.place(named[`foot_${side}`], ankles[i]);
        puppet.facing(named[`foot_${side}`], soles[i]);
      });
      named.pelvis.position.z += (idleHeight - named.pelvis.position.z) * figure.gait.bounce * moving - figure.gait.drop * moving;
      feet.forEach(({ side }, i) => puppet.reach(side, ankles[i], soles[i]));
      for (const name of SPINE) puppet.turn(named[name], turn.setFromAxisAngle(X, figure.gait.lean * moving / SPINE.length));
    }
    if (figure.upright) for (const name of SPINE) puppet.turn(named[name], turn.setFromAxisAngle(X, -figure.upright * (0.35 + 0.65 * moving) * (1 - smoothstep(pose.death, 0, 0.1)) / SPINE.length));
    return moving;
  }

  /** Adds the weight of a blow: `ready` runs 0 to 1 up to the moment it starts to fall, `after` from there to the end. */
  function heave(name, ready, after, weight) {
    const body = BODY[name];
    if (!body || !(weight > 0)) return;
    const coil = smoothstep(ready, 0.1, 0.75) * (1 - smoothstep(after, 0, 0.4)) * weight;
    const drive = smoothstep(after, 0.1, 0.42) * (1 - smoothstep(after, 0.5, 1)) * weight;
    for (let i = 0; i < 4; i++) stance[i] += body.coil[i] * coil + body.drive[i] * drive;
  }

  /** Moves the hips over feet that stay where they are, and bends and turns the back. */
  function settle(pose, dt, first) {
    // In steps short enough for the spring at any frame rate.
    for (let left = first ? 0 : dt; left > 1e-6; left -= 0.008) {
      const step = Math.min(left, 0.008);
      for (const [at, speed] of [["x", "speedX"], ["z", "speedZ"]]) {
        knock[speed] -= (knock[at] * KNOCK.stiff + knock[speed] * KNOCK.settle) * step;
        knock[at] += knock[speed] * step;
      }
    }
    const { grip } = puppet, yaw = object.rotation.y, sin = Math.sin(yaw), cos = Math.cos(yaw);
    const aside = (knock.x * cos - knock.z * sin) * grip, onward = (knock.x * sin + knock.z * cos) * grip;
    const [shift, drop, spin, lean] = stance.map((value) => value * grip), bent = Math.hypot(aside, onward);
    if (Math.abs(shift) + Math.abs(drop) + Math.abs(spin) + Math.abs(lean) + bent < 0.002) return;
    ["l", "r"].forEach((side, i) => {
      puppet.place(named[`foot_${side}`], ankles[i]);
      puppet.facing(named[`foot_${side}`], soles[i]);
    });
    named.pelvis.position.x += aside * 0.3;
    named.pelvis.position.y -= drop + bent * 0.12;
    named.pelvis.position.z += shift + onward * 0.3;
    ["l", "r"].forEach((side, i) => puppet.reach(side, ankles[i], soles[i]));
    for (const name of SPINE) {
      puppet.turn(named[name], turn.setFromAxisAngle(X, (lean + onward) / SPINE.length));
      puppet.turn(named[name], turn.setFromAxisAngle(Z, -aside / SPINE.length));
      puppet.turn(named[name], turn.setFromAxisAngle(Y, (spin + aside * 0.5) / SPINE.length));
    }
  }

  function strike(pose, windup, swing, moving, dt, first) {
    if (hostile && swing) lastSwing = SWINGS[swing];
    const { clip, keys, fade, body } = hostile ? lastSwing : figure.attack, attacking = pose.attack > 0, done = hostile ? 2 : 1;
    // The rules are finished with a blow long before a heavy weapon is back on guard, so the clip runs on for a moment.
    const ready = hostile && !attacking && windup > 0;
    spent = attacking ? done - pose.attack : ready || !spent || spent > done + RECOVERY ? 0 : Math.max(done, spent) + dt * 3;
    const progress = ready ? windup : spent || done + RECOVERY, active = ready || spent > 0;
    const wanted = active ? smoothstep(progress, 0, fade[0]) * (1 - smoothstep(progress, fade[1], done + RECOVERY)) : 0;
    attackWeight = first ? wanted : attackWeight + clamp(wanted - attackWeight, -dt * 16, dt * 24);
    // A loosed arrow is gone from the hand until the next one is drawn.
    if (figure.arrow) named.weapon.scale.setScalar(attacking && (hostile ? progress > 1.5 && progress < 1.87 : progress > 0.5 && progress < 0.86) ? 1e-3 : 1);
    if (attackWeight <= 0) return;
    puppet.lay(clip, frameAt(keys, progress), [attackWeight * (1 - moving), attackWeight, attackWeight]);
    if (active) heave(body, hostile ? progress : progress / 0.33, hostile ? progress - 1 : (progress - 0.33) / 0.34, attackWeight);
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
    /** Where the hero's shield is drawn. */
    get shield() {
      if (!fitShield) return null;
      named.bow.updateWorldMatrix(true, false);
      return named.bow.getWorldPosition(new THREE.Vector3());
    },
    get bow() {
      if (!figure.arrow) return null;
      named.bow.updateWorldMatrix(true, false);
      return named.bow.getWorldPosition(new THREE.Vector3());
    },
    update(pose, { time = 0, windup = 0, swing = null, dodge = null, action = null, sunk = 0, blow = null } = {}) {
      object.visible = pose.death < 1;
      if (!object.visible) return;
      object.position.set(pose.x, -sunk, pose.z);
      object.rotation.y = pose.yaw;
      const first = last === null || time - last > 0.5, dt = first ? 0 : clamp(time - last, 0, 0.1);
      last = time;
      const skill = !dodge && !pose.death && action && SKILL_CLIPS[action.skill] ? action.skill : null;
      // Anything that cuts across what was playing eases out of the old pose instead of jumping.
      if (!first && ((attackWeight > 0.05 && (pose.attack > before.attack + 0.2 || (windup > 0 && !before.windup && !pose.attack))) || (before.death === 0 && pose.death > 0)
        || (skill !== before.skill && before.weight > 0.05))) { puppet.hold(); carry = 1; }
      const struck = !first && pose.hit > before.hit + 0.001 && !before.rising, rising = !first && pose.hit > before.hit;
      if (struck || (!first && before.death === 0 && pose.death > 0)) {
        const { x, z, strength = 1 } = blow ?? { x: -Math.sin(pose.yaw), z: -Math.cos(pose.yaw) };
        const push = KNOCK.push * strength * (figure.flinch ?? 1);
        if (struck) {
          const room = clamp(1 - (knock.x * x + knock.z * z) / KNOCK.most, 0, 1);
          knock.speedX += x * push * room;
          knock.speedZ += z * push * room;
        }
        // Bodies fall on their backs, so one struck from the side turns a little to fall away from the blow.
        if (pose.death > 0) fallen = clamp(wrap(Math.atan2(-x, -z) - pose.yaw), -0.45, 0.45) || (offset / 97 - 0.5) * 0.5;
      }
      before = { attack: pose.attack, windup, death: pose.death, hit: pose.hit, rising, skill, weight: 0 };
      stance.fill(0);
      if (pose.death > 0) object.rotation.y += fallen * smoothstep(pose.death, 0, 0.3);
      const moving = locomotion(pose, time, dt, first);
      strike(pose, windup, swing, moving, dt, first);
      if (skill) {
        const [clip, keys, body] = SKILL_CLIPS[skill], t = action.progress, end = keys.at(-1)[1];
        const weight = before.weight = action.loop ? smoothstep(action.weight ?? 1, 0, 1) : smoothstep(t, 0, 0.16) * (1 - smoothstep(t, 0.72, 1));
        puppet.lay(clip, action.loop ? end * t : frameAt(keys, t), [weight * (1 - moving), weight, weight], false);
        if (!action.loop) heave(body, t / 0.4, (t - 0.4) / 0.24, weight);
        if (figure.arrow) named.weapon.scale.setScalar(clip === "snare" || (t >= 0.5 && (clip === "fan" || clip === "rain" || clip === "bow")) ? 1e-3 : 1);
      }
      const reeling = pose.hit > 0 ? Math.min(1, (1 - pose.hit) * 6) * pose.hit * (1 - 0.65 * attackWeight) * (figure.flinch ?? 1) : 0;
      // Blow after blow, the arms stay up rather than starting over each time.
      flinch = first ? reeling : flinch + clamp(reeling - flinch, -dt * 6, dt * 24);
      if (flinch > 0) puppet.lay("hit", (1 - pose.hit) * 8, [0, flinch, flinch * 0.7], false);
      if (dodge) roll(dodge, pose);
      if (pose.death > 0) puppet.lay("death", frameAt(FALL, pose.death), all(smoothstep(pose.death, 0, 0.12)), false);
      plant(moving, dt, first);
      settle(pose, dt, first);
      carry = first ? 0 : Math.max(0, carry - dt * 12);
      puppet.blend(smoothstep(carry, 0, 1));
      followCloth(pose, time, dt, first, moving);
      fitShield?.();
    },
    dispose() {
      skeleton?.dispose();
      for (const material of materials) material.dispose();
    },
  };
}

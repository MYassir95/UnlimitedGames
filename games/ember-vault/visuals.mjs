import { ENEMY_WINDUP, PLAYER_IMPACT_DELAY } from "./combat.mjs";

/** How far an attack has extended: 0 at rest, 1 at full reach halfway through. */
export function strikeAmount(pose) {
  return pose.attack > 0 ? Math.sin((1 - pose.attack) * Math.PI) : 0;
}

/** The held weapon in the hero's local space; negative x is the character's right hand. */
export function weaponPose(strike, kind = null) {
  // The Warden slashes from the outside in; staves and arrows only tip forward.
  const turn = kind === "warden" ? -0.5 + strike * 1.5 : 0;
  return { x: -0.59, y: 1.05 + strike * 0.2, z: 0.25 + strike * 0.35, angle: 0.4 + strike, turn, half: 0.52 };
}

/** Where the Warden's blade starts and ends, measured from its grip towards the tip. */
export const BLADE = Object.freeze({ base: 0.07, tip: 0.99 });

// World positions along the hero's held weapon; `at` takes a distance from its centre towards the tip.
export function heroWeapon(pose, kind = null) {
  const weapon = weaponPose(strikeAmount(pose), kind);
  const c = Math.cos(pose.yaw), s = Math.sin(pose.yaw);
  return { half: weapon.half, at(distance) {
    const reach = Math.sin(weapon.angle) * distance;
    const x = weapon.x + Math.sin(weapon.turn) * reach, z = weapon.z + Math.cos(weapon.turn) * reach;
    return { x: pose.x + x * c + z * s, y: weapon.y + Math.cos(weapon.angle) * distance, z: pose.z - x * s + z * c };
  } };
}

/** Warning state for an enemy: visible from the first moment of its wind-up, progress reaches 1 as it commits. */
export function windupState(attack) {
  const active = attack?.windup > 0;
  const progress = attack?.windup > PLAYER_IMPACT_DELAY
    ? 1 - (attack.windup - PLAYER_IMPACT_DELAY) / (ENEMY_WINDUP - PLAYER_IMPACT_DELAY) : Number(Boolean(active));
  return { active, progress };
}

export function actorSize(actor) {
  return actor?.boss ? 1.65 : actor?.elite ? 1.15 : 1;
}

/** Overhead anchor heights in world units, clear of the tallest silhouette in each tier. */
export function overheadHeights(actor) {
  return actor?.boss ? { bar: 3.8, warning: 4.1, disc: 1.1 }
    : actor?.elite ? { bar: 2.45, warning: 2.8, disc: 0.65 } : { bar: 2.15, warning: 2.45, disc: 0.65 };
}

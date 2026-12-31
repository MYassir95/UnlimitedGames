import { canStandInZone, clearLine } from "../combat.mjs";
import { standsInTheWay, worldAt } from "../zone.mjs";

const length = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** Even a leap tests each short step. Do not slide sideways onto a plate when one axis meets a wall. */
export function stepEnemy(world, actor, x, z) {
  const { hazards, move } = world, bound = Boolean(actor.boss);
  if (!hazards.deters(actor, actor.x + x, actor.z)) move(actor, x, 0, bound);
  if (!hazards.deters(actor, actor.x, actor.z + z)) move(actor, 0, z, bound);
}

/** A clear shot also has to clear the merchant and the things that stand in the middle of rooms. */
export function openLane({ floor, hero }, enemy, distance) {
  if (!clearLine(floor, enemy, hero)) return false;
  for (let d = 0.3; d < distance; d += 0.3) {
    if (standsInTheWay(floor, enemy.x + (hero.x - enemy.x) * d / distance, enemy.z + (hero.z - enemy.z) * d / distance)) return false;
  }
  return true;
}

function walk({ world, enemy, speed, dt }, x, z, limit = Infinity) {
  const distance = Math.hypot(x, z);
  if (!distance) return;
  const scale = Math.min(speed * dt, limit) / distance;
  stepEnemy(world, enemy, x * scale, z * scale);
}

/** Hold a corner until clear of it. Someone pressed up against a prop may need to return to the cell centre first. */
function approach(args) {
  const { world, enemy, state, distance, lane } = args;
  if (lane && distance <= 1) return;
  const { navigation, hero } = world, cell = navigation.cellOf(enemy);
  if (state.waypoint && length(state.waypoint, enemy) < 0.1) delete state.waypoint;
  if (lane && distance <= 4) delete state.waypoint;
  else if (!state.waypoint) {
    const next = navigation.field().nextStep(cell.x, cell.y);
    if (next) state.waypoint = worldAt(next);
  }
  const toward = state.waypoint ?? hero, before = length(toward, enemy);
  walk(args, toward.x - enemy.x, toward.z - enemy.z, Math.min(before, lane ? distance - 1 : Infinity));
  if (length(toward, enemy) >= before && length(enemy, worldAt(cell)) > 0.1) state.waypoint = worldAt(cell);
}

/** Strafe around the hero. Turn back at an edge instead of pushing against it for a whole turn. */
function circle(args, inward = 0) {
  const { world, enemy, state, distance } = args;
  if (!distance) return walk(args, 1, 0);
  state.side ??= world.rng.pick([-1, 1]);
  const dx = (world.hero.x - enemy.x) / distance, dz = (world.hero.z - enemy.z) / distance;
  for (let i = 0; i < 2; i++) {
    const x = dz * state.side + dx * inward, z = -dx * state.side + dz * inward;
    const ahead = 0.45 / Math.hypot(x, z), px = enemy.x + x * ahead, pz = enemy.z + z * ahead;
    if (canStandInZone(world.floor, px, pz) && !world.hazards.deters(enemy, px, pz)) return walk(args, x, z);
    state.side *= -1;
  }
  if (distance > 1.4) approach(args);
  else walk(args, -dx, -dz);
}

function chase(args) {
  const { world, enemy, state, lane, distance, dt } = args;
  // Swift leaders break sideways before closing again. A burst never carries a hit.
  if (enemy.affix === "swift" && lane && distance < 8 && (state.dashAt ?? 0) <= world.time) {
    state.dashAt = world.time + 3;
    state.dash = 0.35;
  }
  if (state.dash > 0 && lane) {
    state.dash -= dt;
    circle({ ...args, speed: args.speed * 5 }, distance > 2.5 ? 1.6 : 0);
    return false;
  }
  if (lane && state.waiting != null && distance < 1.4) circle(args, distance < 1 ? -0.5 : 0.25);
  else approach(args);
}

/** How far a shooter looks for a shield to stand behind, and how far off the line behind it is close enough. */
const COVER = { within: 9, slack: 0.45 };

/** Step behind a shield bearer, so a shot at the back rank has to go round it or through it. Returns whether there is one. */
function takeCover(args, near, far) {
  const { world, enemy, distance } = args, { hero } = world;
  let shield, closest = COVER.within;
  for (const other of world.enemies) {
    const away = length(other, enemy);
    if (other.kind === "bulwark" && other.hp > 0 && !(other.rise > 0) && away < closest && length(other, hero) < far - 1) [shield, closest] = [other, away];
  }
  if (!shield) return false;
  const front = length(shield, hero), hold = Math.min(far - 0.3, Math.max(near, front + 1.6, distance));
  if (front < 0.5) return false;
  const x = hero.x + (shield.x - hero.x) * hold / front - enemy.x, z = hero.z + (shield.z - hero.z) * hold / front - enemy.z;
  const off = Math.hypot(x, z);
  if (off <= COVER.slack) return true;
  const px = enemy.x + x / off * 0.45, pz = enemy.z + z / off * 0.45;
  if (!canStandInZone(world.floor, px, pz) || world.hazards.deters(enemy, px, pz)) return false;
  walk(args, x, z, off);
  return true;
}

function keepRange(args, near, far) {
  const { state, lane, distance, dt } = args;
  if (!lane || distance > far) return approach(args);
  if (takeCover(args, near, far)) return;
  // One short retreat per cast. After that, hold the distance or give ground sideways.
  state.retreat ??= 0.9;
  if (distance < near && state.retreat > 0) {
    state.retreat -= dt;
    circle(args, -2);
  } else circle(args, distance > far - 0.5 ? 0.6 : 0);
}

function skirmish(args) { keepRange(args, 7, 9.8); }
function keepAway(args) { keepRange(args, 5, 8.5); }

function advance(args) {
  const { world, enemy, state, dt } = args;
  const desired = Math.atan2(world.hero.x - enemy.x, world.hero.z - enemy.z);
  state.yaw ??= desired;
  const turn = Math.atan2(Math.sin(desired - state.yaw), Math.cos(desired - state.yaw));
  state.yaw += Math.sign(turn) * Math.min(Math.abs(turn), dt * 1.35);
  chase(args);
  return Math.abs(turn) < 0.35;
}

function prowl(args) {
  const { world, enemy, state, distance, lane, dt } = args;
  const { aim, hero } = world;
  if (!lane || distance > 6.4) {
    approach(args);
    return false;
  }
  if (state.last >= 0 && state.cooldown > 0.45) {
    circle(args, -2);
    return false;
  }
  const back = (hero.x - enemy.x) * aim.x + (hero.z - enemy.z) * aim.z;
  state.hunt = (state.hunt ?? 0) + dt;
  if (back > distance * 0.55 || state.hunt > 2.4) {
    if (state.waiting != null) circle(args);
    return true;
  }
  state.side ??= (hero.x - enemy.x) * aim.z - (hero.z - enemy.z) * aim.x > 0 ? 1 : -1;
  circle(args, (distance - 4.3) * 0.65);
  return false;
}

function trudge(args) {
  if (args.lane && args.distance < 2.4 && args.state.waiting != null) circle(args, 0.4);
  else approach(args);
}

/** Return false to keep moving before committing. Navigation and posture live only in this world. */
export const BEHAVIOURS = { chase, skirmish, keepAway, advance, prowl, trudge };

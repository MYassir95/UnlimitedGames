import { expeditionDepth } from "./expeditions.mjs";
/**
 * Every enemy attack in the game, as data.
 *
 * An attack is `windup` seconds of warning, one instant when everything inside `shape` is hit, then `recovery`
 * seconds standing still. It follows the player for the first `track` seconds of the wind-up and is fixed after that.
 * It can start when the player is between `from` and `reach` metres away. `damage` multiplies the enemy's own damage.
 * `swing` names the animation in render/figures.mjs. Optional:
 * - `at: "target"` places the shape on the player instead of on the enemy.
 * - `leap` carries the enemy that many metres forward just before the hit, or onto the shape with `leap: "target"`.
 * - `chain` names the attack that follows at once, whatever the distance. `{ within, near, far }` names two, and where
 *   the hero stands decides: up to `within` metres away it is `near`.
 * - `overreach` leaves a guardian open for that many seconds when this blow, and all it was chained to, touched nobody.
 * - `crash` does the same when a wall or the edge of the arena cuts its `leap` short.
 * - `echo` strikes the same place once more, a dodge later.
 * - `projectile.flight` is part of the warning. Release before impact, keeping the locked line until contact.
 *
 * Shapes are in metres, facing +z. A player whose position is inside is hit, and the warning draws the same shape:
 * - circle: `radius`, optionally repeated at `points`
 * - cone: `radius` and full `angle`
 * - ring: safe inside `inner`, hit out to `outer`
 * - line: `length` and `width`, optionally repeated at `turns`
 */
const DEGREE = Math.PI / 180;

/** Burning elites leave a second, stationary warning at the hero's feet after every swing. */
export const AFTERBURN = { id: "afterburn", windup: 1.15, track: 0, damage: 1.1, shape: { type: "circle", radius: 2.3 } };

export const ENEMY_ATTACKS = {
  husk: { behaviour: "chase", rest: 0.35, attacks: [
    { id: "rake", swing: "rake", windup: 0.5, track: 0.2, recovery: 0.65, reach: 1.5, damage: 1.2, shape: { type: "cone", radius: 1.9, angle: 110 * DEGREE } },
  ] },
  cultist: { behaviour: "chase", rest: 0.6, attacks: [
    { id: "lunge", swing: "cleave", windup: 0.7, track: 0.35, recovery: 0.9, reach: 3.4, damage: 1.5, leap: 2.8, shape: { type: "line", length: 3.9, width: 1.1 } },
  ] },
  archer: { behaviour: "skirmish", rest: 1.4, attacks: [
    { id: "arrow", swing: "shoot", windup: 1.35, track: 0.75, recovery: 0.7, reach: 10, damage: 1.35,
      projectile: { kind: "ranger", range: 12, flight: 0.2 }, shape: { type: "line", length: 12, width: 1.2 } },
  ] },
  acolyte: { behaviour: "keepAway", rest: 1.1, attacks: [
    { id: "seal", swing: "ritual", windup: 1.45, track: 0.65, recovery: 1, reach: 9, damage: 1.6,
      at: "target", shape: { type: "circle", radius: 2 } },
  ] },
  bulwark: { behaviour: "advance", rest: 0.65, attacks: [
    { id: "shove", swing: "shove", windup: 0.85, track: 0.25, recovery: 1.3, reach: 2.2, damage: 1.25,
      leap: 0.75, shove: 2.1, shape: { type: "cone", radius: 2.65, angle: 110 * DEGREE } },
  ] },
  stalker: { behaviour: "prowl", rest: 1.6, attacks: [
    { id: "pounce", swing: "leap", windup: 1.05, track: 0.55, recovery: 0.85, reach: 6.5, damage: 1.65,
      at: "target", leap: "target", shape: { type: "circle", radius: 1.7 } },
  ] },
  bearer: { behaviour: "trudge", rest: 0.6, attacks: [
    { id: "burst", swing: "burst", windup: 1.4, track: 0, recovery: 1, reach: 2.75, damage: 1.9,
      friendlyFire: 2, shape: { type: "circle", radius: 3.3 } },
  ] },
  elite: { behaviour: "chase", rest: 0.4, attacks: [
    { id: "sweep", swing: "cleave", windup: 0.65, track: 0.25, recovery: 0.8, reach: 2, damage: 1.4, shape: { type: "cone", radius: 2.5, angle: 200 * DEGREE } },
    { id: "thrust", swing: "slash", windup: 0.7, track: 0.35, recovery: 0.95, reach: 3.2, damage: 1.7, leap: 1.4, shape: { type: "line", length: 4, width: 1.2 } },
  ] },
  gatekeeper: { behaviour: "chase", rest: 0.45, attacks: [
    { id: "sweep", swing: "cleave", windup: 0.8, track: 0.3, recovery: 0.95, reach: 3.2, damage: 1.6, shape: { type: "cone", radius: 3.8, angle: 170 * DEGREE } },
    { id: "slam", swing: "smash", windup: 0.9, track: 0.65, recovery: 1.15, reach: 5.5, damage: 2, overreach: 1.6, shape: { type: "line", length: 6.5, width: 2.6 } },
    { id: "charge", swing: "cleave", windup: 1, track: 0.5, recovery: 1.25, from: 4, reach: 24, damage: 1.8, leap: 8, crash: 2.6, shape: { type: "line", length: 9.5, width: 2.4 } },
  ] },
  "hollow-king": { behaviour: "chase", rest: 0.4, attacks: [
    { id: "cleave", swing: "cleave", windup: 0.7, track: 0.25, recovery: 0.2, reach: 3.6, damage: 1.4, chain: "stomp", shape: { type: "cone", radius: 4.2, angle: 200 * DEGREE } },
    { id: "stomp", swing: "smash", windup: 0.65, track: 0, recovery: 1.1, reach: 0, damage: 1.5, overreach: 1.6, shape: { type: "circle", radius: 3.2 } },
    { id: "fan", swing: "smash", windup: 0.85, track: 0.35, recovery: 1, reach: 9, damage: 1.7, shape: { type: "line", length: 10, width: 1.5, turns: [-34 * DEGREE, 0, 34 * DEGREE] } },
    { id: "ring", swing: "smash", windup: 0.95, track: 0, recovery: 1, reach: 7, damage: 1.7, shape: { type: "ring", inner: 2.6, outer: 7.5 } },
    { id: "leap", swing: "smash", windup: 0.95, track: 0.45, recovery: 1.1, from: 4.5, reach: 24, damage: 1.8, overreach: 1.6, at: "target", leap: "target", shape: { type: "circle", radius: 2.7 } },
  ] },
  "vault-heart": { behaviour: "chase", rest: 0.35, attacks: [
    { id: "pound", swing: "pound", windup: 0.7, track: 0, recovery: 0.9, reach: 3.4, damage: 1.5, shape: { type: "circle", radius: 3.9 } },
    { id: "cross", swing: "pound", windup: 0.85, track: 0.35, recovery: 0.2, reach: 11, damage: 1.5, chain: "saltire", shape: { type: "line", length: 11, width: 2, turns: [0, 90 * DEGREE, 180 * DEGREE, 270 * DEGREE] } },
    { id: "saltire", swing: "pound", windup: 0.75, track: 0, recovery: 1.1, reach: 0, damage: 1.5, overreach: 1.6, shape: { type: "line", length: 11, width: 2, turns: [45 * DEGREE, 135 * DEGREE, 225 * DEGREE, 315 * DEGREE] } },
    { id: "burst", swing: "pound", windup: 0.9, track: 0.4, recovery: 0.95, reach: 24, damage: 1.6, at: "target", shape: { type: "circle", radius: 1.6, points: [[0, 0], [0, 4], [3.8, 1.24], [2.35, -3.24], [-2.35, -3.24], [-3.8, 1.24]] } },
    { id: "wave", swing: "pound", windup: 0.95, track: 0.4, recovery: 1.15, reach: 11, damage: 1.8, shape: { type: "cone", radius: 11, angle: 80 * DEGREE } },
  ] },
};

/** The second half opens with a new pattern at any distance, with a full warning even after a skip. */
export const SECOND_PHASE = {
  gatekeeper: { behaviour: "chase", rest: 0.3, attacks: [
    { id: "split", swing: "smash", windup: 0.9, track: 0.45, recovery: 0.85, reach: 24, damage: 2,
      shape: { type: "line", length: 11, width: 2.4, turns: [-35 * DEGREE, 0, 35 * DEGREE] } },
    { id: "rush", swing: "cleave", windup: 0.8, track: 0.4, recovery: 0.2, reach: 24, damage: 1.9,
      leap: 7, crash: 2.6, chain: "return", shape: { type: "line", length: 9.5, width: 2.8 } },
    { id: "return", swing: "cleave", windup: 0.85, track: 0.45, recovery: 1.05, reach: 0, damage: 1.9,
      leap: 7, crash: 2.6, overreach: 1.6, shape: { type: "line", length: 9.5, width: 2.8 } },
    { id: "backswing", swing: "cleave", windup: 0.75, track: 0.3, recovery: 0.9, reach: 4, damage: 1.8,
      shape: { type: "cone", radius: 4.7, angle: 240 * DEGREE } },
  ] },
  "hollow-king": { behaviour: "chase", rest: 0.35, attacks: [
    { id: "descent", swing: "smash", windup: 0.95, track: 0.4, recovery: 0.25, reach: 24, damage: 1.8,
      at: "target", leap: "target", chain: "rebound", shape: { type: "circle", radius: 3 } },
    { id: "rebound", swing: "smash", windup: 0.75, track: 0, recovery: 0.95, reach: 0, damage: 1.65, overreach: 2.2, echo: true,
      shape: { type: "ring", inner: 2.3, outer: 10 } },
    { id: "reap", swing: "cleave", windup: 0.7, track: 0.25, recovery: 0.2, reach: 5, damage: 1.65,
      chain: { within: 3.4, near: "crush", far: "rebound" }, shape: { type: "cone", radius: 5.3, angle: 240 * DEGREE } },
    { id: "crush", swing: "smash", windup: 0.75, track: 0, recovery: 1, reach: 0, damage: 1.75, overreach: 2.2, echo: true,
      shape: { type: "circle", radius: 4.2 } },
  ] },
  "vault-heart": { behaviour: "chase", rest: 0.3, attacks: [
    { id: "fracture", swing: "pound", windup: 0.85, track: 0.35, recovery: 0.2, reach: 24, damage: 1.75,
      shape: { type: "line", length: 16, width: 1.9, turns: [0, 60, 120, 180, 240, 300].map((a) => a * DEGREE) }, chain: "rupture" },
    { id: "rupture", swing: "pound", windup: 0.75, track: 0, recovery: 0.2, reach: 0, damage: 1.7,
      shape: { type: "line", length: 16, width: 1.9, turns: [30, 90, 150, 210, 270, 330].map((a) => a * DEGREE) }, chain: "collapse" },
    { id: "collapse", swing: "pound", windup: 0.75, track: 0, recovery: 1.1, reach: 0, damage: 1.7, overreach: 2,
      shape: { type: "ring", inner: 3.2, outer: 13 } },
    { id: "eruption", swing: "pound", windup: 0.95, track: 0.35, recovery: 0.9, reach: 24, damage: 1.8, at: "target",
      shape: { type: "circle", radius: 2, points: [[0, 0], [4, 0], [-4, 0], [0, 4], [0, -4]] } },
    { id: "inferno", swing: "pound", windup: 0.85, track: 0.35, recovery: 1, reach: 12, damage: 1.85,
      shape: { type: "cone", radius: 13, angle: 120 * DEGREE } },
  ] },
};

const CAMPAIGN_PHASE = {
  2: { kind: "hollow-king", attacks: [
    { id: "flanking-cuts", swing: "cleave", windup: 1.05, track: 0.3, recovery: 0.25, reach: 24, damage: 1.6,
      chain: "king-thrust", shape: { type: "line", length: 14, width: 1.6, turns: [-32 * DEGREE, 32 * DEGREE] } },
    { id: "king-thrust", swing: "smash", windup: 0.85, track: 0, recovery: 1, reach: 0, damage: 1.75, overreach: 1.8,
      shape: { type: "line", length: 14, width: 2.2 } },
  ] },
  3: { kind: "vault-heart", attacks: [
    { id: "shrink", swing: "pound", windup: 1.1, track: 0, recovery: 0.25, reach: 24, damage: 1.65,
      chain: "core-burst", shape: { type: "ring", inner: 3.2, outer: 13 } },
    { id: "core-burst", swing: "pound", windup: 0.95, track: 0, recovery: 1, reach: 0, damage: 1.8, overreach: 1.8,
      shape: { type: "circle", radius: 5 } },
  ] },
};

for (const pattern of Object.values(CAMPAIGN_PHASE)) {
  pattern.phase = { ...SECOND_PHASE[pattern.kind], attacks: [...pattern.attacks, ...SECOND_PHASE[pattern.kind].attacks] };
}

/** Second-phase attacks for both live combat and saved warnings. */
export function secondPhase({ data, floor }, enemy) {
  if (enemy.phase !== 2) return undefined;
  const campaign = CAMPAIGN_PHASE[floor.floor];
  const advanced = (data.mode === "campaign" && floor.layoutVersion === 5) || expeditionDepth(data)?.depth >= 4;
  if (enemy.boss && campaign?.kind === enemy.kind && advanced) return campaign.phase;
  return SECOND_PHASE[enemy.kind];
}

/** The attack that follows this one when the hero stands `distance` metres away, or undefined. */
export function chainedAttack({ chain }, attacks, distance) {
  const name = chain?.within ? (distance <= chain.within ? chain.near : chain.far) : chain;
  return name && attacks.find(({ id }) => id === name);
}

/** Recover a missing kind when opening a save from before kinds were stored. */
export function enemyKind(enemy) {
  if (enemy.boss) return ["gatekeeper", "hollow-king", "vault-heart"].includes(enemy.id) ? enemy.id : "gatekeeper";
  return packKind(enemy.id, enemy.elite);
}

/** The original mixture, for older saves and layouts without ranks. */
export function packKind(id, elite) {
  if (elite) return "elite";
  let hash = 0;
  for (const letter of String(id)) hash = (hash * 31 + letter.charCodeAt(0)) >>> 0;
  return hash % 5 < 3 ? "husk" : "cultist";
}

/** Whether a point is inside an attack's area: `{ x, z, dx, dz, shape }`, with (dx, dz) the direction it faces. */
export function insideArea({ x, z, dx, dz, shape }, point) {
  const px = point.x - x, pz = point.z - z, side = px * dz - pz * dx, ahead = px * dx + pz * dz, distance = Math.hypot(px, pz);
  if (shape.type === "circle") return (shape.points ?? [[0, 0]]).some(([a, b]) => Math.hypot(side - a, ahead - b) <= shape.radius);
  if (shape.type === "cone") return distance <= shape.radius && Math.abs(Math.atan2(side, ahead)) <= shape.angle / 2;
  if (shape.type === "ring") return distance >= shape.inner && distance <= shape.outer;
  return (shape.turns ?? [0]).some((turn) => {
    const c = Math.cos(turn), s = Math.sin(turn), along = ahead * c + side * s;
    return along >= 0 && along <= shape.length && Math.abs(side * c - ahead * s) <= shape.width / 2;
  });
}

/**
 * What makes each figure move the way it does. Clip positions are frames at 24 per second.
 * `attack.keys` pairs progress with a frame. For heroes progress runs 0 to 1 over the attack and damage lands at 0.5.
 * A third number in a key shapes the way there: above 1 it gathers speed, below -1 it starts fast and settles.
 * Enemy attacks name a swing instead (see attacks.mjs): 0 to 1 is the wind-up and 1 to 2 the attack, so the blow lands at 1.5.
 * `ease` mixes the relaxed idle into a guard stance per [legs, body, right arm]; `upright` straightens the back.
 * `carry` is how far the arms keep to the idle stance while moving, per [body, right arm].
 * `gait` damps pelvis bounce, lowers the stance and leans the body while moving.
 * `reach` is the distance from the grip to the weapon's far end, or to the crystal for a staff.
 */
export const SWINGS = {
  // Fold over the coals at 16. The basket erupts as the arms fly apart on 20.
  burst: { clip: "burst", keys: [[0, 0], [1, 16, -1.7], [1.5, 20, 1.9], [1.7, 23], [2.6, 34, -1.2]], fade: [0.24, 1.77] },
  // Coil at 11, spring up at 15, close both hooks on the target at 19.
  leap: { clip: "leap", keys: [[0, 0], [1, 11, -1.7], [1.24, 15], [1.5, 19], [1.7, 22], [2.6, 32, -1.2]], fade: [0.26, 1.77] },
  // Brace at 13, drive the shield boss into the target at 17. The sword stays back.
  shove: { clip: "shove", body: "charge", keys: [[0, 0], [1, 13, -1.7], [1.5, 17, 1.9], [1.73, 20], [2.6, 30, -1.2]], fade: [0.28, 1.77] },
  // Raise both hands at 15. The censer marks the ground at 20.
  ritual: { clip: "ritual", body: "cast", keys: [[0, 0], [1, 15, -1.7], [1.5, 20, 1.9], [1.72, 23], [2.6, 34, -1.2]], fade: [0.26, 1.76] },
  // Hold a full draw from 12 to 17. Spawn the arrow at the bow on 17, the string snaps back on 18.
  shoot: { clip: "shoot", body: "loose", keys: [[0, 0], [1, 12, -1.7], [1.5, 17], [1.58, 18], [1.8, 24], [2.6, 33, -1.2]], fade: [0.26, 1.86] },
  rake: { clip: "rake", body: "swing", keys: [[0, 3], [1, 12, -1.7], [1.5, 15, 1.9], [1.7, 18], [2.6, 30, -1.2]], fade: [0.3, 1.7] },
  cleave: { clip: "cleave", body: "swing", keys: [[0, 0], [1, 10, -1.7], [1.5, 15, 1.9], [1.7, 19], [2.6, 32, -1.2]], fade: [0.3, 1.75] },
  slash: { clip: "slash", body: "swing", keys: [[0, 3], [1, 8, -1.7], [1.5, 10.5, 1.9], [1.7, 16], [2.6, 33, -1.2]], fade: [0.3, 1.75] },
  smash: { clip: "smash", body: "fell", keys: [[0, 0], [1, 14, -1.7], [1.5, 20, 1.9], [1.75, 25], [2.6, 36, -1.2]], fade: [0.3, 1.8] },
  pound: { clip: "pound", body: "fell", keys: [[0, 0], [1, 14, -1.7], [1.5, 20, 1.9], [1.75, 26], [2.6, 38, -1.2]], fade: [0.3, 1.8] },
};
/** The dodge roll: 0 to 1 covers the ground, and the rest is getting back up while already free to act. */
export const ROLL = { clip: "roll", keys: [[0, 3], [0.55, 14], [1, 21], [1.5, 25]], fade: [0.12, 1, 1.5] };

/**
 * Each skill's clip and keys. Progress reaches 0.5 on the step that pays for it, and the rest is the recovery.
 * The last entry is a BODY weight to put behind it.
 */
export const SKILL_CLIPS = {
  "shield-bash": ["bash", [[0, 0], [0.3, 7, -1.6], [0.5, 11, 1.8], [1, 25, -1.4]], "charge"],
  // The blade goes up behind the head and waits there before it falls.
  earthsplitter: ["earthsplitter", [[0, 0], [0.36, 10, -1.8], [0.5, 16, 1.7], [0.68, 20], [1, 30]], "fell"],
  "last-bastion": ["bastion", [[0, 0], [0.5, 12, -1.6], [1, 40]]],
  "rift-step": ["blink", [[0, 0], [0.5, 4], [1, 15]]],
  "unstable-orb": ["cast", [[0, 1], [0.28, 6, -1.6], [0.5, 12, 1.4], [0.74, 17], [1, 29]], "hurl"],
  "hollow-star": ["channel", [[0, 0], [0.5, 12, -1.5], [1, 32, 1.3]], "gather"],
  // The staff goes up to the sky and comes down with the first of them.
  starfall: ["earthsplitter", [[0, 0], [0.4, 11, -2], [0.5, 16, 1.5], [0.72, 21], [1, 30]], "fell"],
  "draw-shot": ["bow", [[0, 3], [0.5, 15], [1, 30, -1.4]]],
  "pinning-shot": ["bow", [[0, 3], [0.3, 13, -2], [0.5, 15], [0.66, 20, -1.5], [1, 30]], "kneel"],
  "fan-of-arrows": ["fan", [[0, 0], [0.5, 10, -1.8], [1, 23, -1.3]], "sweep"],
  snare: ["snare", [[0, 0], [0.28, 6, -1.6], [0.5, 11, 1.5], [1, 23]]],
  "arrow-rain": ["rain", [[0, 0], [0.5, 10, -1.8], [1, 23]], "gather"],
  cleave: ["cleave", [[0, 3], [0.32, 10, -1.6], [0.5, 15, 1.8], [0.66, 19], [1, 30, -1.3]], "swing"],
  stagger: ["stagger", [[0, 0], [0.15, 5, -1.6], [0.42, 16, -1.3], [0.78, 21], [1, 30]]],
  // The raised shield, and the arm that drives a blow back with it.
  "shield-up": ["bash", [[0, 0], [1, 25]]],
  "shield-drive": ["bash", [[0, 0], [0.5, 11], [1, 25, -1.4]], "charge"],
};

/**
 * How the whole body goes into a blow, on top of the clip and over planted feet, because seen from above it is the
 * body that shows, not the wrist. `coil` is held before the blow and `drive` peaks on it: [shift forwards, drop, turn
 * to the left, lean forwards], in metres and radians. A drive does not lean where the weapon has to meet the ground.
 */
export const BODY = {
  swing: { coil: [-0.1, 0.05, -0.16, -0.1], drive: [0.13, 0.07, 0.1, 0] },
  cast: { coil: [-0.08, 0.03, -0.12, -0.1], drive: [0.12, 0.05, 0.06, 0.1] },
  loose: { coil: [-0.05, 0.04, 0, -0.03], drive: [-0.11, 0.05, 0, -0.1] },
  charge: { coil: [-0.14, 0.1, 0.25, -0.05], drive: [0.2, 0.09, -0.16, 0.12] },
  fell: { coil: [-0.14, 0, 0, -0.2], drive: [0.12, 0.1, 0, 0.04] },
  hurl: { coil: [-0.17, 0.12, -0.5, -0.16], drive: [0.22, 0.12, 0.42, 0.24] },
  gather: { coil: [0, 0.14, 0, 0.12], drive: [0, -0.02, 0, -0.16] },
  kneel: { coil: [-0.04, 0.27, 0, 0.06], drive: [-0.16, 0.22, 0, -0.2] },
  sweep: { coil: [-0.06, 0.12, -0.4, 0], drive: [0.02, 0.12, 0.4, 0] },
};

export const FIGURES = {
  warden: { idle: "guard", ease: [0.8, 0.72, 0.2], upright: 0.16, gait: { bounce: 0.7, drop: 0.035, lean: 0.18 }, carry: [0.65, 0.8], reach: 0.99, attack: { body: "swing", clip: "slash", keys: [[0, 3], [0.33, 8, -1.6], [0.5, 10.5, 1.4], [0.6, 12], [0.75, 19, -1.4], [1.6, 33]], fade: [0.14, 1.05] } },
  ranger: { idle: "bow_idle", gait: { bounce: 0.5, drop: 0.07, lean: 0.2 }, carry: [0.85, 0.9], reach: 0.3, arrow: true, attack: { body: "loose", clip: "bow", keys: [[0, 3], [0.3, 11, -1.6], [0.5, 15], [0.68, 19, -1.5], [1.6, 30]], fade: [0.16, 0.8] } },
  arcanist: { idle: "staff_idle", gait: { bounce: 0.8, drop: 0.015, lean: 0.06 }, carry: [0.6, 0.85], reach: 0.85, glow: "#8d5bff", attack: { body: "cast", clip: "cast", keys: [[0, 1], [0.3, 6, -1.6], [0.5, 12, 1.8], [0.68, 16], [1.6, 29, -1.2]], fade: [0.16, 0.78] } },
  cultist: { idle: "lurk", carry: [0, 0.2], reach: 0.4 },
  husk: { idle: "lurk", walk: "shamble", walkOnly: true, cycle: 1.3, carry: [0, 0], reach: 0.2 },
  archer: { idle: "hunter", carry: [0.96, 0.96], reach: 0.3, arrow: true },
  acolyte: { idle: "prayer", walkOnly: true, carry: [0.78, 0.9], reach: 0.55, glow: "#de4b18" },
  bulwark: { idle: "advance", walkOnly: true, carry: [1, 0.9], reach: 0.59, flinch: 0.55 },
  stalker: { idle: "crouch", walk: "run", walkOnly: true, cycle: 3.2, carry: [0.82, 0.74], reach: 0.495 },
  bearer: { idle: "laden", walkOnly: true, cycle: 1.2, carry: [0.86, 0.8], reach: 0.2, glow: "#f83e0d", molten: true },
  elite: { idle: "guard", ease: [0.8, 0.6, 0.2], carry: [0, 0.4], reach: 0.8 },
  gatekeeper: { idle: "heavy_idle", walkOnly: true, carry: [0.7, 0.9], reach: 1.1, flinch: 0.4, glow: "#ff7a2c" },
  "hollow-king": { idle: "heavy_idle", walkOnly: true, carry: [0.7, 0.9], reach: 1.5, flinch: 0.4, glow: "#ff3f62" },
  "vault-heart": { idle: "hulk_idle", walkOnly: true, carry: [0.5, 0.5], reach: 0.2, flinch: 0.3, glow: "#ff6a1e", molten: true },
};

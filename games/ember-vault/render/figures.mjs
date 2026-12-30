/**
 * What makes each figure move the way it does. Clip positions are frames at 24 per second.
 * `attack.keys` pairs progress with a frame. For heroes progress runs 0 to 1 over the attack and damage lands at 0.5.
 * Enemy attacks name a swing instead (see attacks.mjs): 0 to 1 is the wind-up and 1 to 2 the attack, so the blow lands at 1.5.
 * `ease` mixes the relaxed idle into a guard stance per [legs, body, right arm]; `upright` straightens the back.
 * `carry` is how far the arms keep to the idle stance while moving, per [body, right arm].
 * `reach` is the distance from the grip to the weapon's far end, or to the crystal for a staff.
 */
export const SWINGS = {
  // Fold over the coals at 16. The basket erupts as the arms fly apart on 20.
  burst: { clip: "burst", keys: [[0, 0], [1, 16], [1.5, 20], [1.7, 23], [2, 34]], fade: [0.24, 1.77] },
  // Coil at 11, spring up at 15, close both hooks on the target at 19.
  leap: { clip: "leap", keys: [[0, 0], [1, 11], [1.24, 15], [1.5, 19], [1.7, 22], [2, 32]], fade: [0.26, 1.77] },
  // Brace at 13, drive the shield boss into the target at 17. The sword stays back.
  shove: { clip: "shove", keys: [[0, 0], [1, 13], [1.5, 17], [1.73, 20], [2, 30]], fade: [0.28, 1.77] },
  // Raise both hands at 15. The censer marks the ground at 20.
  ritual: { clip: "ritual", keys: [[0, 0], [1, 15], [1.5, 20], [1.72, 23], [2, 34]], fade: [0.26, 1.76] },
  // Hold a full draw from 12 to 17. Spawn the arrow at the bow on 17, the string snaps back on 18.
  shoot: { clip: "shoot", keys: [[0, 0], [1, 12], [1.5, 17], [1.58, 18], [1.8, 24], [2, 33]], fade: [0.26, 1.86] },
  rake: { clip: "rake", keys: [[0, 3], [1, 12], [1.5, 15], [1.7, 18], [2, 30]], fade: [0.3, 1.7] },
  cleave: { clip: "cleave", keys: [[0, 0], [1, 10], [1.5, 15], [1.7, 19], [2, 32]], fade: [0.3, 1.75] },
  slash: { clip: "slash", keys: [[0, 3], [1, 8], [1.5, 10.5], [1.7, 16], [2, 33]], fade: [0.3, 1.75] },
  smash: { clip: "smash", keys: [[0, 0], [1, 14], [1.5, 20], [1.75, 25], [2, 36]], fade: [0.3, 1.8] },
  pound: { clip: "pound", keys: [[0, 0], [1, 14], [1.5, 20], [1.75, 26], [2, 38]], fade: [0.3, 1.8] },
};
/** The dodge roll: 0 to 1 covers the ground, and the rest is getting back up while already free to act. */
export const ROLL = { clip: "roll", keys: [[0, 3], [0.55, 14], [1, 21], [1.5, 25]], fade: [0.12, 1, 1.5] };

// Start, release and recovery frames. Skill progress reaches 0.5 on the paid step.
export const SKILL_CLIPS = {
  "shield-bash": ["bash", 0, 11, 25],
  earthsplitter: ["earthsplitter", 0, 16, 30],
  "last-bastion": ["bastion", 0, 12, 40],
  "rift-step": ["blink", 0, 4, 15],
  "unstable-orb": ["cast", 1, 12, 29],
  "hollow-star": ["channel", 0, 12, 32],
  // The staff goes up to the sky and comes down with the first of them.
  starfall: ["earthsplitter", 0, 16, 30],
  "draw-shot": ["bow", 3, 15, 30],
  "pinning-shot": ["bow", 3, 15, 30],
  "fan-of-arrows": ["fan", 0, 10, 23],
  snare: ["snare", 0, 11, 23],
  "arrow-rain": ["rain", 0, 10, 23],
  cleave: ["cleave", 3, 15, 30],
  stagger: ["stagger", 0, 16, 30],
  // The raised shield, and the arm that drives a blow back with it.
  "shield-up": ["bash", 0, 11, 25],
  "shield-drive": ["bash", 0, 11, 25],
};

export const FIGURES = {
  warden: { idle: "guard", ease: [0.8, 0.72, 0.2], upright: 0.16, carry: [0, 0.6], reach: 0.99, attack: { clip: "slash", keys: [[0, 3], [0.33, 8], [0.5, 10.5], [0.6, 12], [0.75, 19], [1, 33]], fade: [0.14, 0.78] } },
  ranger: { idle: "bow_idle", carry: [0.85, 0.9], reach: 0.3, arrow: true, attack: { clip: "bow", keys: [[0, 3], [0.3, 11], [0.5, 15], [0.68, 19], [1, 30]], fade: [0.16, 0.8] } },
  arcanist: { idle: "staff_idle", carry: [0.25, 0.8], reach: 0.85, glow: "#8d5bff", attack: { clip: "cast", keys: [[0, 1], [0.3, 6], [0.5, 12], [0.68, 16], [1, 29]], fade: [0.16, 0.78] } },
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

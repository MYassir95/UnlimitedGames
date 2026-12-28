/**
 * What makes each figure move the way it does. Clip positions are frames at 24 per second.
 * `attack.keys` pairs progress with a frame. For heroes progress runs 0 to 1 over the attack and damage lands at 0.5.
 * Enemy attacks name a swing instead (see attacks.mjs): 0 to 1 is the wind-up and 1 to 2 the attack, so the blow lands at 1.5.
 * `ease` mixes the relaxed idle into a guard stance per [legs, body, right arm]; `upright` straightens the back.
 * `carry` is how far the arms keep to the idle stance while moving, per [body, right arm].
 * `reach` is the distance from the grip to the weapon's far end, or to the crystal for a staff.
 */
export const SWINGS = {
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
  "shield-bash": ["guard", 0, 6, 12],
  earthsplitter: ["smash", 0, 20, 32],
  "last-bastion": ["guard", 0, 12, 18],
  "rift-step": ["cast", 4, 12, 24],
  "hollow-star": ["cast", 1, 12, 29],
  starfall: ["cast", 0, 10, 25],
  "draw-shot": ["bow", 3, 15, 30],
  "fan-of-arrows": ["bow", 0, 15, 26],
  snare: ["cast", 4, 12, 21],
  "arrow-rain": ["bow", 1, 15, 30],
  cleave: ["cleave", 3, 15, 30],
  stagger: ["hit", 0, 4, 8],
};

export const FIGURES = {
  warden: { idle: "guard", ease: [0.8, 0.72, 0.2], upright: 0.16, carry: [0, 0.6], reach: 0.99, attack: { clip: "slash", keys: [[0, 3], [0.33, 8], [0.5, 10.5], [0.6, 12], [0.75, 19], [1, 33]], fade: [0.14, 0.78] } },
  ranger: { idle: "bow_idle", carry: [0.85, 0.9], reach: 0.3, arrow: true, attack: { clip: "bow", keys: [[0, 3], [0.3, 11], [0.5, 15], [0.68, 19], [1, 30]], fade: [0.16, 0.8] } },
  arcanist: { idle: "staff_idle", carry: [0.25, 0.8], reach: 0.85, glow: "#8d5bff", attack: { clip: "cast", keys: [[0, 1], [0.3, 6], [0.5, 12], [0.68, 16], [1, 29]], fade: [0.16, 0.78] } },
  cultist: { idle: "lurk", carry: [0, 0.2], reach: 0.4 },
  husk: { idle: "lurk", walk: "shamble", walkOnly: true, cycle: 1.3, carry: [0, 0], reach: 0.2 },
  elite: { idle: "guard", ease: [0.8, 0.6, 0.2], carry: [0, 0.4], reach: 0.8 },
  gatekeeper: { idle: "heavy_idle", walkOnly: true, carry: [0.7, 0.9], reach: 1.1, flinch: 0.4, glow: "#ff7a2c" },
  "hollow-king": { idle: "heavy_idle", walkOnly: true, carry: [0.7, 0.9], reach: 1.5, flinch: 0.4, glow: "#ff3f62" },
  "vault-heart": { idle: "hulk_idle", walkOnly: true, carry: [0.5, 0.5], reach: 0.2, flinch: 0.3, glow: "#ff6a1e", molten: true },
};

/** What the interface itself says about heroes and places. Items, passives, relics and skills bring their own words. */
export const modeName = (mode) => ({ campaign: "Campaign", expedition: "Expedition", legacy: "Legacy descent" })[mode] ?? "Campaign";

export const HEROES = {
  warden: {
    creed: "Hold your ground. Break theirs.",
    how: "Sword and shield, at arm's length. The hardest of the three to kill, and the only one who has to stand in reach to win.",
  },
  arcanist: {
    creed: "Choose where the fight ends.",
    how: "Bolts from a distance and the heaviest blows of the three. Two mistakes are enough, so shape the room before it closes in.",
  },
  ranger: {
    creed: "Never be where the blow lands.",
    how: "The longest reach and the quickest feet. Thin the pack on the way in, and keep moving once it arrives.",
  },
};

const PLACES = ["The Broken Gate", "The Hollow Court", "The Vault"];
export const placeName = (floor) => PLACES[floor - 1] ?? `Floor ${floor}`;

const RANKS = { health: ["Frail", "Sturdy", "Hardy"], speed: ["Steady", "Brisk", "Quick"], range: ["Arm's length", "Mid range", "Far"] };

/** One hero's measure against the others: how full the gauge is and a word for where it stands. */
export function measure(heroes, hero, key) {
  const values = [...new Set(heroes.map((entry) => entry[key]))].sort((a, b) => a - b);
  const rank = values.length > 1 ? values.indexOf(hero[key]) / (values.length - 1) : 0.5;
  return { value: hero[key], share: hero[key] / values.at(-1), word: RANKS[key][Math.round(rank * 2)] };
}

/** Keeps a number and its unit on one line. */
export const tidy = (text) => text.replace(/(\d) (?=(s|m|gold|Focus)\b)/g, "$1\u00a0");

/** The parts of a sentence, where every second one is a number with its unit. */
export const split = (text) => text.split(/([+\u2212-]?\d+(?:\.\d+)?(?:%|\u00a0(?:m|s|gold|Focus)\b)?)/);

export const STATUS_WORDS = { root: "Rooted", slow: "Slowed", burn: "Burning", mark: "Marked", stagger: "Staggered", guard: "Guarded", haste: "Hastened" };

/** What an elite's affix does, for whoever has to fight it. */
export const AFFIX_WORDS = {
  swift: "Breaks sideways before it strikes",
  warded: "Its ward stops the first blow of each attack",
  burning: "Sets fire to the ground where you stood",
  leeching: "Heals from the wounds it deals",
  gravebound: "Raises whoever falls near it, once",
};

export const KIND_WORDS = { notable: "Notable", keystone: "Keystone", hardship: "Hardship", skill: "Skill variant", passive: "Passive" };

export const RARITIES = { common: 1, uncommon: 2, rare: 3 };

/** 754 becomes "12 min 34 s". */
export function duration(seconds) {
  const whole = Math.round(seconds), minutes = Math.floor(whole / 60);
  return minutes ? `${minutes} min ${String(whole % 60).padStart(2, "0")} s` : `${whole} s`;
}

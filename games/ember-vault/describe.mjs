import { BOSSES, CLASSES, ITEMS, OATHS, RELICS, META_TREE, RUN_TREE, UNLOCK_RULES } from "./data.mjs";
import { STAGGER_TIME } from "./loot-data.mjs";
import { MAX_BONUS, SHAKEN } from "./sim/bonuses.mjs";
import { GUARD } from "./sim/shield.mjs";
import { LOW_HEALTH } from "./sim/triggers.mjs";
import { SKILLS } from "./sim/skills.mjs";
import { webEntry } from "./sim/web.mjs";

/**
 * The words for every item, passive, upgrade, relic and oath. No other file writes effect text, and every number below is read
 * from the entry it describes, so the text cannot drift from the rules.
 */
const number = (value) => String(Math.round(value * 100) / 100);
const percent = (share) => `${number(share * 100)}%`;
const signed = (value, text) => `${value < 0 ? "−" : "+"}${text(Math.abs(value))}`;
const change = (share) => `${percent(Math.abs(share))} ${share < 0 ? "less" : "more"}`;
const ordinal = (n) => `${n}${n % 100 > 10 && n % 100 < 14 ? "th" : { 1: "st", 2: "nd", 3: "rd" }[n % 10] ?? "th"}`;
const times = (n) => n === 1 ? "once" : `up to ${n} times`;
const list = (names) => names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
const sentence = (text) => `${text[0].toUpperCase()}${text.slice(1)}.`;
const ofDamage = (share) => `${percent(share)} of your damage`;

const STATE = { burn: "burning", held: "slowed or rooted", mark: "marked", stagger: "staggered" };

const skillName = (classId, slot) => SKILLS[classId][slot].name;
/** What an entry changes about a skill, by the number it sets. */
const VARIANT = {
  pull: (value) => `draws enemies in at ${number(value)} m/s while it floats`,
  pierce: (value) => `flies on through up to ${number(value)} enemies and drives each of them back`,
  drive: (value) => `drives enemies back up to ${number(value)} m`,
  length: (value) => `carries you up to ${number(value)} m`,
};
const variantLine = ({ skill, variant, classes: [classId] }) => sentence(`your ${skillName(classId, skill)} ${list(Object.entries(variant).map(([key, value]) => VARIANT[key](value)))}`);

const WHEN = {
  hit: ({ every, against }) => against === "fresh" ? "when you hit an enemy at full health" : every ? `on every ${ordinal(every)} hit` : "on every hit",
  kill: ({ against }) => against ? `when you kill a ${STATE[against]} enemy` : "when you kill an enemy",
  dodge: () => "when you dodge",
  evade: ({ every }) => every ? `on every ${ordinal(every)} dodge through an attack` : "when you dodge through an attack",
  answer: ({ within }) => `with your first hit within ${number(within)} s of dodging through an attack`,
  skill: () => "when you use a skill",
  stagger: () => "when you stagger an enemy",
  lit: () => `when you light your ${skillName("arcanist", "skill1")}`,
  pinned: () => "when you pin an enemy",
  charge: () => `when your ${skillName("warden", "skill1")} ends`,
  counter: () => "when you counter",
  lowHealth: () => `when a blow takes you below ${percent(LOW_HEALTH)} health`,
  enter: () => "when you enter a zone",
};

/** Metres to a cell of the map. */
const CELL = 2;

/** `s` is the ending of a verb after a single enemy. */
const STATUS = {
  burn: ({ share, duration }, s) => `burn${s} for ${ofDamage(share)} each second for ${number(duration)} s`,
  slow: ({ factor, duration }, s, is) => `${is} slowed by ${percent(1 - factor)} for ${number(duration)} s`,
  root: ({ duration }, s, is) => `${is} rooted for ${number(duration)} s`,
  mark: ({ factor, duration }, s, is) => `${is} marked for ${number(duration)} s, taking ${percent(factor - 1)} more damage`,
  stagger: ({ power }, s) => `take${s} ${number(power)} stagger`,
  haste: ({ factor, duration }) => `move ${percent(factor - 1)} faster for ${number(duration)} s`,
};
const many = (status) => STATUS[status.kind](status, "", "are");
const one = (status) => STATUS[status.kind](status, "s", "is");

const AREA = {
  "burning-ground": ({ on, radius, share, interval, duration }) =>
    `the ground ${on === "lit" ? "under it" : "where you stood"} burns for ${number(duration)} s, dealing ${ofDamage(share / interval)} each second within ${number(radius)} m`,
  "fire-burst": (entry) => `it bursts into flame${after(entry)}, dealing ${reach(entry)}`,
  shockwave: (entry) => `a shockwave${after(entry)} deals ${reach(entry)}`,
  shade: (entry) => `you leave a shade behind that bursts${after(entry)} for ${reach(entry)}`,
  "ash-burst": (entry) => `ash bursts around you${after(entry)}, dealing ${reach(entry)}`,
};
const after = ({ delay }) => delay ? ` after ${number(delay)} s` : "";
const reach = ({ share, radius }) => `${ofDamage(share)} within ${number(radius)} m`;

const DO = {
  status({ status, target, radius, nearest, on }) {
    if (target === "hero") return `you ${many(status)}`;
    const other = ["dodge", "lit", "charge", "skill"].includes(on) ? "" : "other ";
    if (nearest === 1) return `the nearest ${other}enemy within ${number(radius)} m ${one(status)}`;
    if (radius) return `${nearest ? `the nearest ${nearest} ` : ""}${other}enemies within ${number(radius)} m ${many(status)}`;
    return `${on === "evade" ? "the attacker" : "that enemy"} ${one(status)}`;
  },
  area(entry) {
    const { at, within, most, share, radius, kind, statuses = [] } = entry;
    const also = statuses.map((status) => `, and all it hits ${many(status)}`).join("");
    if (at === "burning") return `up to ${most} burning enemies within ${number(within)} m burst into flame, each dealing ${reach({ share, radius })}${also}`;
    return `${AREA[kind](entry)}${also}`;
  },
  shards({ on, count, share, range, around, like }) {
    const name = `${like === "shot" ? "more shot" : "shard"}${count === 1 ? "" : "s"}`;
    return around ? `${count} ${name} fly out ${number(range)} m all around, each dealing ${ofDamage(share)}`
      : `up to ${count} ${name} fly from ${on === "hit" ? "that enemy" : "it"} at the nearest enemies within ${number(range)} m, each dealing ${ofDamage(share)}`;
  },
  empower: ({ damage, duration }) => `your next hit within ${number(duration)} s deals ${change(damage)} damage`,
  ward: ({ share, duration }) => `you gain a ward that absorbs up to ${percent(share)} of your full health for ${number(duration)} s`,
  gold: ({ amount }) => `you gain ${number(amount)} extra gold`,
  heal: ({ amount, share }) => share ? `you recover ${percent(share)} of your full health` : `you recover ${number(amount)} health`,
  focus: ({ amount }) => `you gain ${number(amount)} Focus`,
  shell: ({ gold }) => `a shell closes around you. The next blow breaks it and costs ${gold} gold instead of health`,
  refresh: () => "your dodge is ready again at once",
  cooldowns: ({ seconds }) => `your skills are ready ${number(seconds)} s sooner`,
};

const BONUS = {
  burning: () => "to burning enemies",
  held: () => "to slowed or rooted enemies",
  staggered: () => "to staggered enemies",
  hunted: () => "to marked, slowed or rooted enemies",
  unhunted: () => "to enemies that are not marked, slowed or rooted",
  fresh: () => "to enemies at full health",
  wounded: ({ below }) => `to enemies below ${percent(below)} health`,
  far: ({ from }) => `to enemies ${number(from)} m away or further`,
  low: ({ below }) => `while you are below ${percent(below)} health`,
  unhurt: ({ seconds }) => `while no blow has struck you for ${number(seconds)} s`,
  unstruck: () => "in each zone until the first blow strikes you there",
  gold: ({ per, most }) => `for every ${per === 1 ? "" : `${number(per)} `}gold you carry, up to ${percent(most)}`,
  recovering: () => "to enemies that are spent",
  ready: () => "to enemies that are not spent",
  behind: () => "from behind an attacking enemy",
  facing: () => "from anywhere but behind an attacking enemy",
  moving: () => "while you are on the move",
  still: () => "while you stand still",
  great: () => "to elites, champions and guardians",
  lesser: () => "to ordinary enemies",
  row: ({ hits, seconds }) => `for each hit in a row, up to ${hits}, until a blow strikes you or ${number(seconds)} s pass without a hit`,
  crowd: ({ radius, most }) => `for each enemy beyond the first within ${number(radius)} m, up to ${percent(most)}`,
};

/** Bare stat changes share one line. The others are sentences of their own. */
const STAT = {
  health: (value) => `${signed(value, number)} health`,
  healthShare: (value) => `${signed(value, percent)} health`,
  damage: (value) => `${signed(value, number)} damage`,
  damageShare: (value) => `${signed(value, percent)} damage`,
  range: (value) => `${signed(value, number)} m reach`,
  speed: (value) => `${signed(value, number)} m/s speed`,
  prices: (value) => `${signed(value, percent)} shop prices`,
  xpGain: (value) => `${signed(value, percent)} experience`,
  rewardMultiplier: (value) => `${signed(value, percent)} embers`,
};
const RULE = {
  enemyMultiplier: (value) => `enemies have ${change(value)} health and damage, and traps hurt as much more`,
  enemyHealth: (value) => `enemies have ${change(value)} health`,
  enemyDamage: (value) => `enemies and traps deal ${change(value)} damage`,
  enemySpeed: (value) => `enemies move ${percent(value)} faster`,
  guardianPower: (value) => `guardians have ${change(value)} health and damage`,
  elites: (value) => `each zone holds ${value} more elite${value === 1 ? "" : "s"}, in place of ordinary enemies`,
  counterDamage: (value) => `your counter deals another ${percent(value)} of your damage`,
  counterArea: (value) => `your counter also strikes everyone within ${number(value)} m of its target`,
  openTime: (value) => `a timed block leaves the enemy open ${number(value)} s longer`,
  timedWindow: (value) => `you may raise the shield ${number(value)} s earlier for a timed block`,
  timedRefund: (value) => `a timed block gives back ${number(value)} more guard`,
  blockSpeed: (value) => `behind the shield you walk ${percent(value)} of your speed faster`,
  blockLeak: (value) => `${percent(value)} more of a blow gets through a block that is not timed${GUARD.blockLeak + value >= 1 ? ", so all of it does" : ""}`,
  guardianHeal: (value) => `a fallen guardian gives back ${percent(Math.abs(value))} ${value < 0 ? "less" : "more"} of your full health`,
  luck: (value) => `uncommon and rare items turn up ${percent(value)} more often`,
  sight: (value) => `your map uncovers ${number(value * CELL)} m more around you`,
  restock: (value) => `every shop holds ${number(value)} more item${value === 1 ? "" : "s"}`,
  choices: (value) => `every offer holds ${Math.abs(value)} item${Math.abs(value) === 1 ? "" : "s"} ${value < 0 ? "fewer" : "more"}`,
};

function limits({ cooldown, perZone, chance }) {
  return [chance !== undefined && ` This happens ${percent(chance)} of the time.`, cooldown && ` At most every ${cooldown === 1 ? "second" : `${number(cooldown)} s`}.`,
    perZone && ` ${sentence(`${times(perZone)} in each zone`)}`].filter(Boolean).join("");
}

/** A second status on the same enemies does not name them again. */
const sameEnemies = (entry, before) => entry.do === "status" && before?.do === "status" && Boolean(entry.radius)
  && entry.radius === before.radius && entry.nearest === before.nearest;
const moment = ({ on, every, against, cooldown, perZone, chance }) => JSON.stringify([on, every, against, cooldown, perZone, chance]);

/** Drawbacks come after what they pay for, however an entry is put together. */
function linesFor({ skill, variant, classes, triggers = [], bonuses = [], lastStand, taken, streak, goldLoss, start = {}, grant = {}, stash, scout, noShop, noHeal, healCap, effects = {}, unlocks = [] }) {
  const lines = variant ? [variantLine({ skill, variant, classes })] : [];
  for (let i = 0; i < triggers.length;) {
    // Effects of the same moment share one sentence.
    const [first] = triggers.slice(i), same = triggers.slice(i).findIndex((entry) => moment(entry) !== moment(first));
    const group = same < 0 ? triggers.slice(i) : triggers.slice(i, i + same);
    const parts = group.map((entry, n) => sameEnemies(entry, group[n - 1]) ? many(entry.status).replace(/^are /, "") : DO[entry.do](entry));
    lines.push(sentence(`${WHEN[first.on](first)}, ${list(parts)}`) + limits(first));
    i += group.length;
  }
  lines.push(...[...bonuses].sort((a, b) => (a.damage < 0) - (b.damage < 0)).map((entry) => sentence(`you deal ${change(entry.damage)} damage ${BONUS[entry.when](entry)}`)));
  if (lastStand) {
    const { gold, health, perZone, perRun, within } = lastStand;
    lines.push(sentence(`${times(perZone ?? perRun)} in each ${perRun ? "run" : "zone"}, a blow that would kill you leaves you with ${percent(health)} of your health${gold ? `, for ${gold} gold` : ""}`)
      + (within ? ` It must come within ${number(within)} s of dodging through an attack.` : ""));
  }
  if (start.gold) lines.push(sentence(`you start each run with ${start.gold} gold`));
  if (start.points) lines.push(sentence(`you start each run with ${start.points} passive point${start.points === 1 ? "" : "s"}`));
  if (start.item) lines.push(sentence(`you start each run with a random ${start.item === "any" ? "" : `${start.item} `}item`));
  if (streak) lines.push(sentence(`a row of hits counts up to ${streak} further`));
  if (grant.points) lines.push(sentence(`you gain ${grant.points} passive point${grant.points === 1 ? "" : "s"} now`));
  if (stash) lines.push(sentence(`${percent(stash.share)} of the gold you hold when you fall or win, up to ${stash.limit}, waits for the next run`));
  if (scout) lines.push("The treasure, the shop and the guardian are on your map as soon as you enter a zone.");
  if (unlocks.length) lines.push(sentence(`adds ${list(unlocks)} to the items you can find`));
  if (taken) lines.push(sentence(`every blow you take hurts ${change(taken)}`));
  if (goldLoss) lines.push(sentence(`a blow that strikes you costs ${percent(goldLoss)} of your gold`));
  if (noHeal) lines.push("Nothing can heal you.");
  if (healCap) lines.push(sentence(`nothing can heal you above ${percent(healCap)} of your health`));
  if (noShop) lines.push("There is no merchant for you.");
  for (const [key, text] of Object.entries(RULE)) if (effects[key]) lines.push(sentence(text(effects[key])));
  const stats = Object.entries(STAT).filter(([key]) => effects[key]).map(([key, text]) => text(effects[key]));
  if (stats.length) lines.push(`${stats.join(", ")}.`);
  return lines;
}

const partnerName = (id) => CLASSES.some((hero) => hero.id === id) ? `As the ${CLASSES.find((hero) => hero.id === id).name}`
  : `With ${[...ITEMS, ...RUN_TREE, ...RELICS].find((entry) => entry.id === id)?.name ?? id}`;

function synergiesFor(entry, build) {
  const joined = [...ITEMS, ...RUN_TREE, ...RELICS].flatMap((other) => (other.synergies ?? []).map((synergy) => ({ other, synergy })));
  const own = joined.filter(({ other }) => other.id === entry.id).map(({ other, synergy }) => ({ other, synergy, partner: synergy.with }));
  // The partner tells the same story, so the pair can be found from either side.
  const shared = joined.filter(({ synergy }) => synergy.with === entry.id).map(({ other, synergy }) => ({ other, synergy, partner: other.id }));
  return [...own, ...shared].map(({ other, synergy, partner }) => ({
    text: `${partnerName(partner)}: ${linesFor({ classes: other.classes, ...synergy }).map((line) => line[0].toLowerCase() + line.slice(1)).join(" ")}`,
    active: Boolean(build?.entries.includes(synergy)),
  }));
}

/** `lines[0]` says what changes in play. `icon` is the entry's family. An oath also has `price`, the lines of what it costs. */
export function describe(entry, { build } = {}) {
  const unlocks = ITEMS.filter((item) => item.unlock === `meta:${entry.id}`).map((item) => item.name);
  if (entry.region) return { name: entry.name, kind: entry.kind ?? "passive", lines: linesFor({ ...webEntry([entry]), unlocks }), synergies: [],
    ...(Object.keys(entry.effects).some((key) => Object.hasOwn(GUARD, key)) && { classId: "warden" }) };
  if (OATHS.includes(entry)) {
    const lines = entry.id === "oath:ember"
      ? [`${signed(entry.boon.effects.rewardMultiplier, percent)} embers from this floor onward. Swear before the guardian falls.`]
      : linesFor(entry.boon);
    return { name: entry.name, kind: "oath", icon: entry.family, lines, price: linesFor(entry.price), synergies: [] };
  }
  const kind = entry.rarity ? "item" : RELICS.includes(entry) ? "relic" : entry.kind ?? "passive";
  return { name: entry.name, kind, ...(entry.rarity && { rarity: entry.rarity }), ...(entry.family && { icon: entry.family }),
    lines: linesFor({ ...entry, unlocks }), synergies: synergiesFor(entry, build) };
}

/** The lines of a whole build of the web, as one. */
export const describeWhole = (entry) => linesFor(entry);

/** Words that item and passive text uses without explaining them. */
export const TERMS = {
  stagger: `Fills an enemy's stagger meter. When it is full the enemy is interrupted and helpless for ${number(STAGGER_TIME)} s.`,
  ward: "Takes damage in place of your health. Two wards do not add up: the stronger one stays.",
  marked: "Takes more damage from everything you do.",
  rooted: "Cannot move, but can still attack.",
  slowed: "Moves more slowly. Its attacks keep their speed.",
  struck: `A blow that costs you health also silences all your extra damage for ${number(SHAKEN)} s. One stopped by a ward or a shell does not. All of it together adds ${percent(MAX_BONUS)} at most.`,
  spent: "Has just struck, or was knocked open by a timed block, and cannot strike back for a moment.",
  row: "One swing counts once, however many it hits. Fire and other effects over time do not count.",
  burning: "Loses health each second. A new burn replaces the old one.",
};

const DEED = {
  evades: ({ count }) => `Avoid ${count} attacks with dodges or timed blocks in one run.`,
  purse: ({ count }) => `Carry ${count} gold at once.`,
  untouched: () => "Defeat a guardian without being struck in its arena.",
  falls: ({ count }) => `Fall ${count} times.`,
  ordeals: () => "Win at expedition depth 2 or higher, or with a hardship that strengthens enemies.",
  level: ({ count }) => `Reach level ${count} in one run.`,
  flurry: ({ count, seconds }) => `Kill ${count} enemies within ${number(seconds)} s.`,
};

/** How something locked is earned, in one sentence. */
export function unlockHint(id) {
  const node = META_TREE.find((entry) => `meta:${entry.id}` === id);
  if (node) return `Buy ${node.name} between runs.`;
  const rule = UNLOCK_RULES.find(({ unlock }) => unlock === id);
  if (!rule) return "";
  if (rule.event === "deed") return DEED[rule.deed](rule);
  if (rule.event === "completion") return `Finish a run, won or lost: ${percent(rule.chance)} chance.`;
  if (rule.event === "boss") return `Defeat the ${BOSSES.find((boss) => boss.id === rule.boss).name.replace(/^The /, "")} once.`;
  return rule.event === "victory" ? "Win a run." : "Clear the first floor once.";
}

import { describe, describeWhole } from "../describe.mjs";
import { skillsOf } from "./contracts.mjs";
import { oathsOf } from "./entries.mjs";
import { tidy } from "./words.mjs";

const number = (value) => String(Number(value.toFixed(1)));

/**
 * What a player does in a fight, and how a line of `describe.mjs` begins when it hangs on that. The heading says the
 * beginning once, so the lines under it can leave it out.
 */
const MOMENTS = [
  { id: "hit", name: "Each time you hit", icon: "force", sign: /^(On every (\w+ )?hit|When you hit )/, keeps: true },
  { id: "kill", name: "When you kill", icon: "skull", sign: /^When you kill an enemy, /, also: /^When you kill / },
  { id: "dodge", name: "When you dodge", icon: "haste", action: "dodge", sign: /^When you dodge, / },
  { id: "evade", name: "When you dodge through an attack", icon: "star", action: "dodge", sign: /^When you dodge through an attack, /, also: /^On every \w+ dodge through an attack, / },
  { id: "skill", name: "When you use a skill", icon: "focus", sign: /^When you use a skill, / },
  { id: "lit", name: "When you light your Unstable Orb", icon: "unstable-orb", sign: /^When you light your Unstable Orb, / },
  { id: "pinned", name: "When you pin an enemy", icon: "pinning-shot", sign: /^When you pin an enemy, / },
  { id: "charge", name: "When your Shield Bash ends", icon: "shield-bash", sign: /^When your Shield Bash ends, / },
  { id: "counter", name: "When you counter", icon: "shield", sign: /^When you counter, / },
  { id: "stagger", name: "When you stagger an enemy", icon: "stagger", sign: /^When you stagger an enemy, / },
  { id: "danger", name: "When you are close to death", icon: "heart", sign: /^(When a blow takes you |Once in each zone, a blow that would kill )/, keeps: true },
  { id: "damage", name: "Your damage", icon: "mark", sign: /^You deal /, keeps: true },
];
const LATER = { id: "always", name: "Always", icon: "check" };
const momentOf = (line) => MOMENTS.find(({ sign, also }) => sign.test(line) || also?.test(line)) ?? LATER;
const upper = (text) => text[0].toUpperCase() + text.slice(1);

/** Everything a run is made of, each with its own words. What was bought between runs speaks as one. */
function voices(build, data) {
  const { items, sources } = build;
  return [...(sources.relic ?? []), ...items, ...sources.passives, ...oathsOf(data.player)].map((entry) => ({ entry, name: entry.name, lines: describe(entry, { build }).lines }))
    .concat(sources.meta.map((entry) => ({ entry: { id: "permanent", icon: "tree" }, name: "Permanent tree", lines: describeWhole(entry) })));
}

/** The build by what sets it off, in the order of a fight: `[{ id, name, icon, action, parts: [{ entry, name, text }] }]`. */
export function momentsOf(build, data) {
  const found = new Map();
  for (const { entry, name, lines } of voices(build, data)) for (const line of lines) {
    const moment = momentOf(line), text = moment.keeps || !moment.sign ? line : upper(line.replace(moment.sign, ""));
    if (!found.has(moment.id)) found.set(moment.id, { ...moment, parts: [] });
    found.get(moment.id).parts.push({ entry, name, text: tidy(text) });
  }
  return [...MOMENTS, LATER].filter(({ id }) => found.has(id)).map(({ id }) => found.get(id));
}

/** States that one thing brings about and another lives off, told apart by the words that every description shares. */
const BONDS = [
  { word: "burning", gives: /\bburns? for\b/, needs: /burning enem/ },
  { word: "slowed or rooted", gives: /\b(slowed by|rooted for)\b|\bRoot enemies\b/, needs: /slowed or rooted/ },
  { word: "marked", gives: /\bmarked for\b|\bmark them\b/, needs: /\bto marked\b/ },
  { word: "staggered", gives: /\btakes? \d+ stagger\b|\bbuilding stagger\b/, needs: /staggered enem|stagger an enemy/ },
];
const FEW = 2;
const listed = (names) => names.length > FEW ? `${names.slice(0, FEW).join(", ")} and ${names.length - FEW} more` : names.join(" and ");

/**
 * How a new thing would fit this build beyond its named pairings: what it feeds, what feeds it, and what it still
 * lacks. `[{ text, active }]`, the working ones first. `paired` holds names already said by a pairing.
 */
export function bondsOf(entry, build, data, paired = "") {
  const own = describe(entry).lines.join(" "), others = voices(build, data).filter((voice) => voice.entry.id !== entry.id && !paired.includes(voice.name));
  const skills = skillsOf(data.classId).map(({ name, description = "" }) => ({ name, lines: [description] }));
  const having = (voices, sign) => [...new Set(voices.filter(({ lines }) => sign.test(lines.join(" "))).map(({ name }) => name))];
  const bonds = [];
  for (const { word, gives, needs } of BONDS) {
    if (needs.test(own)) {
      const sources = having([...others, ...skills], gives);
      if (sources.length) bonds.push({ active: true, text: `Fed by ${listed(sources)}` });
      // Every blow staggers a little, so that one is never missing.
      else if (word !== "staggered" && !paired && !(word === "slowed or rooted" && gives.test(own))) bonds.push({ active: false, text: `Nothing you have leaves enemies ${word} yet` });
    }
    if (gives.test(own)) {
      const users = having(others, needs);
      if (users.length) bonds.push({ active: true, text: `Feeds ${listed(users)}` });
    }
  }
  return bonds.filter(({ text }, index) => bonds.findIndex((other) => other.text === text) === index).sort((a, b) => b.active - a.active);
}

const STATS = [["Health", "health", ""], ["Damage", "damage", ""], ["Reach", "range", " m"], ["Speed", "speed", " m/s"]];
/** The measures a choice would move, before and after. */
export const statChanges = ({ stats: before }, { stats: after }) => STATS.filter(([, key]) => number(before[key]) !== number(after[key]))
  .map(([label, key, unit]) => ({ label, key, from: number(before[key]), to: tidy(number(after[key]) + unit), better: after[key] > before[key] }));

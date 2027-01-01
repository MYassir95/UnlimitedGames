import { slotOf } from "../equipment.mjs";
import { CLASSES, ITEMS, OATHS, RELICS } from "../data.mjs";
import { describe, TERMS } from "../describe.mjs";
import { buildFor } from "../sim/build.mjs";
import { tidy } from "./words.mjs";

const heroOf = (classId) => CLASSES.find((entry) => entry.id === classId);

/** An entry in the words of `describe.mjs`, ready to be set: `lines[0]` says what changes in play. */
export function wordsFor(entry, build) {
  const { lines, synergies, price = [], ...words } = describe(entry, { build });
  // Pairings at work first: they are the ones that decide a choice.
  return { ...words, lines: lines.map(tidy), price: price.map(tidy), synergies: synergies.map(({ text, active }) => ({ text: tidy(text), active })).sort((a, b) => b.active - a.active) };
}

/** What the hero has sworn in this run, in the order it was sworn. */
export const oathsOf = ({ oaths = [] }) => oaths.map((id) => OATHS.find((oath) => oath.id === id)).filter(Boolean);

/** The build as it would be with one more item or passive, so that a choice can show the pairings it would bring to life. */
export function buildWith({ world, meta }, { item, node }) {
  const { data } = world, { player } = data, add = (list, id) => (id && !list.includes(id) ? [...list, id] : list);
  const slot = slotOf(item);
  const equipment = slot && player.equipment ? { ...player.equipment, [slot]: item } : player.equipment;
  return buildFor({ ...data, player: { ...player, equipment, items: add(player.items, item), nodes: add(player.nodes, node) } }, meta);
}

/** Where each explained word shows up. "Struck" is the rule behind every damage bonus, so those call for it too. */
const TERM_SIGNS = { struck: /\bstruck\b|you deal [^.]*more damage/i, ward: /\bward\b/i, stagger: /\bstagger/i, marked: /\bmarked\b/i, rooted: /\brooted\b/i, slowed: /\bslowed\b/i, burning: /\bburn(s|ing)?\b/i, spent: /\bspent\b/i, row: /\brow\b/i };

/** The words in these lines that need explaining, the most telling first. */
export function termsIn(lines, most = 2) {
  const text = lines.join(" ");
  return Object.entries(TERM_SIGNS).filter(([, sign]) => sign.test(text)).slice(0, most).map(([word]) => ({ word: word[0].toUpperCase() + word.slice(1), text: tidy(TERMS[word]) }));
}

/** The class's second calling, as an entry that can be put into words. */
export function subclassOf(classId, selection = true) {
  const hero = heroOf(classId);
  if (!selection || !hero) return null;
  if (selection === "alternate") return hero.alternate ? { id: `subclass:${classId}`, ...hero.alternate } : null;
  return { id: `subclass:${classId}`, name: hero.subclass, effects: hero.subclassBonus };
}

/** What an unlock id stands for, or null when it is not a thing to show. */
export function unlocked(id) {
  const [kind, name] = id.split(":");
  if (id === "floor:3") return { entry: { id, name: "Expeditions", icon: "portal" }, line: "Choose Expedition when preparing your next descent." };
  if (kind === "floor") return { entry: { id, name: `Floor ${name}`, icon: "portal" }, line: "Later runs go one floor deeper." };
  if (kind === "subclass") return { entry: { ...subclassOf(name), name: [subclassOf(name).name, subclassOf(name, "alternate")?.name].filter(Boolean).join(" & ") }, line: `Choose a subclass for the ${heroOf(name).name} on your next descent.` };
  const relic = RELICS.find((entry) => entry.id === id), item = ITEMS.find((entry) => entry.unlock === id);
  if (relic) return { entry: relic, line: "A relic to carry into later runs." };
  if (item) return { entry: item, line: "It can now be found in the vault." };
  return null;
}

import { CLASSES, ITEMS, RELICS } from "../data.mjs";
import { SKILLS } from "../sim/skills.mjs";
import { tidy } from "./words.mjs";

/**
 * The only file that knows which parts of the overhaul are in. Each function returns the shape agreed in
 * OVERHAUL.md: from the game when it provides it, and otherwise from what the game has today (marked "today").
 * When skills, offers, descriptions and relics are all in, drop the "today" halves and call the game directly.
 */
export const SLOTS = ["skill1", "skill2", "ultimate"];

const heroOf = (classId) => CLASSES.find((entry) => entry.id === classId);
const sentence = (text) => text.trim().replace(/^./, (letter) => letter.toUpperCase());

/** Today: stat bonuses, for the entries that carry no text of their own. */
const STATS = { damage: "damage", health: "health", range: "range", speed: "speed" };
const bonuses = (effects = {}) => Object.entries(effects).filter(([key]) => STATS[key])
  .map(([key, value]) => `${value > 0 ? "+" : "−"}${Math.abs(value)} ${STATS[key]}`).join(", ");

function describeToday(entry, { build } = {}) {
  const [first, ...rest] = (entry.description || bonuses(entry.effects)).split(";").map(sentence);
  const carried = build?.items ?? [];
  const partner = entry.synergy && ITEMS.find((item) => item.id === entry.synergy.with);
  return { name: entry.name, kind: entry.kind ?? "", rarity: entry.rarity, icon: entry.icon, lines: [first],
    synergies: partner ? [{ text: rest.join(". "), active: carried.some((item) => item.id === partner.id) }] : [] };
}

function offersToday(session) {
  return [["treasure", "Treasure", "pick"], ["shop", "Trader", "buy"]].flatMap(([kind, title, mode]) => {
    const offer = session.offer(kind);
    return offer ? [{ id: kind, kind, title, mode, choices: [{ id: offer.item.id, entry: offer.item, price: offer.price, affordable: offer.affordable, taken: false }] }] : [];
  });
}

function relicsToday({ meta, preferences }) {
  return RELICS.map((entry) => ({ id: entry.id, entry, unlocked: meta.isUnlocked(entry.id), equipped: preferences.relic === entry.id && meta.isUnlocked(entry.id),
    hint: "Finishing a run may reveal it." }));
}

export const contracts = {
  /** Words for an item, passive or relic. `lines[0]` says what changes in play. */
  describe(entry, options) {
    const { lines, synergies, ...words } = describeToday(entry, options);
    return { ...words, lines: lines.map(tidy), synergies: synergies.map(({ text, active }) => ({ text: tidy(text), active })) };
  },
  /** A class's skills in slot order, before a run and without a world. Empty until the class has any. */
  skills(classId) { return SLOTS.flatMap((slot) => SKILLS[classId]?.[slot]?.land ? [{ slot, ...SKILLS[classId][slot] }] : []); },
  /** Everything in reach, nearest first. */
  offers(session) { return session.offers ? session.offers() : offersToday(session); },
  takeOffer(session, offerId, choiceId) {
    if (session.takeOffer) return session.takeOffer(offerId, choiceId);
    const before = session.world.hero.items.length;
    session.takeItem(offerId);
    return session.world.hero.items.length > before;
  },
  relics(session) { return session.relics ? session.relics() : relicsToday(session); },
  equipRelic(session, id) {
    if (session.equipRelic) session.equipRelic(id);
    else { session.preferences.relic = id; session.saveMeta(); }
  },
  /** The class's second calling, as an entry `describe` can put into words. */
  subclass(classId) {
    const hero = heroOf(classId);
    return { id: `subclass:${classId}`, name: hero.subclass, description: bonuses(hero.subclassBonus), effects: hero.subclassBonus, ...hero.subclassEntry };
  },
  /** What an unlock id stands for, or null when it is not a thing to show. */
  unlocked(id) {
    const [kind, name] = id.split(":");
    if (kind === "floor") return { id, kind: "floor", entry: { id, name: `Floor ${name}`, icon: "portal" }, line: "Later runs go one floor deeper." };
    if (kind === "subclass") return { id, kind, entry: this.subclass(name), line: `A second calling for the ${heroOf(name).name}.` };
    const relic = RELICS.find((entry) => entry.id === id), item = ITEMS.find((entry) => entry.unlock === id);
    if (relic) return { id, kind: "relic", entry: relic, line: "A relic to carry into later runs." };
    if (item) return { id, kind: "item", entry: item, line: "It can now be found in the vault." };
    return null;
  },
  /** Seconds played in this run, or null while the session does not keep them. */
  elapsed(session) { return session.state?.data?.elapsed ?? null; },
};

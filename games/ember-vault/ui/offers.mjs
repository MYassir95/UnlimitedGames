import { synergyChanges } from "./comparison.mjs";
import { SLOTS, slotOf } from "../equipment.mjs";
import { button, el, openScreen, resume, worded } from "./elements.mjs";
import { buildWith, termsIn, wordsFor } from "./entries.mjs";
import { icon } from "./icons.mjs";
import { bondsOf, statChanges } from "./moments.mjs";
import { prompt } from "./prompts.mjs";
import { RARITIES } from "./words.mjs";

/** Presses this soon after the cards appear were meant for the fight. */
const ARMED_AFTER = 350;

/** What the prompt says at a chest that nobody has opened. It warns, because opening it cannot be undone. */
export const SEALED = { title: "Break the seal", note: "Something guards what is inside" };

export const offerPrompt = ({ mode, title, choices }) => {
  if (mode === "swear") return { title, note: "Power, for a price" };
  const left = choices.filter(({ taken }) => !taken).length;
  const note = mode === "buy" ? `${left} for sale` : left > 1 ? `Choose one of ${left}` : "Take what is inside";
  return { title, note };
};

/** Bonds shown on one card, so that the longest card still fits a small window. */
const MOST_BONDS = 2;

/** One measure before and after a choice, with an arrow for its direction. */
export const statChange = ({ label, from, to, better }) => el("li", { class: better ? "better" : "worse" }, el("span", {}, label), " ", el("b", {}, from), el("i", { "aria-hidden": "true" }, better ? "▲" : "▼"), el("span", { class: "visually-hidden" }, " to "), el("b", { class: "to" }, to));

/** What a card's foot says and whether it can be taken. */
export function choiceState({ price, affordable, taken }, gold, selected, swear = false) {
  if (taken) return { state: "taken", text: "Bought" };
  if (!affordable) return { state: "short", text: price > gold ? `${price - gold} more gold needed` : "Out of reach" };
  if (selected) return { state: "selected", text: price ? `Buy for ${price} gold` : swear ? "Swear it" : "Take it" };
  return { state: "open", text: price ? `${price} gold` : "Choose" };
}

/**
 * The first press lifts a card. The next press confirms it or selects a destination for gear in an occupied slot.
 */
export function createOffers({ session, taken, play = () => {}, now = () => performance.now() }) {
  let selected = null, armed = 0, lifted = 0;

  const occupied = (id) => Boolean(session.world.hero.equipment?.[slotOf(id)]);

  function press(offerId, choice, equipNow) {
    if (now() < armed) return;
    if (choice.taken || !choice.affordable) { play("refuse"); return; }
    if (selected !== choice.id) { selected = choice.id; lifted = now(); play("lift"); draw(offerId); return; }
    // The second half of a double click counts, but not a press that bounced.
    if (now() - lifted < 90 || (occupied(choice.id) && equipNow === undefined)) return;
    selected = null;
    if (!session.takeOffer(offerId, choice.id, { equipNow })) { draw(offerId); return; }
    if (choice.price) play("buy");
    taken?.(choice);
    const offer = session.offers().find(({ id }) => id === offerId);
    if (!offer || offer.mode !== "buy" || offer.choices.every((entry) => entry.taken)) resume();
    else draw(offerId);
  }

  // One place for the words the card in question leaves unexplained, so no card has to be read twice.
  const terms = el("dl", { class: "terms", id: "terms" });
  const explain = (lines) => terms.replaceChildren(...termsIn(lines).map(({ word, text }) => el("div", {}, el("dt", {}, word), el("dd", {}, text))));

  function card(offerId, choice, index, gold, swear) {
    const { world } = session, after = buildWith(session, { item: choice.id });
    const { name, kind, rarity = swear ? "oath" : "common", lines, price, synergies: named } = wordsFor(choice.entry, after);
    const slot = world.hero.equipment && slotOf(choice.id);
    const swap = occupied(choice.id);
    if (slot && !choice.taken) {
      const current = world.build.items.find(({ id }) => id === world.hero.equipment[slot]);
      lines.unshift(current ? `${SLOTS[slot]} · Equip to replace ${current.name}, or keep in backpack.` : `${SLOTS[slot]} · Equips automatically.`);
    }
    const changes = swear || choice.taken ? [] : statChanges(world.build, after), pairs = named.filter(({ active }) => active).map(({ text }) => text).join(" ");
    const bonds = swear || choice.taken ? [] : bondsOf(choice.entry, after, world.data, pairs).slice(0, MOST_BONDS), works = [...named, ...bonds].some(({ active }) => active);
    // What works now is said first, and a pairing for later only where there is room for it.
    const working = [...named.filter(({ active }) => active), ...bonds.filter(({ active }) => active)], later = [...named, ...bonds].filter(({ active }) => !active);
    const synergies = [...(swap ? working.filter((entry) => !named.includes(entry)) : working), ...later.slice(0, Math.max(named.length - working.length, working.length ? 0 : 1))];
    const { state, text } = choiceState(choice, gold, selected === choice.id, swear), steps = RARITIES[rarity] ?? 1;
    const comparing = swap && !choice.taken;
    const { gained, lost } = comparing ? synergyChanges(world.build, after) : { gained: [], lost: [] };
    const differences = [...gained.map((line) => `Gain: ${line}`), ...lost.map((line) => `Lose: ${line}`)];
    const chooseGear = comparing && state === "selected";
    const foot = chooseGear ? (choice.price ? `Either choice costs ${choice.price} gold` : "Choose where it goes") : text;
    const label = [`${name}, ${rarity}`, ...lines, ...price.map((line) => `Its price: ${line}`), ...changes.map(({ label: measure, from, to }) => `${measure} from ${from} to ${to}`), ...differences, ...synergies.map((synergy) => `${synergy.active ? (swap ? "Works when equipped" : "Works with what you have") : "Would work later"}: ${synergy.text}`), foot].map((part) => part.replace(/\.$/, "")).join(". ");
    return el("li", { style: { "--index": index } }, button(name, () => press(offerId, choice),
      { "aria-label": label, "aria-describedby": "terms", class: `card slab ${state} ${rarity} ${works && state !== "taken" ? "works" : ""}`, on: { focus: () => explain(lines), pointerenter: () => explain(lines) }, key: choice.id, "aria-pressed": state === "selected" ? "true" : "false", "aria-disabled": ["taken", "short"].includes(state) ? "true" : null,
        data: { index: index + 1, ...(index === 0 && { start: "" }) } },
      el("span", { class: "halo" }), el("span", { class: "medal", "aria-hidden": "true" }, icon(choice.entry)),
      works && state !== "taken" ? el("span", { class: "fits", "aria-hidden": "true" }, icon("chain"), "Fits your build") : null,
      el("strong", { class: "card-name" }, name),
      el("span", { class: "rarity" }, swear ? null : el("span", { class: "notches", "aria-hidden": "true" }, Array.from({ length: 3 }, (_, step) => el("i", { class: step < steps ? "on" : "" }))), [rarity, kind && !["item", rarity].includes(kind) ? kind : ""].filter(Boolean).join(" · ")),
      el("span", { class: "rule" }),
      el("span", { class: "card-change" }, worded(lines[0])),
      lines.slice(1).map((line) => el("span", { class: "card-more" }, worded(line))),
      comparing && (changes.length || differences.length) ? el("span", { class: "card-more" }, "On equip") : null,
      changes.length ? el("ul", { class: "changes" }, changes.map(statChange)) : null,
      differences.map((line) => el("span", { class: "card-more" }, worded(line))),
      price.length ? el("span", { class: "card-price" }, el("b", {}, "Its price"), price.map((line) => el("span", {}, worded(line)))) : null,
      el("span", { class: "synergies" }, synergies.map(({ text: words, active }) => el("span", { class: `synergy ${active ? "active" : ""}` }, icon(active ? "check" : "chain"), el("span", {}, worded(words))))),
      el("span", { class: "card-foot" }, state === "selected" && !chooseGear ? prompt("confirm") : choice.price && state !== "taken" ? icon("coin") : null, foot), el("kbd", { class: "prompt number", "aria-hidden": "true" }, String(index + 1))),
      chooseGear ? el("div", { class: "gear-choice" },
        button("Equip", () => press(offerId, choice, true), { class: "option", disabled: !session.canEquip }),
        button("Keep in backpack", () => press(offerId, choice, false), { class: "option" }),
        session.canEquip ? null : el("small", {}, "Equipment can be changed outside combat.")) : null);
  }

  function draw(offerId) {
    const offer = session.offers().find(({ id }) => id === offerId);
    if (!offer) { resume(); return; }
    const { hero } = session.world, swear = offer.mode === "swear", pick = offer.mode === "pick" && offer.choices.length > 1;
    const lead = swear ? "Swear one, and it binds you until this descent ends." : offer.mode === "buy" ? (offer.choices.length > 1 ? "Each is bought on its own." : "For sale.") : pick ? "Take one. The others are lost." : "Yours, if you want it.";
    const root = openScreen("offer", { label: offer.title, back: resume, class: "offer-screen" },
      el("header", { class: "offer-head" }, el("h2", { class: "metal" }, offer.title), el("span", { class: "rule" }), el("p", {}, lead),
        offer.mode === "buy" ? el("p", { class: "purse" }, icon("coin"), el("b", {}, hero.gold), " gold") : null),
      el("ul", { class: "cards", "aria-label": "What is on offer", style: { "--count": offer.choices.length } }, offer.choices.map((choice, index) => card(offerId, choice, index, hero.gold, swear))),
      terms,
      el("p", { class: "visually-hidden", "aria-live": "polite" }, selected && occupied(selected) ? "Choose Equip or Keep in backpack." : selected ? `${offer.choices.find(({ id }) => id === selected)?.entry.name} lifted. Press again to ${swear ? "swear" : "take"} it.` : ""),
      el("footer", { class: "actions" }, button(swear ? "Swear nothing" : "Leave it here", resume, { class: "option" }, prompt("back"), swear ? "Swear nothing" : "Leave it here")));
    // The number row picks a card, as the skills it sits above would.
    root.addEventListener("keydown", ({ key, repeat }) => {
      const wanted = !repeat && root.querySelector(`[data-index="${key}"]`);
      if (!wanted) return;
      wanted.focus();
      wanted.click();
    });
  }

  return {
    open(offer) {
      selected = null;
      armed = now() + ARMED_AFTER;
      play(offer.mode === "swear" ? "shrine" : { treasure: "chest", shop: "trade", event: "chest" }[offer.kind] ?? "lift");
      draw(offer.id);
    },
  };
}

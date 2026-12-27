import { contracts } from "./contracts.mjs";
import { button, el, openScreen, resume } from "./elements.mjs";
import { icon } from "./icons.mjs";
import { prompt } from "./prompts.mjs";
import { RARITIES } from "./words.mjs";

/** Presses this soon after the cards appear were meant for the fight. */
const ARMED_AFTER = 350;

export const offerPrompt = ({ mode, title, choices }) => {
  const left = choices.filter(({ taken }) => !taken).length;
  const note = mode === "buy" ? `${left} for sale` : left > 1 ? `Choose one of ${left}` : "Take what is inside";
  return { title, note };
};

/** What a card's foot says and whether it can be taken. */
export function choiceState({ price, affordable, taken }, gold, selected) {
  if (taken) return { state: "taken", text: "Bought" };
  if (!affordable) return { state: "short", text: price > gold ? `${price - gold} more gold needed` : "Out of reach" };
  if (selected) return { state: "selected", text: price ? `Buy for ${price} gold` : "Take it" };
  return { state: "open", text: price ? `${price} gold` : "Free" };
}

/**
 * The cards of one offer. The first press lifts a card and the second takes it, the same for mouse, keyboard and
 * controller, so choosing is two quick presses and one stray press costs nothing.
 */
export function createOffers({ session, taken, now = () => performance.now() }) {
  let selected = null, armed = 0, lifted = 0;

  function press(offerId, choice) {
    if (now() < armed) return;
    if (choice.taken || !choice.affordable) return;
    if (selected !== choice.id) { selected = choice.id; lifted = now(); draw(offerId); return; }
    // The second half of a double click counts, but not a press that bounced.
    if (now() - lifted < 90) return;
    selected = null;
    if (!contracts.takeOffer(session, offerId, choice.id)) { draw(offerId); return; }
    taken?.(choice);
    const offer = contracts.offers(session).find(({ id }) => id === offerId);
    if (!offer || offer.mode === "pick" || offer.choices.every((entry) => entry.taken)) resume();
    else draw(offerId);
  }

  function card(offerId, choice, index, build, gold) {
    const { name, kind, rarity = "common", lines, synergies } = contracts.describe(choice.entry, { build });
    const { state, text } = choiceState(choice, gold, selected === choice.id), steps = RARITIES[rarity] ?? 1;
    const label = [`${name}, ${rarity}`, ...lines, ...synergies.map((synergy) => `${synergy.active ? "Active" : "Not active"}: ${synergy.text}`), text].map((part) => part.replace(/\.$/, "")).join(". ");
    return el("li", {}, button(name, () => press(offerId, choice),
      { "aria-label": label, class: `card ${state} ${rarity}`, key: choice.id, "aria-pressed": state === "selected" ? "true" : "false", "aria-disabled": ["taken", "short"].includes(state) ? "true" : null,
        data: { index: index + 1, ...(index === 0 && { start: "" }) } },
      el("span", { class: "card-top" }, el("span", { class: "tile large", "aria-hidden": "true" }, icon(choice.entry)),
        el("span", { class: "rarity" }, el("span", { class: "notches", "aria-hidden": "true" }, Array.from({ length: 3 }, (_, step) => el("i", { class: step < steps ? "on" : "" }))), [rarity, kind && !["item", rarity].includes(kind) ? kind : ""].filter(Boolean).join(" · "))),
      el("strong", { class: "card-name" }, name),
      el("span", { class: "card-change" }, lines[0]),
      lines.slice(1).map((line) => el("span", { class: "card-more" }, line)),
      el("span", { class: "synergies" }, synergies.map(({ text: words, active }) => el("span", { class: `synergy ${active ? "active" : ""}` }, icon(active ? "check" : "chain"), el("span", {}, words)))),
      el("span", { class: "card-foot" }, state === "selected" ? prompt("confirm") : choice.price && state !== "taken" ? icon("coin") : null, text, el("kbd", { class: "prompt number", "aria-hidden": "true" }, String(index + 1)))));
  }

  function draw(offerId) {
    const offer = contracts.offers(session).find(({ id }) => id === offerId);
    if (!offer) { resume(); return; }
    const { build, hero } = session.world, pick = offer.mode === "pick" && offer.choices.length > 1;
    const lead = offer.mode === "buy" ? (offer.choices.length > 1 ? "Each is bought on its own." : "For sale.") : pick ? "Take one. The others are lost." : "Yours, if you want it.";
    const root = openScreen("offer", { label: offer.title, back: resume, class: "offer-screen" },
      el("header", { class: "offer-head" }, el("h2", {}, offer.title), el("p", {}, lead),
        offer.mode === "buy" ? el("p", { class: "purse" }, icon("coin"), el("b", {}, hero.gold), " gold") : null),
      el("ul", { class: "cards", "aria-label": "What is on offer", style: { "--count": offer.choices.length } }, offer.choices.map((choice, index) => card(offerId, choice, index, build, hero.gold))),
      el("p", { class: "visually-hidden", "aria-live": "polite" }, selected ? `${offer.choices.find(({ id }) => id === selected)?.entry.name} lifted. Press again to take it.` : ""),
      el("footer", { class: "actions" }, button("Leave it here", resume, { class: "option" }, prompt("back"), "Leave it here")));
    // The number row picks a card, as the skills it sits above would.
    root.addEventListener("keydown", ({ key, repeat }) => {
      const wanted = !repeat && root.querySelector(`[data-index="${key}"]`);
      if (!wanted) return;
      wanted.focus();
      wanted.click();
    });
    if (now() < armed) root.classList.add("arming");
  }

  return {
    open(offer) {
      selected = null;
      armed = now() + ARMED_AFTER;
      draw(offer.id);
    },
  };
}

import { ITEMS } from "../data.mjs";
import { subclassTrait } from "../subclasses.mjs";
import { SLOTS, slotOf } from "../equipment.mjs";
import { abilitiesOf } from "./contracts.mjs";
import { button, el, focusScreen, openScreen, resume, worded } from "./elements.mjs";
import { wordsFor } from "./entries.mjs";
import { icon } from "./icons.mjs";
import { momentsOf } from "./moments.mjs";
import { buildOf } from "./outcome.mjs";
import { prompt } from "./prompts.mjs";
import { modeName, placeName } from "./words.mjs";

const number = (value) => String(Number(value.toFixed(1)));

/** One carried thing with what it does, and which of its pairings are at work. */
export function entryLine(entry, build) {
  const { name, rarity, lines, price, synergies } = wordsFor(entry, build);
  return el("li", { class: "entry" }, el("span", { class: `tile ${rarity ?? ""}`, "aria-hidden": "true" }, icon(entry)),
    el("div", {}, el("b", {}, name), rarity ? el("small", { class: "rarity" }, rarity) : null, el("p", {}, worded(lines[0])),
      price.map((line) => el("p", { class: "price" }, worded(line))),
      synergies.filter(({ active }) => active).map(({ text }) => el("p", { class: "synergy active" }, icon("check"), el("span", {}, worded(text))))));
}

/** A skill as this run has it, which passives may have made cheaper or quicker. */
const skillLine = ({ slot, name, description, cost, cooldown, shape, ...skill }) => el("li", { class: "entry" }, el("span", { class: `tile ${slot === "ultimate" ? "gilt" : ""}`, "aria-hidden": "true" }, icon(shape ?? { ...skill, name, skill: slot })),
  el("div", {}, el("b", {}, name), prompt(slot), el("small", {}, [cost ? `${cost} Focus` : "No Focus", cooldown ? `${number(cooldown)}\u00a0s` : ""].filter(Boolean).join(" · ")), description && el("p", {}, description)));

/** What one thing the player does sets off, with everything in the build that answers to it. */
const momentLine = ({ name, icon: shape, action, parts }) => el("li", { class: "moment" },
  el("h5", {}, icon(shape), name, action ? prompt(action) : null, parts.length > 1 ? el("span", { class: "tally", "aria-label": `${parts.length} effects` }, `×${parts.length}`) : null),
  el("ul", {}, parts.map(({ name: source, text }) => el("li", {}, el("span", {}, worded(text)), " ", el("small", {}, source)))));

const section = (title, ...content) => el("section", {}, title ? el("h4", {}, title) : null, ...content);

export function createPause({ session, inventory, showTree, showSettings, showTitle, giveUp }) {
  let page = "fight";
  return function show({ sure = false } = {}) {
    const run = buildOf(session), { floor, maxFloors } = session.state, { hero, build } = session.world, { stats } = build;
    const entries = [run.relic, ...run.items, ...run.oaths].filter(Boolean), skills = abilitiesOf(run.hero.id).map((ability) => ({ ...ability, ...session.world.skills.table[ability.slot] }));
    const moments = momentsOf(build, session.world.data);
    const innate = subclassTrait(run.hero.id, session.state.data.subclass);
    const pages = {
      fight: { name: "In a fight", content: () => [
        innate ? section("Subclass innate", el("p", { class: "aside" }, innate.description)) : null,
        moments.length ? section("What your actions set off", el("ul", { class: "moments" }, moments.map(momentLine))) : el("p", { class: "aside" }, "Items and passives will show here by what sets them off."),
        skills.length ? section("Abilities", el("ul", { class: "entries skills" }, skills.map(skillLine))) : null] },
      carried: { name: "Carried", count: entries.length, content: () => [entries.length ? el("ul", { class: "entries" }, entries.map((entry) => entryLine(entry, run.build)))
        : el("p", { class: "aside" }, "Nothing yet. Treasure, traders and elites hold what builds a run.")] },
      learned: { name: "Passives", count: run.passives.length, content: () => [run.passives.length ? el("ul", { class: "entries" }, run.passives.map((entry) => entryLine(entry, run.build)))
        : el("p", { class: "aside" }, "None yet. Every level brings a point for the passive tree.")] },
    };
    if (hero.equipment) {
      pages.equipment = { name: "Equipment", content: () => {
        const owned = (hero.items ?? []).map((id) => ITEMS.find((item) => item.id === id)).filter(Boolean);
        const slots = Object.entries(SLOTS).map(([slot, label]) => {
          const equipped = ITEMS.find(({ id }) => id === hero.equipment[slot]);
          const alternatives = owned.filter(({ id }) => slotOf(id) === slot && id !== hero.equipment[slot]);
          return el("li", { class: "equipment-slot" },
            el("h5", {}, label),
            equipped ? el("ul", { class: "equipment-current" }, entryLine(equipped, run.build)) : el("p", { class: "equipment-empty" }, "Empty slot"),
            alternatives.length ? el("ul", { class: "equipment-alternatives", "aria-label": `${label} alternatives` }, alternatives.map((item) =>
              el("li", {}, el("ul", {}, entryLine(item, run.build)), button(`Equip ${item.name}`, () => {
                if (session.equipItem(item.id)) { show(); focusScreen("page:equipment"); }
              }, { class: "equipment-equip", "aria-label": `Equip ${item.name}`, key: `equip:${item.id}`, disabled: !session.canEquip }, "Equip")))) : null);
        });
        return [el("p", { class: "aside equipment-note" }, session.canEquip ? "Choose an item to equip it in its slot." : "Equipment can be changed outside combat."),
          el("ul", { class: "equipment-slots", "aria-label": "Equipment slots" }, slots)];
      } };
    } else if (page === "equipment") page = "fight";
    const holdings = el("div", { class: "holdings", tabindex: "0", role: "group", "aria-label": "Your build" });
    const tabs = Object.entries(pages).map(([id, { name, count }]) => button(name, () => turn(id), { class: "tab", key: `page:${id}`, "aria-label": count === undefined ? name : `${name}, ${count}` }, name, count === undefined ? null : el("small", {}, count)));
    function turn(id) {
      page = id;
      tabs.forEach((tab) => tab.setAttribute("aria-pressed", String(tab.dataset.key === `page:${id}`)));
      holdings.replaceChildren(...pages[id].content().filter(Boolean));
      holdings.scrollTop = 0;
    }
    turn(page);
    const measures = [["Health", `${Math.max(0, Math.ceil(hero.hp))} / ${Math.round(stats.health)}`], ["Damage", number(stats.damage)], ["Range", `${number(stats.range)} m`], ["Speed", `${number(stats.speed)} m/s`]];
    openScreen("menu", { label: "Paused", back: sure ? () => show() : resume, class: "pause-screen veiled" },
      el("nav", { class: "menu", "aria-label": "Paused" },
        el("h2", { class: "metal" }, "Paused"), el("span", { class: "rule left" }),
        button("Resume", resume, { class: "line", data: { start: "" } }),
        button("Inventory", inventory, { class: "line" }, "Inventory", prompt("inventory")),
        button("Passive tree", showTree, { class: "line", "aria-label": hero.points ? `Passive tree, ${hero.points} to spend` : null }, "Passive tree", hero.points ? el("span", { class: "count" }, hero.points) : null),
        button("Settings", () => showSettings(show), { class: "line" }),
        button("Leave to title", () => { session.checkpoint(); showTitle(); }, { class: "line" }),
        giveUp(sure, show),
        el("p", { class: "aside" }, "Leaving keeps the run as it is. Abandoning ends it.")),
      el("section", { class: "run slab", "aria-label": "This run" },
        el("header", {}, el("span", { class: "medal", "aria-hidden": "true" }, icon(run.hero.id)),
          el("div", {}, el("h3", {}, [run.hero.name, run.subclass?.name].filter(Boolean).join(" · ")), el("p", { class: "aside" }, `${modeName(session.state.data.mode)}${session.state.data.mode === "expedition" ? ` · Depth ${session.state.data.depth ?? 1}` : ""} · ${placeName(floor)}, floor ${floor} of ${maxFloors}`)),
          el("p", { class: "standing-run" }, el("span", {}, "Level ", el("b", {}, hero.level)), el("span", {}, icon("coin"), el("b", {}, hero.gold), el("span", { class: "visually-hidden" }, " gold")))),
        el("dl", { class: "measures" }, measures.map(([label, value]) => el("div", {}, el("dt", {}, label), el("dd", {}, value)))),
        el("div", { class: "tabs", role: "group", "aria-label": "Parts of the build" }, tabs), holdings),
      el("p", { class: "foot-prompts", "aria-hidden": "true" }, prompt("browse"), " choose ", prompt("confirm"), " open ", prompt("back"), " resume"));
  };
}

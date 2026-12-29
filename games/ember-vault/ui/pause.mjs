import { skillsOf } from "./contracts.mjs";
import { button, el, openScreen, resume, worded } from "./elements.mjs";
import { wordsFor } from "./entries.mjs";
import { icon } from "./icons.mjs";
import { buildOf } from "./outcome.mjs";
import { prompt } from "./prompts.mjs";
import { placeName } from "./words.mjs";

const number = (value) => String(Number(value.toFixed(1)));

/** One carried thing with what it does, and which of its pairings are at work. */
export function entryLine(entry, build) {
  const { name, rarity, lines, price, synergies } = wordsFor(entry, build);
  return el("li", { class: "entry" }, el("span", { class: `tile ${rarity ?? ""}`, "aria-hidden": "true" }, icon(entry)),
    el("div", {}, el("b", {}, name), rarity ? el("small", { class: "rarity" }, rarity) : null, el("p", {}, worded(lines[0])),
      price.map((line) => el("p", { class: "price" }, worded(line))),
      synergies.filter(({ active }) => active).map(({ text }) => el("p", { class: "synergy active" }, icon("check"), el("span", {}, worded(text))))));
}

const skillLine = ({ slot, name, description, cost, ...skill }) => el("li", { class: "entry" }, el("span", { class: `tile ${slot === "ultimate" ? "gilt" : ""}`, "aria-hidden": "true" }, icon({ ...skill, name, skill: slot })),
  el("div", {}, el("b", {}, name), prompt(slot), el("small", {}, `${cost} Focus`), description && el("p", {}, description)));

export function createPause({ session, showTree, showSettings, showTitle, giveUp }) {
  return function show({ sure = false } = {}) {
    const run = buildOf(session), { floor, maxFloors } = session.state, { hero, build } = session.world, { stats } = build;
    const entries = [run.relic, ...run.items, ...run.oaths].filter(Boolean), skills = skillsOf(run.hero.id);
    const measures = [["Health", `${Math.max(0, Math.ceil(hero.hp))} / ${Math.round(stats.health)}`], ["Damage", number(stats.damage)], ["Range", `${number(stats.range)} m`], ["Speed", `${number(stats.speed)} m/s`]];
    openScreen("menu", { label: "Paused", back: sure ? () => show() : resume, class: "pause-screen veiled" },
      el("nav", { class: "menu", "aria-label": "Paused" },
        el("h2", { class: "metal" }, "Paused"), el("span", { class: "rule left" }),
        button("Resume", resume, { class: "line", data: { start: "" } }),
        button("Passive tree", showTree, { class: "line", "aria-label": hero.points ? `Passive tree, ${hero.points} to spend` : null }, "Passive tree", hero.points ? el("span", { class: "count" }, hero.points) : null),
        button("Settings", () => showSettings(show), { class: "line" }),
        button("Leave to title", () => { session.checkpoint(); showTitle(); }, { class: "line" }),
        giveUp(sure, show),
        el("p", { class: "aside" }, "Leaving keeps the run as it is. Abandoning ends it.")),
      el("section", { class: "run slab", "aria-label": "This run" },
        el("header", {}, el("span", { class: "medal", "aria-hidden": "true" }, icon(run.hero.id)),
          el("div", {}, el("h3", {}, [run.hero.name, run.subclass?.name].filter(Boolean).join(" · ")), el("p", { class: "aside" }, `${placeName(floor)}, floor ${floor} of ${maxFloors}`)),
          el("p", { class: "standing-run" }, el("span", {}, "Level ", el("b", {}, hero.level)), el("span", {}, icon("coin"), el("b", {}, hero.gold), el("span", { class: "visually-hidden" }, " gold")))),
        el("dl", { class: "measures" }, measures.map(([label, value]) => el("div", {}, el("dt", {}, label), el("dd", {}, value)))),
        el("div", { class: "holdings", tabindex: entries.length > 4 ? "0" : null, role: "group", "aria-label": "Carried and known" },
          el("section", {}, el("h4", {}, "Carried"),
            entries.length ? el("ul", { class: "entries" }, entries.map((entry) => entryLine(entry, run.build)))
              : el("p", { class: "aside" }, "Nothing yet. Treasure, traders and elites hold what builds a run.")),
          skills.length ? el("section", {}, el("h4", {}, "Skills"), el("ul", { class: "entries skills" }, skills.map(skillLine))) : null)),
      el("p", { class: "foot-prompts", "aria-hidden": "true" }, prompt("browse"), " choose ", prompt("confirm"), " open ", prompt("back"), " resume"));
  };
}

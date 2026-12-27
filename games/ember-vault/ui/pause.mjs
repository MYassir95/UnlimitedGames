import { contracts } from "./contracts.mjs";
import { button, el, openScreen, resume } from "./elements.mjs";
import { icon } from "./icons.mjs";
import { buildOf } from "./outcome.mjs";
import { prompt } from "./prompts.mjs";
import { placeName } from "./words.mjs";

/** One carried thing with what it does, and which of its pairings are at work. */
export function entryLine(entry, build) {
  const { name, rarity, lines, synergies } = contracts.describe(entry, { build });
  return el("li", { class: "entry" }, el("span", { class: "tile", "aria-hidden": "true" }, icon(entry)),
    el("div", {}, el("b", {}, name), rarity ? el("small", { class: "rarity" }, rarity) : null, el("p", {}, lines[0]),
      synergies.filter(({ active }) => active).map(({ text }) => el("p", { class: "synergy active" }, icon("check"), text))));
}

export function createPause({ session, showTree, showSettings, showTitle }) {
  return function show() {
    const run = buildOf(session), { floor, maxFloors } = session.state, { hero } = session.world;
    const entries = [run.relic, ...run.items].filter(Boolean);
    openScreen("menu", { label: "Paused", back: resume, class: "pause-screen" },
      el("nav", { class: "menu", "aria-label": "Paused" },
        el("h2", {}, "Paused"),
        button("Resume", resume, { class: "line", data: { start: "" } }),
        button("Passive tree", showTree, { class: "line", "aria-label": hero.points ? `Passive tree, ${hero.points} to spend` : null }, "Passive tree", hero.points ? el("span", { class: "count" }, hero.points) : null),
        button("Settings", () => showSettings(show), { class: "line" }),
        button("Leave to title", () => { session.checkpoint(); showTitle(); }, { class: "line" }),
        el("p", { class: "aside" }, "The run is saved as you play.")),
      el("section", { class: "run", "aria-label": "This run" },
        el("header", {}, el("span", { class: "tile" }, icon(run.hero.id)),
          el("div", {}, el("h3", {}, [run.hero.name, run.subclass?.name].filter(Boolean).join(" · ")), el("p", { class: "aside" }, `${placeName(floor)}, floor ${floor} of ${maxFloors} · Level ${hero.level} · ${hero.gold} gold`))),
        entries.length ? el("ul", { class: "entries", tabindex: entries.length > 6 ? "0" : null, "aria-label": "Carried" }, entries.map((entry) => entryLine(entry, run.build)))
          : el("p", { class: "aside" }, "Nothing carried yet. Treasure, traders and elites hold what builds a run.")),
      el("p", { class: "foot-prompts", "aria-hidden": "true" }, prompt("browse"), " choose ", prompt("confirm"), " open ", prompt("back"), " resume"));
  };
}

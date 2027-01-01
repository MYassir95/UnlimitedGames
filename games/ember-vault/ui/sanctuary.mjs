import { CLASSES } from "../data.mjs";
import { button, el, openScreen } from "./elements.mjs";
import { wordsFor } from "./entries.mjs";
import { modeName } from "./words.mjs";

/** A place between descents to choose a relic and decide where to go next. */
export function createSanctuary({ session, presentation, showTitle, showTree, showPreparation }) {
  function show(focus) {
    const { preferences, meta } = session;
    const hero = CLASSES.find(({ id }) => id === preferences.classId) ?? CLASSES[0];
    const relics = session.relics();
    const found = relics.filter(({ unlocked }) => unlocked).length;
    presentation.showHero("hero", hero.id);
    const root = openScreen("sanctuary", { label: "Sanctuary", back: showTitle, focus, class: "sanctuary-screen" },
      el("div", { class: "sanctuary-layout" },
        el("section", { class: "sanctuary-intro" },
          el("p", { class: "sanctuary-kicker" }, "Between descents"),
          el("h2", {}, "Sanctuary"),
          el("p", { class: "sanctuary-lead" }, "Spend embers on lasting upgrades or choose a relic to carry."),
          el("div", { class: "sanctuary-status" },
            el("p", {}, el("small", {}, "Embers"), el("b", {}, String(meta.getCurrency("embers")))),
            el("p", {}, el("small", {}, "Hero"), el("b", {}, hero.name)),
            el("p", {}, el("small", {}, "Descent"), el("b", {}, `${modeName(session.mode)}${session.mode === "expedition" ? ` · Depth ${session.depth}` : ""}`))),
          el("nav", { class: "sanctuary-actions", "aria-label": "Sanctuary" },
            button("Prepare the next descent", showPreparation, { class: "sanctuary-primary" }),
            button("Permanent tree", showTree), button("Title", showTitle))),
        el("section", { class: "sanctuary-collection", "aria-label": "Relic collection" },
          el("header", {}, el("p", { class: "sanctuary-kicker" }, "What remains"), el("h3", {}, "Relic collection"),
            el("p", {}, `${found} of ${relics.length} found · Carry one into your next descent.`)),
          el("div", { class: "sanctuary-relics" }, relics.map(({ id, entry, unlocked, equipped, hint }) => {
            const detail = unlocked ? wordsFor(entry).lines.join(" ") : hint;
            return unlocked
              ? button(entry.name, () => { session.equipRelic(equipped ? "" : id); show(id); },
                { key: id, class: "sanctuary-relic", "aria-pressed": String(equipped) },
                el("span", { class: "sanctuary-relic-name" }, entry.name, el("small", {}, equipped ? "Equipped" : "Available")), el("span", {}, detail))
              : el("div", { class: "sanctuary-relic locked", tabindex: 0, data: { key: id } }, el("span", { class: "sanctuary-relic-name" }, entry.name, el("small", {}, "Locked")), el("span", {}, detail));
          })))));
    root.querySelector(".sanctuary-relic:focus")?.scrollIntoView({ block: "nearest" });
  }
  return show;
}

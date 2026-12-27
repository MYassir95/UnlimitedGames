import { CLASSES } from "../data.mjs";
import { contracts } from "./contracts.mjs";
import { button, el, openScreen } from "./elements.mjs";
import { icon } from "./icons.mjs";
import { prompt } from "./prompts.mjs";
import { HEROES, measure } from "./words.mjs";

const GAUGES = [["Health", "health", (value) => `${value}`], ["Pace", "speed", (value) => `${value} m/s`], ["Reach", "range", (value) => `${value} m`]];

/** Who descends, with what, and the way in. The hero itself stands behind this screen, in the scene. */
export function createPreparation({ session, presentation, showTitle, showTree, unspent }) {
  const { preferences, meta, saveMeta } = session;
  // Gauges start from the hero shown before, so changing hero shows who is quicker or tougher.
  let before = {};

  function choose(id) {
    if (preferences.classId === id) return;
    preferences.classId = id;
    preferences.subclass = false;
    saveMeta();
    show(id);
  }

  function gauges(hero) {
    const rows = GAUGES.map(([label, key, text]) => {
      const { value, share, word } = measure(CLASSES, hero, key);
      const bar = el("i", { style: { "--share": before[key] ?? 0 } });
      requestAnimationFrame(() => requestAnimationFrame(() => bar.style.setProperty("--share", share)));
      before[key] = share;
      return el("div", {}, el("dt", {}, label), el("dd", {}, el("b", {}, word), el("span", { class: "gauge", "aria-hidden": "true" }, bar), el("span", { class: "gauge-value" }, text(value))));
    });
    return el("dl", { class: "gauges" }, rows);
  }

  function skillList(classId) {
    const skills = contracts.skills(classId);
    if (!skills.length) return null;
    return el("section", { class: "prep-skills", "aria-label": "Skills" }, skills.map(({ slot, name, description, cost, cooldown, ...skill }) =>
      el("article", { class: `skill-line ${slot}` },
        el("span", { class: "tile" }, icon({ ...skill, name, skill: slot })),
        el("div", {},
          el("h3", {}, name, prompt(slot)),
          description && el("p", {}, description),
          el("p", { class: "aside" }, `${slot === "ultimate" ? "Ultimate · " : ""}${cost} Focus${cooldown ? ` · ${cooldown} s cooldown` : ""}`)))));
  }

  /** A row of things to bring: nothing, or one of what has been found. The line below says what the chosen one does. */
  function loadout(hero) {
    const subclass = contracts.subclass(hero.id), known = meta.isUnlocked(subclass.id);
    const sworn = known && preferences.subclass;
    const relics = contracts.relics(session), worn = relics.find(({ equipped }) => equipped);
    const line = (entry) => contracts.describe(entry).lines[0];
    const note = el("p", { class: "slot-note", "aria-live": "polite" });
    const relicNote = worn ? line(worn.entry) : relics.some(({ unlocked }) => unlocked) ? "Bring one relic, or none." : relics[0]?.hint ?? "";
    note.textContent = relicNote;
    const explain = (text) => ({ focus: () => { note.textContent = text; }, pointerenter: () => { note.textContent = text; }, pointerleave: () => { note.textContent = relicNote; } });
    return el("section", { class: "loadout", "aria-label": "What the hero brings" },
      el("div", { class: "slot-row" },
        el("h3", {}, "Subclass"),
        known ? button(subclass.name, () => { preferences.subclass = !preferences.subclass; saveMeta(); show(); },
          { class: "option", key: "subclass", "aria-pressed": String(sworn), "aria-label": `${subclass.name}: ${line(subclass)}` }, icon(sworn ? "check" : subclass), subclass.name)
          : el("span", { class: "sealed" }, icon("lock"), subclass.name),
        el("p", { class: "slot-note" }, known ? line(subclass) : `Clear floor 1 as the ${hero.name} to earn it.`)),
      el("div", { class: "slot-row" },
        el("h3", {}, "Relic"),
        el("div", { class: "relics", role: "group", "aria-label": "Relic" }, relics.map(({ id, entry, unlocked, equipped, hint }) => unlocked
          ? button(entry.name, () => { contracts.equipRelic(session, equipped ? "" : id); show(); },
            { class: "option", key: id, "aria-pressed": String(equipped), "aria-label": `${entry.name}: ${line(entry)}`, on: explain(line(entry)) }, icon(entry), relics.length < 3 || equipped ? entry.name : null)
          : el("span", { class: "sealed", role: "img", "aria-label": `Locked relic. ${hint}`, tabindex: relics.length < 3 ? null : "0", on: explain(hint) }, icon("lock"), relics.length < 3 ? entry.name : null))),
        note));
  }

  function picker(selected) {
    const marks = CLASSES.map((hero) => {
      const chosen = hero.id === selected.id;
      return el("button", { type: "button", role: "radio", class: "hero-mark", "aria-checked": String(chosen), tabindex: chosen ? null : "-1", data: { key: hero.id, ...(chosen && { start: "" }) },
        on: { click: () => choose(hero.id) } }, icon(hero.id), hero.name);
    });
    return el("div", { class: "picker", role: "radiogroup", "aria-label": "Hero" }, prompt("previous"), marks, prompt("next"));
  }

  function show(focus) {
    const hero = CLASSES.find((entry) => entry.id === preferences.classId) ?? CLASSES[0], words = HEROES[hero.id];
    presentation.showHero("hero", hero.id);
    const embers = meta.getCurrency("embers"), affordable = unspent();
    const root = openScreen("home", { label: "Prepare the descent", back: showTitle, focus, class: "prep-screen" },
      el("header", { class: "bar" },
        button("Title", showTitle, { class: "quiet" }, prompt("back"), "Title"),
        el("p", { class: "purse" }, icon("flame"), el("b", {}, embers), ` ember${embers === 1 ? "" : "s"}`)),
      el("div", { class: "prep-who" },
        el("p", { class: "aside" }, `${session.maxFloors} floors lie open`),
        el("h2", {}, hero.name),
        words && el("p", { class: "creed" }, words.creed),
        words && el("p", { class: "how" }, words.how),
        gauges(hero)),
      skillList(hero.id),
      el("footer", { class: "prep-foot" },
        loadout(hero),
        picker(hero),
        el("div", { class: "prep-go" },
          button("Permanent tree", showTree, { class: "option", "aria-label": `Permanent tree${affordable ? `, ${affordable} within reach` : ""}` }, icon("tree"), "Permanent tree",
            affordable ? el("span", { class: "count" }, affordable) : null),
          button("Begin the descent", () => { before = {}; session.start(); }, { class: "primary" }))));
    root.addEventListener("browse", (event) => {
      // Left and right on the heroes change hero, as in any group of radio buttons.
      if (event.target.getAttribute("role") !== "radio" || !["left", "right"].includes(event.detail)) return;
      event.preventDefault();
      cycle(event.detail === "left" ? -1 : 1);
    });
  }

  function cycle(step) {
    const index = CLASSES.findIndex((entry) => entry.id === preferences.classId);
    choose(CLASSES[(index + step + CLASSES.length) % CLASSES.length].id);
  }

  return { show, cycle };
}

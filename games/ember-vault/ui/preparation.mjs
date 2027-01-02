import { CLASSES } from "../data.mjs";
import { subclassTrait } from "../subclasses.mjs";
import { DEPTHS } from "../expeditions.mjs";
import { abilitiesOf } from "./contracts.mjs";
import { button, el, openScreen } from "./elements.mjs";
import { subclassOf, wordsFor } from "./entries.mjs";
import { icon } from "./icons.mjs";
import { prompt } from "./prompts.mjs";
import { HEROES, measure, modeName } from "./words.mjs";

const KEYSTONE_HINTS = {
  warden: { true: "Evade to gain a ward.", alternate: "Charge farther and empower your next hit." },
  arcanist: { true: "Deal more damage to burning enemies.", alternate: "Pull foes in and root them with a lit orb." },
  ranger: { true: "Focus damage on hunted enemies.", alternate: "Dodge to leave a rooting trap." },
};

const GAUGES = [["Health", "health", (value) => `${value}`], ["Pace", "speed", (value) => `${value} m/s`], ["Reach", "range", (value) => `${value} m`]];

/** Who descends, with what, and the way in. The hero itself stands behind this screen, in the scene. */
export function createPreparation({ session, presentation, through, showSanctuary, showTree, unspent }) {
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
      return el("div", {}, el("dt", {}, label), el("dd", {}, el("b", {}, word), el("span", { class: "gauge trough", "aria-hidden": "true" }, bar), el("span", { class: "gauge-value" }, text(value))));
    });
    return el("dl", { class: "gauges" }, rows);
  }

  function skillList(classId) {
    const skills = abilitiesOf(classId);
    if (!skills.length) return null;
    return el("section", { class: "prep-skills", "aria-label": "Skills" }, skills.map(({ slot, name, description, cost, cooldown, shape, ...skill }) =>
      el("article", { class: `skill-line ${slot}` },
        el("span", { class: `medal ${slot === "ultimate" ? "gilt" : ""}` }, icon(shape ?? { ...skill, name, skill: slot })),
        el("div", {},
          el("h3", {}, name, prompt(slot)),
          description && el("p", {}, description),
          el("p", { class: "aside" }, `${slot === "ultimate" ? "Ultimate · " : ""}${cost ? `${cost} Focus` : "No Focus"}${cooldown ? ` · ${cooldown} s cooldown` : ""}`)))));
  }

  /** A row of things to bring: nothing, or one of what has been found. The line below says what the chosen one does. */
  function loadout(hero) {
    const subclass = subclassOf(hero.id), alternate = subclassOf(hero.id, "alternate"), known = meta.isUnlocked(subclass.id);
    const relics = session.relics(), worn = relics.find(({ equipped }) => equipped);
    const line = (entry) => wordsFor(entry).lines[0];
    // A few relics have room for their names. More of them become a row of marks, and the line below names the one in question.
    const many = relics.length > 2, found = relics.filter(({ unlocked }) => unlocked).length;
    const note = el("p", { class: `slot-note ${many ? "long" : ""}`, "aria-live": "polite" });
    const say = ({ entry, unlocked, hint }) => note.replaceChildren(...many ? [el("b", {}, entry.name), unlocked ? " " : " Not found yet. "] : [], unlocked ? line(entry) : hint);
    const rest = () => worn ? say(worn) : note.replaceChildren(many ? `${found} of ${relics.length} found. Bring one, or none.` : found ? "Bring one relic, or none." : relics[0]?.hint ?? "");
    const explain = (relic) => ({ focus: () => say(relic), pointerenter: () => say(relic), pointerleave: rest });
    rest();
    return el("section", { class: "loadout", "aria-label": "What the hero brings" },
      el("div", { class: "slot-row" },
        el("h3", {}, "Subclass"),
        known ? el("div", { class: "subclasses", role: "group", "aria-label": "Subclass" },
          [[false, null], [true, subclass], ...(alternate ? [["alternate", alternate]] : [])].map(([value, entry]) => {
            const name = entry?.name ?? "None", details = entry ? wordsFor(entry).lines.join(" ") : "No subclass bonuses.";
            return button(name, () => { preferences.subclass = value; saveMeta(); show(`subclass-${value}`); },
              { class: "option subclass-choice", key: `subclass-${value}`, "aria-pressed": String(preferences.subclass === value || (value === false && !preferences.subclass)), "aria-label": `${name}: ${details}` },
              el("span", {}, name), entry && el("small", {}, details));
          }))
          : el("span", { class: "sealed" }, icon("lock"), [subclass.name, alternate?.name].filter(Boolean).join(" · ")),
        el("p", { class: "slot-note" }, known
          ? (preferences.subclass ? `Innate · ${subclassTrait(hero.id, preferences.subclass)?.description ?? ""} Optional keystone · ${KEYSTONE_HINTS[hero.id][preferences.subclass]}` : "Choose a subclass, or descend without one.")
          : `Clear floor 1 as the ${hero.name} to unlock both subclasses.`)),
      el("div", { class: "slot-row" },
        el("h3", {}, "Relic"),
        el("div", { class: `relics ${many ? "many" : ""}`, role: "group", "aria-label": "Relic", style: { "--count": relics.length } }, relics.map((relic) => {
          const { id, entry, unlocked, equipped, hint } = relic, on = explain(relic);
          return unlocked ? button(entry.name, () => { session.equipRelic(equipped ? "" : id); show(); },
            { class: "option", key: id, "aria-pressed": String(equipped), "aria-label": `${entry.name}: ${line(entry)}`, on }, icon(entry), many ? null : entry.name)
            : el("span", { class: "sealed", role: "img", "aria-label": `${entry.name}, locked. ${hint}`, tabindex: many ? "0" : null, data: { key: id }, on },
              many ? icon(entry) : null, icon("lock"), many ? null : entry.name);
        })),
        note));
  }

  function picker(selected) {
    const marks = CLASSES.map((hero) => {
      const chosen = hero.id === selected.id;
      return el("button", { type: "button", role: "radio", class: "hero-mark", "aria-checked": String(chosen), tabindex: chosen ? null : "-1", data: { key: hero.id, ...(chosen && { start: "" }) },
        on: { click: () => choose(hero.id) } }, el("span", { class: `medal ${chosen ? "gilt" : ""}` }, icon(hero.id)), hero.name);
    });
    return el("div", { class: "picker", role: "radiogroup", "aria-label": "Hero" }, prompt("previous"), marks, prompt("next"));
  }

  function modePicker() {
    return el("div", { class: "mode-picker", role: "group", "aria-label": "Descent mode", "aria-describedby": "mode-note" },
      ["campaign", "expedition"].map((mode) => {
        const locked = mode === "expedition" && !session.expeditionsUnlocked;
        return button(modeName(mode), () => {
          if (session.mode === mode) return;
          session.selectMode(mode);
          show(mode);
        }, { class: "option", key: mode, disabled: locked, "aria-pressed": String(session.mode === mode) },
        locked ? icon("lock") : null, modeName(mode));
      }));
  }

  function show(focus) {
    const hero = CLASSES.find((entry) => entry.id === preferences.classId) ?? CLASSES[0], words = HEROES[hero.id];
    presentation.showHero("hero", hero.id);
    const embers = meta.getCurrency("embers"), toSpend = unspent();
    const root = openScreen("home", { label: "Prepare the descent", back: showSanctuary, focus, class: "prep-screen" },
      el("header", { class: "bar" },
        button("Sanctuary", showSanctuary, { class: "quiet" }, prompt("back"), "Sanctuary"),
        modePicker(),
        el("div", { class: "prep-embers" },
          el("p", { class: "purse" }, icon("flame"), el("b", {}, embers), ` ember${embers === 1 ? "" : "s"}`),
          button("Permanent tree", showTree, { class: "option", "aria-label": `Permanent tree${toSpend ? `, ${toSpend} ${toSpend === 1 ? "ember" : "embers"} to spend` : ""}` }, icon("tree"), "Permanent tree",
            toSpend ? el("span", { class: "count" }, toSpend) : null))),
      el("div", { class: "prep-who" },
        el("p", { class: "aside", id: "mode-note" }, !session.expeditionsUnlocked
          ? `Campaign · Retry from a checkpoint after falling. Clear all ${session.maxFloors} floors to unlock expeditions.`
          : session.mode === "campaign" ? "Campaign · The same route each time. Retry from a checkpoint after falling." : "Expedition · A new route each time. Death ends the run."),
        el("h2", { class: "metal" }, hero.name),
        session.mode === "expedition" ? el("div", { class: "depth-picker" },
          el("b", {}, `Depth ${session.depth} · ${DEPTHS[session.depth - 1].name}`),
          el("div", { role: "group", "aria-label": "Expedition depth" }, DEPTHS.map(({ depth, name }) =>
            button(`Depth ${depth}`, () => { if (session.selectDepth(depth)) show(`depth-${depth}`); },
              { key: `depth-${depth}`, class: "option", disabled: depth > session.maxDepth, "aria-label": `Depth ${depth} · ${name}`,
                "aria-pressed": String(depth === session.depth) }, String(depth)))),
          el("p", { class: "aside", "aria-live": "polite" }, DEPTHS[session.depth - 1].description),
          session.maxDepth < DEPTHS.length ? el("p", { class: "aside" }, `Clear depth ${session.maxDepth} to unlock ${session.maxDepth + 1}.`) : null)
          : [words && el("p", { class: "creed" }, words.creed), el("span", { class: "rule left" }),
            words && el("p", { class: "how" }, words.how)],
        gauges(hero)),
      skillList(hero.id),
      el("footer", { class: "prep-foot" },
        loadout(hero),
        picker(hero),
        el("div", { class: "prep-go" },
          button("Begin the descent", () => through(() => { before = {}; session.start(); }, { floor: 1 }), { class: "primary slab gilt" }))));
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

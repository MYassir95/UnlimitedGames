import { el } from "./dom.mjs";
import { createTreeView } from "./tree-view.mjs";

/** How each class fights, in a few words. */
const CLASS_LINES = {
  warden: "Holds the line with sword and shield.",
  arcanist: "Burns from a distance, and breaks easily.",
  ranger: "Stays out of reach and never stands still.",
};

/**
 * Every full screen of the game: start, settings, class choice, passive tree, pause and the end of a descent.
 * Screens only show things and report choices. What a choice does is decided by `game`, which `game.mjs` provides.
 */
export function createScreens({ overlay, title, version, layouts, classes, preferences, game }) {
  let back = null;

  const button = (label, action, props = {}) => el("button", { type: "button", onclick: action, ...props }, label);
  /** Shows one screen. `onBack` is what Escape does there; `scene` says whether the 3D view stays visible behind it. */
  function open(element, { onBack = null, scene = true, focus = "button" } = {}) {
    back = onBack;
    overlay.classList.toggle("covered", !scene);
    overlay.replaceChildren(element);
    (typeof focus === "string" ? element.querySelector(focus) : focus)?.focus({ preventScroll: true });
  }
  function close() {
    back = null;
    overlay.classList.remove("covered");
    overlay.replaceChildren();
  }

  /** A short list of plain entries. The arrow keys move through it, as well as Tab. */
  function entries(list) {
    const items = list.filter(Boolean).map(([label, action, detail]) => button("", action, {}));
    list.filter(Boolean).forEach(([label, , detail], i) => items[i].append(el("span", {}, label), detail ? el("small", {}, detail) : ""));
    return el("nav", { class: "entries", onkeydown: (event) => {
      const step = { ArrowDown: 1, ArrowUp: -1 }[event.key], at = items.indexOf(document.activeElement);
      if (!step || at < 0) return;
      event.preventDefault();
      items[(at + step + items.length) % items.length].focus();
    } }, ...items);
  }

  const side = (name, heading, ...children) => el("section", { class: `side-screen ${name}` }, el("h2", {}, heading), ...children);

  function choice(label, options, current, choose) {
    const buttons = options.map(([value, text]) => button(text, () => { choose(value); mark(); }));
    const mark = () => buttons.forEach((entry, i) => entry.setAttribute("aria-pressed", String(options[i][0] === current())));
    mark();
    return el("div", { class: "setting", role: "group", "aria-label": label }, el("span", {}, label), el("div", { class: "choice" }, ...buttons));
  }

  function volume(label, key) {
    const shown = el("output", {}, `${Math.round(preferences[key] * 100)}`);
    const slider = el("input", { type: "range", min: 0, max: 100, step: 5, value: Math.round(preferences[key] * 100), onchange: game.save, oninput: () => {
      preferences[key] = slider.valueAsNumber / 100;
      shown.textContent = slider.value;
      game.applyAudio();
    } });
    return el("label", { class: "setting" }, el("span", {}, label), el("div", { class: "volume" }, slider, shown));
  }

  function controlsList() {
    const list = el("dl", { class: "controls" });
    const fill = () => list.replaceChildren(...layouts[preferences.controls].list.flatMap(([keys, action]) => [el("dt", {}, keys), el("dd", {}, action)]));
    fill();
    return { list, fill };
  }

  function settings() {
    const controls = controlsList();
    return el("div", { class: "settings" },
      choice("Move with", Object.entries(layouts).map(([id, { label }]) => [id, label]), () => preferences.controls, (id) => { game.setControls(id); game.save(); controls.fill(); }),
      choice("Picture", [[true, "High quality"], [false, "Low quality"]], () => preferences.highEffects, (high) => { game.setQuality(high); game.save(); }),
      volume("Music", "musicVolume"), volume("Effects", "effectsVolume"),
      choice("Sound", [[false, "On"], [true, "Mute all"]], () => Boolean(preferences.muted), (muted) => { preferences.muted = muted; game.applyAudio(); game.save(); }),
      controls.list);
  }

  /** Says once that the embers of an older tree came back. */
  function returned() {
    const embers = preferences.refundedEmbers;
    if (!embers) return null;
    delete preferences.refundedEmbers;
    game.save();
    return el("p", { class: "returned", role: "status" }, `The lasting passives have been remade. ${embers === 1 ? "Your ember was" : `All ${embers} embers you had spent were`} returned to you.`);
  }

  const emberCount = (count) => (count === 1 ? "1 ember" : `${count} embers`);
  /** What ending a descent early brings, before the player decides. */
  const earlyPay = ({ embers }) => (embers ? `You will bring home ${emberCount(embers)}.` : "You will bring home no embers, because you have not defeated a guardian.");
  const className = (id) => classes.find((entry) => entry.id === id)?.name;

  const screens = {
    get open() { return overlay.children.length > 0; },
    /** True while a screen hides the 3D view completely, so there is no need to draw it. */
    get covered() { return overlay.classList.contains("covered"); },
    close,
    /** Goes one screen back. Returns false when there is nowhere to go. */
    back() {
      if (!back) return false;
      back();
      return true;
    },
    loading() {
      open(el("section", { class: "title-screen" }, el("h2", { class: "game-title" }, title), el("div", { class: "loading" }, el("progress", { max: 1, value: 0, "aria-label": "Loading" }))), { focus: null });
    },
    progress(share) {
      const bar = overlay.querySelector("progress");
      if (bar) bar.value = share;
    },
    failure(heading, text) { open(side("notice", heading, el("p", {}, text)), { focus: null }); },
    title() {
      const saved = game.savedRun();
      game.showScene();
      open(el("section", { class: "title-screen" }, el("h2", { class: "game-title" }, title), returned(), entries([
        saved && ["Continue descent", game.continueRun, `${className(saved.classId)}, level ${saved.level}, floor ${saved.floor}`],
        [saved ? "New descent" : "Begin a descent", () => screens.home()],
        ["Lasting passives", () => screens.metaTree(() => screens.title())],
        ["Settings", () => screens.settings()],
      ]), el("p", { class: "version" }, version)));
    },
    settings() {
      open(side("", "Settings", settings(), entries([["Back", () => screens.title()]])), { onBack: () => screens.title() });
    },
    pause() {
      open(side("", "Paused", entries([["Resume", close], ["Save and leave", game.leaveRun, "Continue from here later"], ["End this descent", () => screens.confirmEnd()]]), settings(), el("p", { class: "version" }, version)), { onBack: close });
    },
    confirmEnd() {
      const { classId, level, floor, items, gold, embers } = game.currentRun(), leave = () => screens.pause();
      const lost = [`your level ${level} ${className(classId)}`, items && (items === 1 ? "1 item" : `${items} items`), gold && `${gold} gold`].filter(Boolean);
      open(side("", "End this descent?", el("p", { class: "warning" }, `You will lose ${lost.length > 1 ? `${lost.slice(0, -1).join(", ")} and ${lost.at(-1)}` : lost[0]}. Floor ${floor} cannot be continued.`),
        el("p", {}, earlyPay({ embers })), entries([["Go back", leave], ["End it for good", game.endRun]])), { onBack: leave });
    },
    home() {
      const saved = game.savedRun(), hero = classes.find(({ id }) => id === preferences.classId), again = (index) => { game.save(); screens.home(); overlay.querySelectorAll("button")[index]?.focus(); };
      game.showScene();
      const list = classes.map((entry, index) => button("", () => { Object.assign(preferences, { classId: entry.id, subclass: entry.id === preferences.classId && preferences.subclass }); again(index); }, { class: "class", "aria-pressed": String(entry === hero) }));
      classes.forEach((entry, i) => list[i].append(el("b", {}, entry.name), el("span", {}, CLASS_LINES[entry.id] ?? ""), el("small", {}, `${entry.health} health · ${entry.damage} damage · ${entry.range} reach · ${entry.speed} speed`)));
      const extras = [
        game.isUnlocked(`subclass:${hero.id}`) ? button(`Subclass: ${preferences.subclass ? hero.subclass : "None"}`, () => { preferences.subclass = !preferences.subclass; again(classes.length); }, { "aria-pressed": String(Boolean(preferences.subclass)) }) : el("p", {}, "Defeat the guardian of floor 1 with this class to unlock its subclass."),
        game.isUnlocked("relic:ember") ? button(`Relic: ${preferences.relic ? "Ember Sigil" : "None"}`, () => { preferences.relic = preferences.relic ? "" : "relic:ember"; again(classes.length + (game.isUnlocked(`subclass:${hero.id}`) ? 1 : 0)); }, { "aria-pressed": String(Boolean(preferences.relic)) }) : el("p", {}, "Finishing a descent may unlock a relic to start with."),
      ];
      open(side("home", "Who goes down?", el("div", { class: "classes" }, ...list), el("div", { class: "extras" }, ...extras),
        saved && el("p", { class: "warning" }, `Your ${className(saved.classId)}'s descent on floor ${saved.floor} will be lost. ${earlyPay(saved)}`),
        entries([[saved ? "Abandon it and begin" : "Begin the descent", game.startRun, `${game.floors()} floors open`],
          ["Lasting passives", () => screens.metaTree(() => screens.home()), emberCount(game.metaTree().points())], ["Back", () => screens.title()]])),
      { onBack: () => screens.title(), focus: saved ? ".class[aria-pressed=true]" : ".entries button" });
    },
    outcome(victory, floorNumber, { reason, embers } = {}) {
      const [heading, text] = victory ? ["The vault is conquered", `You cleared ${floorNumber} floors and carried the embers home.`]
        : reason === "ended" ? ["You turned back", `You left the vault from floor ${floorNumber} ${embers ? `with ${emberCount(embers)}` : "without new embers"}.`]
          : ["You have fallen", `Your descent ended on floor ${floorNumber}. Your embers remain.`];
      open(side("outcome", heading, el("p", {}, text),
        returned(),
        entries([["Continue", () => screens.home()], ["Lasting passives", () => { game.showScene(); screens.metaTree(() => screens.home()); }]])));
    },
    metaTree(leave) {
      const view = createTreeView({ ...game.metaTree(), title: "Lasting passives", unit: "ember", units: "embers", close: leave, closeLabel: "Back" });
      open(view.element, { onBack: leave, scene: false, focus: null });
      view.focus();
    },
    runTree() {
      const leave = () => { close(); game.leaveTree(); };
      const view = createTreeView({ ...game.runTree(), title: "Passives", unit: "point", units: "points", close: leave });
      open(view.element, { onBack: leave, scene: false, focus: null });
      view.focus();
    },
  };
  return screens;
}

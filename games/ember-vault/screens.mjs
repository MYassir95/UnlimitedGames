import { el, fill } from "./dom.mjs";
import { describeEffects } from "./meta-tree.mjs";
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
    // Only the focused entry is marked, and the mouse moves the focus. A screen that opens under a still mouse keeps its own choice.
    for (const item of items) item.addEventListener("pointermove", () => { if (document.activeElement !== item) item.focus({ preventScroll: true }); });
    return el("nav", { class: "entries", onkeydown: walk(items) }, ...items);
  }
  /** Lets the up and down arrows go through a list of buttons. */
  const walk = (items) => (event) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key], at = items.indexOf(document.activeElement);
    if (!step || at < 0) return;
    event.preventDefault();
    items[(at + step + items.length) % items.length].focus();
  };
  /** A few facts, one to a line. A row is a name, what it is and how it is meant. */
  const ledger = (rows) => el("dl", { class: "ledger" }, ...rows.flatMap(([name, value, look = ""]) => [el("dt", {}, name), el("dd", { class: look }, value)]));
  /** How a class compares with the others, as bars. */
  const strengths = (hero) => el("dl", { class: "strengths" }, ...[["Health", "health"], ["Damage", "damage"], ["Reach", "range"], ["Speed", "speed"]].flatMap(([name, key]) => {
    const bar = el("i");
    bar.style.setProperty("--fill", hero[key] / Math.max(...classes.map((entry) => entry[key])));
    return [el("dt", {}, name), el("dd", {}, bar, el("span", {}, String(hero[key])))];
  }));

  const side = (name, heading, ...children) => fill(el("section", { class: `side-screen ${name}` }), el("h2", {}, heading), ...children);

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
    const refill = () => list.replaceChildren(...layouts[preferences.controls].list.flatMap(([keys, action]) => [el("dt", {}, keys), el("dd", {}, action)]));
    refill();
    return { list, fill: refill };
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
    settings(leave = () => screens.title()) {
      open(side("", "Settings", settings(), entries([["Back", leave]])), { onBack: leave });
    },
    pause() {
      const { classId, level, floor } = game.currentRun() ?? {};
      open(side("", "Paused", classId && el("p", { class: "standing" }, `${className(classId)}, level ${level}, on floor ${floor}`),
        entries([["Resume", close], ["Settings", () => screens.settings(() => screens.pause())], ["Save and leave", game.leaveRun, "Continue from here later"], ["End this descent", () => screens.confirmEnd()]]),
        controlsList().list, el("p", { class: "version" }, version)), { onBack: close });
    },
    confirmEnd() {
      const { classId, level, floor, items, gold, embers } = game.currentRun(), leave = () => screens.pause();
      open(side("confirm", "End this descent?", el("p", { class: "warning" }, `Floor ${floor} cannot be continued afterwards.`),
        ledger([["You lose", [`Your level ${level} ${className(classId)}`, items && (items === 1 ? "1 item" : `${items} items`), gold && `${gold} gold`].filter(Boolean).join(", ")],
          ["You keep", embers ? emberCount(embers) : "No embers: you have not defeated a guardian", embers ? "good" : ""]]),
        entries([["Go back", leave], ["End it for good", game.endRun]])), { onBack: leave });
    },
    home() {
      const saved = game.savedRun(), hero = classes.find(({ id }) => id === preferences.classId);
      game.showScene();
      const list = classes.map((entry, index) => button("", () => {
        Object.assign(preferences, { classId: entry.id, subclass: entry.id === preferences.classId && preferences.subclass });
        game.save();
        screens.home();
        overlay.querySelectorAll(".class")[index].focus();
      }, { class: "class", "aria-pressed": String(entry === hero) }));
      classes.forEach((entry, i) => list[i].append(el("b", {}, entry.name), el("span", {}, CLASS_LINES[entry.id] ?? "")));
      const kept = (key, label, options) => choice(label, options, () => preferences[key] || options[0][0], (value) => { preferences[key] = value; game.save(); });
      const locked = (label, text) => el("div", { class: "setting locked" }, el("span", {}, label), el("p", {}, text));
      open(side("home", "Who goes down?", el("div", { class: "classes", onkeydown: walk(list) }, ...list), strengths(hero),
        el("div", { class: "extras" },
          game.isUnlocked(`subclass:${hero.id}`) ? kept("subclass", "Subclass", [[false, "None"], [true, `${hero.subclass}, ${describeEffects(hero.subclassBonus)}`]]) : locked("Subclass", `Defeat the first guardian as ${hero.name}.`),
          game.isUnlocked("relic:ember") ? kept("relic", "Relic", [["", "None"], ["relic:ember", "Ember Sigil, +8 damage"]]) : locked("Relic", "May be found by finishing a descent.")),
        saved && el("p", { class: "warning" }, `Your ${className(saved.classId)}'s descent on floor ${saved.floor} will be lost. ${earlyPay(saved)}`),
        entries([[saved ? "Abandon it and begin" : "Begin the descent", game.startRun, `${game.floors()} floors open`],
          ["Lasting passives", () => screens.metaTree(() => screens.home()), emberCount(game.metaTree().points())], ["Back", () => screens.title()]])),
      { onBack: () => screens.title(), focus: saved ? ".class[aria-pressed=true]" : ".entries button" });
    },
    outcome(victory, floorNumber, { reason, embers = 0, classId, level } = {}) {
      const [look, heading, text] = victory ? ["victory", "The last guardian has fallen", "You climb back into the light."]
        : reason === "ended" ? ["ended", "You turned back", "The way down stays open."]
          : ["death", "You have fallen", "The deep keeps what you carried."];
      open(el("section", { class: `outcome-screen ${look}` }, el("h2", {}, heading), el("p", { class: "outcome-line" }, text),
        ledger([["Hero", `${className(classId)}, level ${level}`], [victory ? "Floors cleared" : "Floor reached", String(floorNumber)], ["Brought home", embers ? emberCount(embers) : "No embers", embers ? "good" : ""]]),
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
      const view = createTreeView({ ...game.runTree(), title: "Passives of this descent", unit: "point", units: "points", close: leave });
      open(view.element, { onBack: leave, scene: false, focus: null });
      view.focus();
    },
  };
  return screens;
}

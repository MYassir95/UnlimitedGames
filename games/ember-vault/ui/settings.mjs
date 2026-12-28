import { LAYOUTS, layoutOf } from "../controls.mjs";
import { button, el, openScreen } from "./elements.mjs";
import { onDevice, prompt, promptText, usingPad } from "./prompts.mjs";

const PAD_LIST = [["move", "Move"], ["aim", "Aim. Left alone, the hero faces where it walks"], ["attack", "Attack; hold to keep attacking"], ["skill1", "First skill"], ["skill2", "Second skill"],
  ["ultimate", "Ultimate, at full Focus"], ["dodge", "Dodge"], ["interact", "Open what is near, or enter the portal"], ["tree", "Passive tree"], ["menu", "Menu"]];

/** Applies saved preferences at the start and holds the one settings screen, which the title and the pause menu share. */
export function createSettings({ session, controls, presentation, version }) {
  const { preferences, saveMeta } = session;
  const { audio } = presentation;

  function setQuality(high) {
    preferences.highEffects = high;
    presentation.setQuality(high);
    document.body.classList.toggle("low-effects", !high);
  }
  function setControls(layout) {
    preferences.controls = layoutOf(layout);
    controls.setLayout(preferences.controls);
  }
  setQuality(preferences.highEffects !== false);
  setControls(preferences.controls);
  audio.apply(preferences);

  /** One choice out of a few. Every option is a button that says whether it is the chosen one. */
  function choice(label, options, current, choose) {
    const buttons = options.map(([value, name]) => button(name, () => {
      choose(value);
      saveMeta();
      mark();
    }, { class: "option", key: `${label}:${name}` }));
    const mark = () => buttons.forEach((element, index) => element.setAttribute("aria-pressed", String(options[index][0] === current())));
    mark();
    return el("div", { class: "setting", role: "group", "aria-label": label }, el("span", { class: "setting-name", "aria-hidden": "true" }, label), el("div", { class: "options" }, buttons));
  }

  function volume(label, key) {
    const amount = el("output", {}), slider = el("input", { type: "range", min: 0, max: 100, step: 5, value: Math.round(preferences[key] * 100), "aria-label": `${label} volume`, data: { key } });
    const show = () => { amount.textContent = `${slider.value}%`; slider.style.setProperty("--fill", `${slider.value}%`); };
    slider.addEventListener("input", () => {
      preferences[key] = slider.valueAsNumber / 100;
      audio.apply(preferences);
      show();
    });
    slider.addEventListener("change", saveMeta);
    show();
    return el("div", { class: "setting" }, el("span", { class: "setting-name", "aria-hidden": "true" }, label), el("div", { class: "volume" }, slider, amount));
  }

  function controlsList() {
    const rows = usingPad() ? PAD_LIST.map(([action, text]) => [prompt(action), text])
      : LAYOUTS[preferences.controls].list.map(([keys, text]) => [keys, text]);
    return el("dl", { class: "controls" }, rows.map(([keys, text]) => el("div", {}, el("dt", {}, keys), el("dd", {}, text))));
  }

  /** `back` returns to wherever the screen was opened from. */
  function show(back) {
    let list = controlsList();
    const redraw = () => { const next = controlsList(); list.replaceWith(next); list = next; };
    refreshList = () => { if (list.isConnected) redraw(); };
    openScreen("settings", { label: "Settings", back, class: "settings-screen veiled" },
      el("header", { class: "bar" }, el("h2", { class: "metal" }, "Settings"), button("Back", back, { class: "quiet", data: { start: "" } }, prompt("back"), "Back")),
      el("div", { class: "settings-body" },
        el("div", { class: "settings-group slab" },
          el("h3", {}, "Sound"), volume("Music", "musicVolume"), volume("Effects", "effectsVolume"),
          choice("Sound", [[false, "On"], [true, "Mute all sound"]], () => preferences.muted, (muted) => { preferences.muted = muted; audio.apply(preferences); }),
          el("h3", {}, "Picture"),
          choice("Quality", [[true, "High quality"], [false, "Low quality"]], () => preferences.highEffects, setQuality),
          el("p", { class: "aside" }, "Low quality turns off shadows, bloom and debris, for modest laptops."),
          el("p", { class: "version" }, `Version ${version}`)),
        el("div", { class: "settings-group slab" },
          el("h3", {}, "Controls"),
          choice("Movement", Object.entries(LAYOUTS).map(([id, { label }]) => [id, label]), () => preferences.controls, (id) => { setControls(id); redraw(); }),
          list)));
  }
  let refreshList = () => {};
  onDevice(() => refreshList());

  /** The first lesson, shown until it is dismissed or the player has dodged once. */
  function hintLine() {
    if (usingPad()) return [["move", "move"], ["attack", "attack"], ["dodge", "dodge"]].flatMap(([action, text]) => [el("span", {}, prompt(action), ` ${text}`)]);
    const attack = preferences.controls === "click" ? ["Click", "move or attack"] : ["Click", "attack"];
    const move = preferences.controls === "click" ? ["Shift + click", "attack on the spot"] : ["W A S D", "move"];
    return [move, attack, [promptText("dodge"), "dodge"]].map(([keys, text]) => el("span", {}, el("kbd", { class: "prompt", data: { shape: "key" } }, keys), ` ${text}`));
  }

  return { show, hintLine };
}

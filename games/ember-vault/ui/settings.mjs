import { LAYOUTS, layoutOf } from "../controls.mjs";
import { applyComfort, still, TEXT_SIZES, watchComfort } from "./comfort.mjs";
import { button, el, openScreen } from "./elements.mjs";
import { onDevice, prompt, usingPad } from "./prompts.mjs";

const PAD_LIST = [["move", "Move"], ["aim", "Aim. Left alone, the hero faces where it walks"], ["attack", "Attack; hold to keep attacking"], ["skill1", "First skill"], ["skill2", "Second skill"],
  ["ultimate", "Ultimate, at full Focus"], ["dodge", "Dodge"], ["block", "Your class's own move: shield, Rift Step or Fan of Arrows"], ["interact", "Open what is near, or enter the portal"], ["tree", "Passive tree"], ["menu", "Menu"]];

/** Applies saved preferences at the start and holds the one settings screen, which the title and the pause menu share. */
export function createSettings({ session, controls, presentation, lessons, version }) {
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
  /** Takes low quality for a machine that crawls, unless the player has chosen one. Returns whether it did. */
  function ease() {
    if (preferences.qualityChosen || !presentation.overwhelmed) return false;
    setQuality(false);
    saveMeta();
    return true;
  }
  setQuality(preferences.highEffects !== false);
  applyComfort(preferences);
  watchComfort(preferences);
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
    // The short ones at the end share lines, so the list fits a small window.
    const last = rows.findLastIndex(([keys, text]) => (keys.length ?? 4) + text.length > 24);
    return el("dl", { class: "controls" }, rows.map(([keys, text], index) => el("div", { class: index > last ? "short" : "" }, el("dt", {}, keys), el("dd", {}, text))));
  }

  /** `back` returns to wherever the screen was opened from. */
  function show(back) {
    let list = controlsList();
    const redraw = () => { const next = controlsList(); list.replaceWith(next); list = next; };
    refreshList = () => { if (list.isConnected) redraw(); };
    openScreen("settings", { label: "Settings", back, class: "settings-screen veiled" },
      el("header", { class: "bar" }, el("h2", { class: "metal" }, "Settings"), el("small", { class: "version" }, `Version ${version}`), button("Back", back, { class: "quiet", data: { start: "" } }, prompt("back"), "Back")),
      el("div", { class: "settings-body" },
        el("div", { class: "settings-group slab" },
          el("h3", {}, "Sound"), volume("Music", "musicVolume"), volume("Effects", "effectsVolume"),
          choice("Sound", [[false, "On"], [true, "Mute all sound"]], () => preferences.muted, (muted) => { preferences.muted = muted; audio.apply(preferences); }),
          el("h3", {}, "Picture"),
          choice("Quality", [[true, "High quality"], [false, "Low quality"]], () => preferences.highEffects, (high) => { preferences.qualityChosen = true; setQuality(high); }),
          el("p", { class: "aside" }, "Low quality is for modest laptops."),
          choice("Camera", [[1, "Full shake"], [0.4, "Soft shake"], [0, "Still"]], () => preferences.shake ?? 1, (shake) => { preferences.shake = shake; }),
          choice("Damage", [[true, "Show numbers"], [false, "Hide"]], () => preferences.numbers !== false, (numbers) => { preferences.numbers = numbers; }),
          el("h3", {}, "Comfort"),
          choice("Text", TEXT_SIZES, () => preferences.textSize ?? 1, (size) => { preferences.textSize = size; applyComfort(preferences); }),
          choice("Motion", [[false, "Full"], [true, "Reduced"]], still, (reduced) => { preferences.still = reduced; applyComfort(preferences); }),
          el("h3", {}, "Challenge"),
          choice("Blows", [[false, "As intended"], [true, "Softened"]], () => Boolean(preferences.softened), session.soften),
          el("p", { class: "aside" }, "Softened blows cost half the health.")),
        el("div", { class: "settings-group slab" },
          el("h3", {}, "Controls"),
          choice("Movement", Object.entries(LAYOUTS).map(([id, { label }]) => [id, label]), () => preferences.controls, (id) => { setControls(id); redraw(); }),
          choice("Hints", [[true, "Show each once"], [false, "Off"]], () => preferences.hints !== false, lessons.set),
          list)));
  }
  let refreshList = () => {};
  onDevice(() => refreshList());

  return { show, ease };
}

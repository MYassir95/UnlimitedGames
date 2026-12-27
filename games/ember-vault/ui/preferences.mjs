import { LAYOUTS, layoutOf } from "../controls.mjs";
import { button, overlay } from "./elements.mjs";

export function createPreferences({ session, controls, presentation }) {
  const { preferences, saveMeta } = session;
  const { audio } = presentation;
  const hint = document.querySelector("#hint");

  function setQuality(high) {
    preferences.highEffects = high;
    presentation.setQuality(high);
    document.body.classList.toggle("low-effects", !high);
  }

  function setControls(layout) {
    preferences.controls = layoutOf(layout);
    controls.setLayout(preferences.controls);
    const list = overlay.querySelector(".controls");
    if (list) fillControls(list);
    hint.querySelector("p").replaceChildren(...LAYOUTS[preferences.controls].hint.flatMap(([key, action], index) => {
      const name = document.createElement("b");
      name.textContent = key;
      return [index ? " · " : "", name, ` ${action}`];
    }));
  }
  setQuality(preferences.highEffects !== false);
  setControls(preferences.controls);
  audio.apply(preferences);

  function qualityChoice(parent) {
    const row = document.createElement("div");
    row.className = "row quality";
    const buttons = [["High", true], ["Low", false]].map(([label, high]) => button(row, `${label} quality`, () => {
      setQuality(high);
      saveMeta();
      mark();
    }));
    const mark = () => buttons.forEach((element, index) => element.setAttribute("aria-pressed", String((index === 0) === preferences.highEffects)));
    mark();
    parent.append(row);
  }

  function controlsChoice(parent) {
    const row = document.createElement("div");
    row.className = "row layouts";
    const buttons = Object.entries(LAYOUTS).map(([id, { label }]) => [id, button(row, label, () => {
      setControls(id);
      saveMeta();
      mark();
    })]);
    const mark = () => buttons.forEach(([id, element]) => element.setAttribute("aria-pressed", String(id === preferences.controls)));
    mark();
    parent.append(row);
  }

  function soundChoice(parent) {
    const group = document.createElement("div");
    group.className = "sound";
    for (const [label, key] of [["Music", "musicVolume"], ["Effects", "effectsVolume"]]) {
      const row = document.createElement("label"), name = document.createElement("span"), slider = document.createElement("input");
      name.textContent = label;
      Object.assign(slider, { type: "range", min: 0, max: 100, step: 5, value: Math.round(preferences[key] * 100) });
      slider.addEventListener("input", () => {
        preferences[key] = slider.valueAsNumber / 100;
        audio.apply(preferences);
      });
      slider.addEventListener("change", saveMeta);
      row.append(name, slider);
      group.append(row);
    }
    const mute = button(group, "Mute all sound", () => {
      preferences.muted = !preferences.muted;
      audio.apply(preferences);
      saveMeta();
      mark();
    });
    const mark = () => mute.setAttribute("aria-pressed", String(preferences.muted));
    mark();
    parent.append(group);
  }

  function fillControls(list) {
    list.replaceChildren(...LAYOUTS[preferences.controls].list.flatMap(([keys, action]) => {
      const term = document.createElement("dt"), detail = document.createElement("dd");
      term.textContent = keys;
      detail.textContent = action;
      return [term, detail];
    }));
  }

  function controlsList(parent) {
    const list = document.createElement("dl");
    list.className = "controls";
    fillControls(list);
    parent.append(list);
  }

  function showHint() {
    hint.hidden = Boolean(preferences.dodgeHintSeen);
  }
  hint.querySelector("button").addEventListener("click", () => {
    preferences.dodgeHintSeen = true;
    hint.hidden = true;
    saveMeta();
  });

  function choices(section) {
    controlsChoice(section);
    qualityChoice(section);
    soundChoice(section);
  }

  return { choices, controlsList, showHint };
}

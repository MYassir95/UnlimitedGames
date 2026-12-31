import { el } from "./elements.mjs";

/**
 * Key and button names beside actions. They follow whatever the player used last: keyboard and mouse, or a controller
 * in its maker's own lettering. `prompt("dodge")` returns an element that keeps itself up to date.
 */
const KEY_NAMES = { " ": "Space", ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→" };
/** Actions of the menus. The game's own come from the bindings in controls.mjs. */
const MENU_KEYS = { confirm: "Enter", back: "Esc", menu: "Esc", move: "W A S D", aim: "Mouse", browse: "Arrows" };
const XBOX = { attack: "RT", dodge: "A", block: "LT", skill1: "LB", skill2: "RB", ultimate: "Y", interact: "X", tree: "View", menu: "Menu", confirm: "A", back: "B", move: "L", aim: "R", browse: "L", previous: "LB", next: "RB" };
const PLAYSTATION = { ...XBOX, attack: "R2", dodge: "Cross", block: "L2", skill1: "L1", skill2: "R1", ultimate: "Triangle", interact: "Square", tree: "Create", menu: "Options", confirm: "Cross", back: "Circle", previous: "L1", next: "R1" };
const FACES = {
  Cross: "M5 5L15 15M15 5L5 15", Circle: "M10 4A6 6 0 1 0 10 16A6 6 0 1 0 10 4Z", Square: "M5 5H15V15H5Z", Triangle: "M10 4L16.5 15H3.5Z",
};
/** A mouse with one button pressed, for what a button does better than its key. */
const MOUSE = { block: ["Right mouse button", "M11 2.4C14.4 2.6 16.4 4.8 16.4 8V9H11Z"] };

/** What the right button does depends on the class, but it is one action. */
const SAME = { secondary: "block" };
const nameOf = (action) => SAME[action] ?? action;

let device = "keys", names = XBOX, bindings = {};
const listeners = new Set();

export const usingPad = () => device === "pad";
export const padNames = (id = "") => /dual(sense|shock)|playstation|054c/i.test(id) ? PLAYSTATION : XBOX;

export function promptText(asked, on = device) {
  const action = nameOf(asked);
  if (on === "pad") return names[action] ?? "";
  const key = bindings[action]?.find((entry) => typeof entry === "string");
  return key ? KEY_NAMES[key] ?? key.toUpperCase() : MENU_KEYS[action] ?? "";
}

function draw(element) {
  const text = promptText(element.dataset.action), face = usingPad() && FACES[text];
  const button = !usingPad() && MOUSE[nameOf(element.dataset.action)];
  element.dataset.shape = button ? "mouse" : !usingPad() ? "key" : face || /^[ABXY]$/.test(text) ? "face" : /^[LR]$/.test(text) ? "stick" : "pad";
  element.hidden = !text;
  if (button) {
    element.innerHTML = `<svg viewBox="0 0 20 20" role="img" aria-label="${button[0]}"><path d="M10 1.6C6 1.6 3.4 4.2 3.4 8V12C3.4 15.8 6 18.4 10 18.4C14 18.4 16.6 15.8 16.6 12V8C16.6 4.2 14 1.6 10 1.6ZM3.4 9H16.6M10 1.6V9" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="${button[1]}" fill="currentColor"/></svg>`;
  } else if (face) {
    element.innerHTML = `<svg viewBox="0 0 20 20" role="img" aria-label="${text}"><path d="${face}" fill="none" stroke="currentColor" stroke-width="2.4"/></svg>`;
  } else element.textContent = text;
}

export function prompt(action) {
  const element = el("kbd", { class: "prompt", data: { action } });
  draw(element);
  return element;
}

function redraw() {
  document.body.dataset.device = device;
  for (const element of document.querySelectorAll(".prompt[data-action]")) draw(element);
  for (const listener of listeners) listener(device);
}

export function setPromptBindings(next) {
  bindings = next;
  redraw();
}

export const onDevice = (listener) => { listeners.add(listener); };

export function useDevice(next, id = "") {
  const lettering = next === "pad" ? padNames(id) : names;
  if (next === device && lettering === names) return;
  device = next;
  names = lettering;
  redraw();
}

/** The mouse has to move on purpose: a controller laid on a desk must not flicker the prompts. */
export function watchKeyboard(target) {
  let travelled = 0;
  target.addEventListener("keydown", () => useDevice("keys"), { capture: true });
  target.addEventListener("pointerdown", () => useDevice("keys"), { capture: true });
  target.addEventListener("pointermove", ({ movementX = 0, movementY = 0 }) => {
    if (device === "keys") { travelled = 0; return; }
    travelled += Math.abs(movementX) + Math.abs(movementY);
    if (travelled > 24) { travelled = 0; useDevice("keys"); }
  }, { capture: true, passive: true });
}

import { split } from "./words.mjs";

export const overlay = globalThis.document?.querySelector("#overlay");
export const hud = globalThis.document?.querySelector("#hud");

/**
 * Builds one element. `on` holds listeners, `data` the dataset and `style` custom properties; other keys become
 * attributes, with false and null left out. Strings in `children` are text, never markup.
 */
export function el(tag, { class: className, on = {}, data = {}, style = {}, ...attributes } = {}, ...children) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  for (const [name, value] of Object.entries(attributes)) if (value !== false && value != null) element.setAttribute(name, value === true ? "" : value);
  for (const [name, value] of Object.entries(style)) element.style.setProperty(name, value);
  Object.assign(element.dataset, data);
  for (const [type, listener] of Object.entries(on)) element.addEventListener(type, listener);
  element.append(...children.flat().filter((child) => child !== null && child !== undefined && child !== false));
  return element;
}

/** A sentence whose numbers stand out, because they are what a choice is weighed by. */
export const worded = (text) => split(text).map((part, index) => (index % 2 ? el("span", { class: "figure" }, part) : part));

/**
 * `key` names a control across redraws of the same screen, so focus can return to it. A key or button shown inside is
 * a hint for the eye and no part of the control's name.
 */
export function button(label, action, { key, ...options } = {}, ...children) {
  const element = el("button", { type: "button", ...options, data: { key: key ?? label, ...options.data }, on: { click: action, ...options.on } }, ...(children.length ? children : [label]));
  for (const hint of element.querySelectorAll(".prompt")) hint.setAttribute("aria-hidden", "true");
  return element;
}

/* Each of these writes only when its value changes, so a quiet step costs the browser no style or layout work. */
export function textOf(node) {
  let last;
  return (value) => { if (value !== last) node.textContent = last = value; };
}
export function variableOf(node, name) {
  let last;
  return (value) => { if (value !== last) node.style.setProperty(name, last = value); };
}
export function attributeOf(node, name) {
  let last;
  return (value) => {
    if (value === last) return;
    last = value;
    if (value === null || value === false) node.removeAttribute(name);
    else node.setAttribute(name, value === true ? "" : value);
  };
}

let current = {};
/** Where each screen was left, so stepping back into it finds the same place. A return to the game forgets it. */
const left = new Map();
/** The open screen's `root`, `back` and `pad`; empty while the game runs. */
export const currentScreen = () => current;

/** Back to the game: nothing covers it and nothing outside it holds the keyboard. */
export function resume() {
  current = {};
  left.clear();
  overlay.replaceChildren();
  overlay.dataset.screen = "play";
  hud.hidden = false;
  hud.inert = false;
  delete hud.dataset.under;
}

/**
 * Puts a screen over the game. Drawing the same screen again, or coming back to it, keeps focus on the control with
 * the same key.
 * `focus` names another control. `back` is what Escape and the controller's back button do, and `pad` receives the
 * controller's right stick and triggers.
 */
export function openScreen(name, { label, back = null, pad = null, focus = null, class: className = "" }, ...children) {
  const again = overlay.dataset.screen === name, held = document.activeElement?.dataset?.key;
  if (!again && held) left.set(overlay.dataset.screen, held);
  const key = focus ?? (again ? held : left.get(name));
  const root = el("section", { class: `screen ${className}`, role: "dialog", "aria-modal": "true", "aria-label": label }, ...children);
  root.classList.toggle("again", again);
  overlay.dataset.screen = name;
  overlay.replaceChildren(root);
  hud.inert = true;
  hud.dataset.under = name;
  current = { root, back, pad };
  focusScreen(key);
  return root;
}

/** Puts focus somewhere on the player's behalf. The interface makes no sound for it. */
export function placeFocus(element) {
  overlay.dataset.placing = "";
  element?.focus({ preventScroll: true });
  delete overlay.dataset.placing;
}

/** Focus goes to the wanted control, else the one the screen starts on, else the first there is. */
export function focusScreen(key = null) {
  const { root } = current;
  if (!root?.isConnected) return;
  const wanted = key && [...root.querySelectorAll("[data-key]")].find((element) => element.dataset.key === key && !element.disabled);
  placeFocus(wanted || root.querySelector("[data-start]:not(:disabled)") || root.querySelector("button:not(:disabled), input, [tabindex='0']"));
}

export function showFailure(text) {
  openScreen("error", { label: "The vault cannot open", class: "notice-screen" }, el("h2", { class: "metal cold" }, "The vault cannot open"), el("p", { role: "alert" }, text));
}

export function showTaken() {
  openScreen("taken", { label: "The vault is open in another tab", class: "notice-screen" }, el("h2", { class: "metal cold" }, "The vault is open in another tab"),
    el("p", { role: "alert" }, "Your game goes on there. One tab plays at a time, so that neither undoes what the other has saved."),
    button("Play here instead", () => location.reload(), { class: "option", data: { start: "" } }));
}

/** Leave the current checkpoint in place on failure, both at startup and when crossing a portal. */
export async function waitForFiles(pending, fail = showFailure) {
  try {
    await pending;
    return true;
  } catch {
    fail("Some of the game's files did not load. Check your connection and reload the page.");
    return false;
  }
}

export function showLoading(title) {
  openScreen("loading", { label: title, class: "title-screen" }, el("h2", { class: "wordmark metal" }, title), el("span", { class: "rule left" }),
    el("div", { class: "loading" }, el("progress", { max: 1, value: 0, "aria-label": "Loading the vault" }), el("p", {}, "Loading the vault…")));
}

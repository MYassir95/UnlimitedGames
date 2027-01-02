import { currentScreen, focusScreen, overlay } from "./elements.mjs";

const AHEAD = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };
const CONTROLS = "button:not(:disabled), input:not(:disabled), [tabindex='0']";
const ARROWS = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down" };

/**
 * The index of the rectangle a direction leads to, or -1. Straight ahead beats near but off to the side.
 * Rectangles have `left`, `top`, `right` and `bottom`.
 */
export function nextInDirection(from, rects, way) {
  const [dx, dy] = AHEAD[way], middle = ({ left, right, top, bottom }) => [(left + right) / 2, (top + bottom) / 2];
  const [x, y] = middle(from);
  let best = -1, least = Infinity;
  rects.forEach((rect, index) => {
    const [cx, cy] = middle(rect);
    const forward = (cx - x) * dx + (cy - y) * dy;
    if (forward < 4) return;
    // Overlapping spans count as straight ahead, however long the row is.
    const gap = dx ? Math.max(0, rect.top - from.bottom, from.top - rect.bottom) : Math.max(0, rect.left - from.right, from.left - rect.right);
    const drift = dx ? Math.abs(cy - y) : Math.abs(cx - x);
    const cost = forward + gap * 3 + drift * 0.35;
    if (cost < least) { least = cost; best = index; }
  });
  return best;
}

const focused = () => overlay.contains(document.activeElement) && document.activeElement !== overlay ? document.activeElement : null;

function nudge(slider, way) {
  slider[way === "right" ? "stepUp" : "stepDown"]();
  for (const type of ["input", "change"]) slider.dispatchEvent(new Event(type, { bubbles: true }));
}

const reachable = (root) => [...root.querySelectorAll(CONTROLS)].filter((element) => element.tabIndex >= 0 && element.checkVisibility({ visibilityProperty: true }));

/** Moves focus one control over. A screen may take the direction itself, as the trees do. */
export function moveFocus(way) {
  const { root } = currentScreen(), from = focused();
  if (!root) return;
  if (!from) { focusScreen(); return; }
  if (from.type === "range" && (way === "left" || way === "right")) { nudge(from, way); return; }
  const event = new CustomEvent("browse", { detail: way, bubbles: true, cancelable: true });
  if (!from.dispatchEvent(event)) return;
  const others = reachable(root).filter((element) => element !== from);
  const next = others[nextInDirection(from.getBoundingClientRect(), others.map((element) => element.getBoundingClientRect()), way)];
  next?.focus();
  next?.scrollIntoView({ block: "nearest" });
}

/** What a controller does in menus, on the same elements the keyboard and mouse use. */
export const menuActions = {
  move: moveFocus,
  confirm() {
    const element = focused();
    if (element) element.click();
    else focusScreen();
  },
  back() { currentScreen().back?.(); },
  /** The button that opened the passive tree closes it. */
  tree() { if (overlay.dataset.screen === "passives") currentScreen().back?.(); },
  cycle(step) { overlay.dispatchEvent(new CustomEvent("cycle", { detail: step })); },
  sticks(state) { currentScreen().pad?.(state); },
};

/** Tab goes round the open screen and never out of it. */
function moveTab(step) {
  const stops = reachable(currentScreen().root), index = stops.indexOf(focused());
  if (index < 0) focusScreen();
  else stops[(index + step + stops.length) % stops.length].focus();
}

/**
 * Arrow keys walk the menus and Tab circles them. The template's input module cancels arrows and Space for the game, which would also stop sliders and buttons, so
 * while a screen is open those keys end here.
 */
export function watchMenuKeys(target) {
  target.addEventListener("keydown", (event) => {
    if (!currentScreen().root || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key.toLowerCase() === "i" && currentScreen().root.parentElement?.dataset.screen === "inventory") {
      event.stopImmediatePropagation();
      if (!event.repeat) currentScreen().back?.();
      return;
    }
    const way = ARROWS[event.key];
    if (way || event.key === " ") event.stopImmediatePropagation();
    // In a text field these two move through what was typed.
    if (focused()?.type === "search" && (way === "left" || way === "right")) return;
    if (way || event.key === "Tab" || !focused() && ["Enter", " "].includes(event.key)) event.preventDefault();
    if (way) moveFocus(way);
    else if (event.key === "Tab") moveTab(event.shiftKey ? -1 : 1);
    else if (!focused()) focusScreen();
  }, { capture: true });
  // Pressing beside the controls would drop focus, and with it the place in the menu.
  overlay.addEventListener("mousedown", (event) => { if (!event.target.closest(CONTROLS)) event.preventDefault(); });
}

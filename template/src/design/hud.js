function setText(element, selector, value) {
  const node = element.querySelector(selector);
  if (node) node.textContent = value;
}

function setOptionalText(element, selector, value, format = (item) => String(item)) {
  const node = element.querySelector(selector);
  if (!node) return;
  const visible = value !== null && value !== undefined;
  node.hidden = !visible;
  node.setAttribute?.("aria-hidden", String(!visible));
  if (visible) node.textContent = format(value);
}

function assertNonNegativeNumber(value, label) {
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError(`${label} must be a finite non-negative number`);
  }
}

export function formatTimer(seconds) {
  assertNonNegativeNumber(seconds, "Timer");
  const totalSeconds = Math.ceil(seconds);
  const minutes = Math.floor(totalSeconds / 60);
  const remainder = String(totalSeconds % 60).padStart(2, "0");
  return `${minutes}:${remainder}`;
}

export function updateHud(element, {
  score = 0,
  title = "Find the target",
  health = null,
  lives = null,
  timer = null,
  message = null,
  overlay = null,
} = {}) {
  if (!element) return;
  setText(element, "#game-title", title);
  setText(element, "#score", `Score: ${score}`);
  setOptionalText(element, "#health", health, (value) => `Health: ${value}`);
  setOptionalText(element, "#lives", lives, (value) => `Lives: ${value}`);
  setOptionalText(element, "#timer", timer, (value) => `Time: ${formatTimer(value)}`);
  setOptionalText(element, "#message", message);
  setOptionalText(element, "#overlay", overlay);
}

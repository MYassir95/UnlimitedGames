/** How long a number stands near where it appeared, in milliseconds. After that it has risen out of the way. */
const STANDS = 300;
const PLACES = [[0, 0], [1, 0], [-1, 0], [0, -1], [1, -1], [-1, -1], [2, 0], [-2, 0], [2, -1], [-2, -1]];
let standing = [];

/** The nearest place for a number where it covers none of the `others`. All are `{ x, y, width, height }` from their middle. */
export function clearPlace(number, others) {
  const places = PLACES.map(([aside, up]) => ({ ...number, aside, x: number.x + aside * number.width, y: number.y + up * number.height }));
  return places.find((place) => !others.some((other) => Math.abs(place.x - other.x) < (place.width + other.width) / 2 - 1
    && Math.abs(place.y - other.y) < (place.height + other.height) / 2 - 1)) ?? places[0];
}

/**
 * `kind` is who was hurt and how: `dealt`, `heavy` for a great or last blow, `lasting` for damage over time, `taken` by
 * the hero, `blocked` for none at all and `healed` for a foe that recovers. `text` stands in for the amount.
 */
export function showDamageNumber({ camera, view, target, amount, kind = "dealt", text = String(Math.ceil(amount)) }) {
  const numbers = document.querySelector("#numbers");
  if (!(view.size.width > 0 && view.size.height > 0)) return;
  const matrix = camera.getViewProjection(view.size.width / view.size.height);
  const x = target.x, y = target.boss ? 3 : 1.8, z = target.z;
  const w = matrix[3] * x + matrix[7] * y + matrix[11] * z + matrix[15];
  if (w <= 0) return;
  const element = document.createElement("span");
  element.className = `damage-number ${kind}`;
  element.textContent = text;
  numbers.append(element);
  // One blow can wound a whole crowd. Its numbers stand side by side and then drift apart, so each can be read.
  const now = performance.now();
  standing = standing.filter((other) => now - other.since < STANDS);
  const place = clearPlace({
    x: (1 + (matrix[0] * x + matrix[4] * y + matrix[8] * z + matrix[12]) / w) / 2 * view.size.width,
    y: (1 - (matrix[1] * x + matrix[5] * y + matrix[9] * z + matrix[13]) / w) / 2 * view.size.height,
    width: element.offsetWidth * 1.15, height: element.offsetHeight,
  }, standing);
  standing.push({ ...place, since: now });
  element.style.setProperty("--aside", `${place.aside ? Math.sign(place.aside) * (0.6 + Math.random()) : (Math.random() - 0.5) * 1.2}rem`);
  element.style.left = `${place.x / view.size.width * 100}%`;
  element.style.top = `${place.y / view.size.height * 100}%`;
  element.addEventListener("animationend", () => element.remove(), { once: true });
}

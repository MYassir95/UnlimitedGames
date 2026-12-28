/** `kind` is who was hurt and how: `dealt`, `heavy` for a great or last blow, `lasting` for damage over time, `taken` by the hero. */
export function showDamageNumber({ camera, view, target, amount, kind = "dealt" }) {
  const numbers = document.querySelector("#numbers");
  if (!(view.size.width > 0 && view.size.height > 0)) return;
  const matrix = camera.getViewProjection(view.size.width / view.size.height);
  const x = target.x, y = target.boss ? 3 : 1.8, z = target.z;
  const w = matrix[3] * x + matrix[7] * y + matrix[11] * z + matrix[15];
  if (w <= 0) return;
  const element = document.createElement("span");
  element.className = `damage-number ${kind}`;
  // Numbers fly apart, so quick blows can still be told from one another.
  element.style.setProperty("--aside", `${(Math.random() - 0.5) * 3.4}rem`);
  element.textContent = String(Math.ceil(amount));
  element.style.left = `${(1 + (matrix[0] * x + matrix[4] * y + matrix[8] * z + matrix[12]) / w) * 50}%`;
  element.style.top = `${(1 - (matrix[1] * x + matrix[5] * y + matrix[9] * z + matrix[13]) / w) * 50}%`;
  numbers.append(element);
  element.addEventListener("animationend", () => element.remove(), { once: true });
}

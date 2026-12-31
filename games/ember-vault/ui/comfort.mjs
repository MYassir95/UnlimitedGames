/** How the interface suits the player: the size of its words, and how much it moves. Both apply everywhere at once. */
export const TEXT_SIZES = [[1, "Normal"], [1.12, "Large"], [1.25, "Largest"]];

const system = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)");
let chosen = null;

/** True when nothing should move that doesn't have to: the player's own choice, or else what the system asks for. */
export const still = () => chosen ?? system?.matches ?? false;

export function applyComfort({ textSize = 1, still: choice = null }) {
  chosen = choice;
  const { documentElement: root } = document;
  root.style.setProperty("--size", String(TEXT_SIZES.some(([size]) => size === textSize) ? textSize : 1));
  root.classList.toggle("still", still());
}
/** The system's setting can change while the game is open. */
export const watchComfort = (preferences) => system?.addEventListener("change", () => applyComfort(preferences));

import { BOSSES } from "../data.mjs";
import { el, hud, showFailure } from "./elements.mjs";
import { placeName } from "./words.mjs";

/** Milliseconds the veil takes to close where nothing is at stake, as in a menu. */
const CLOSES = 240;
const afterFrames = (count, then) => requestAnimationFrame(() => (count > 1 ? afterFrames(count - 1, then) : then()));

/** The bars and the guardian's name of a staged moment. The page's `data-scene` lets the interface step back for it. */
export function createCinema({ bus, prepareFloor }) {
  let passing = false;
  const name = el("b", {}), title = el("small", {}), card = el("p", { class: "cinema-name" }, title, name);
  const root = el("div", { class: "cinema", "aria-live": "polite" }, el("i", {}), card, el("i", {})), ahead = el("b", { class: "metal" });
  const veil = el("div", { class: "cinema-veil" }, el("div", { class: "arrival" }, el("div", {}, ahead, el("span", { class: "rule" }), el("small", {}, "\u00a0"))));
  hud.after(root, veil);
  bus.on("vault:veil", ({ shut }) => { veil.classList.remove("passing"); veil.classList.add("nameless"); veil.classList.toggle("shut", shut); });
  bus.on("vault:scene", ({ name: scene, guardian, floor }) => {
    if (scene) document.body.dataset.scene = scene;
    else delete document.body.dataset.scene;
    if (!guardian) return;
    const called = BOSSES.find(({ id }) => id === guardian)?.name ?? "";
    name.textContent = scene === "triumph" ? `${called} has fallen` : called;
    title.textContent = scene === "phase" ? "Second phase" : scene === "triumph" ? "" : `Guardian of ${placeName(floor)}`;
  });

  return {
    /**
     * Goes to another place behind the closed veil, so nobody sees it being built, and opens on it slowly. `swift` closes
     * at once, for a step out of the running game. `floor` is named on it, just where the new floor's own title appears.
     * Presses that come while it is under way do nothing.
     */
    through(action, { swift = false, floor = null } = {}) {
      if (passing) return;
      passing = true;
      const go = async () => {
        try {
          if (floor) {
            try { await prepareFloor(floor); }
            catch { showFailure("The next floor could not load. Check your connection and reload to continue."); return; }
          }
          action();
        }
        finally { afterFrames(3, () => { passing = false; veil.classList.add("passing"); veil.classList.remove("shut", "swift"); }); }
      };
      ahead.textContent = floor ? placeName(floor) : "";
      veil.classList.toggle("nameless", !floor);
      veil.classList.toggle("swift", swift);
      veil.classList.add("shut");
      // Building a floor holds everything up for a moment, so what is on the veil has to be drawn before it begins.
      if (swift) afterFrames(2, go);
      else setTimeout(() => afterFrames(2, go), CLOSES);
    },
  };
}

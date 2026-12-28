import { BOSSES } from "../data.mjs";
import { el, hud } from "./elements.mjs";
import { placeName } from "./words.mjs";

/** The bars and the guardian's name of a staged moment. The page's `data-scene` lets the interface step back for it. */
export function createCinema({ bus }) {
  const name = el("b", {}), title = el("small", {}), card = el("p", { class: "cinema-name" }, title, name);
  const root = el("div", { class: "cinema", "aria-live": "polite" }, el("i", {}), card, el("i", {})), veil = el("div", { class: "cinema-veil" });
  hud.after(root, veil);
  bus.on("vault:veil", ({ shut }) => veil.classList.toggle("shut", shut));
  bus.on("vault:scene", ({ name: scene, guardian, floor }) => {
    if (scene) document.body.dataset.scene = scene;
    else delete document.body.dataset.scene;
    if (!guardian) return;
    const called = BOSSES.find(({ id }) => id === guardian)?.name ?? "";
    name.textContent = scene === "triumph" ? `${called} has fallen` : called;
    title.textContent = scene === "triumph" ? "" : `Guardian of ${placeName(floor)}`;
  });
}

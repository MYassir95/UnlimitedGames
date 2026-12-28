import { CLASSES } from "../data.mjs";
import { button, currentScreen, el, hud, openScreen, overlay, resume } from "./elements.mjs";
import { createCinema } from "./cinema.mjs";
import { createHud } from "./hud.mjs";
import { createOffers } from "./offers.mjs";
import { createOutcome } from "./outcome.mjs";
import { createPause } from "./pause.mjs";
import { createPreparation } from "./preparation.mjs";
import { onDevice, prompt } from "./prompts.mjs";
import { createSettings } from "./settings.mjs";
import { createTreeScreens } from "./trees.mjs";
import { placeName } from "./words.mjs";

/** Connects the screens to each other and to the session. Each one lives in its own file and knows only where "back" leads. */
export function createScreens({ session, controls, presentation, title, version }) {
  const { bus, preferences, saveMeta } = session;
  const hint = hud.querySelector("#hint");
  createCinema({ bus });
  const settings = createSettings({ session, controls, presentation, version });
  const trees = createTreeScreens({ session });
  const { unspent } = trees;
  const showMenu = () => { if (session.active && !currentScreen().root) showPause(); };
  const showPause = createPause({ session, showTree: () => trees.showRunTree(showPause), showSettings: settings.show, showTitle });
  const display = createHud({ session, camera: presentation.camera, showTree: () => trees.showRunTree(), showMenu, onReady: () => presentation.audio.play("levelup", { gain: 0.5, rate: 1.35 }) });
  const offers = createOffers({ session, taken: display.refresh });
  const preparation = createPreparation({ session, presentation, showTitle, showTree: () => trees.showMetaTree(preparation.show), unspent });
  const showHome = () => { hud.hidden = true; preparation.show(); };
  const outcome = createOutcome({ session, showHome, unspent, showTree: () => trees.showMetaTree(showHome) });
  overlay.addEventListener("cycle", ({ detail }) => { if (overlay.dataset.screen === "home") preparation.cycle(detail); });

  /** Giving up a run takes two separate presses: the second half of a double click and a held key do not count. */
  const giveUp = (sure) => button("Abandon descent", ({ detail }) => {
    if (detail > 1) return;
    if (sure) session.abandon();
    else showTitle({ sure: true });
  }, { class: "line", on: { keydown: (event) => { if (event.repeat) event.preventDefault(); } } },
  ...(sure ? [el("span", {}, "Abandon it for good?"), el("small", {}, "Everything it carries is lost. Press again.")] : ["Abandon descent"]));

  function showTitle({ sure = false } = {}) {
    hud.hidden = true;
    if (!session.active) presentation.showHero("title", preferences.classId);
    const run = session.active && { hero: CLASSES.find(({ id }) => id === session.state.data.classId), level: session.world.hero.level, floor: session.state.floor };
    const about = run && `${run.hero.name}, level ${run.level} · ${placeName(run.floor)}`;
    openScreen("title", { label: title, back: sure ? () => showTitle() : null, class: "title-screen" },
      el("h2", { class: "wordmark" }, title),
      el("nav", { class: "menu", "aria-label": title },
        run ? button("Continue descent", () => { resume(); display.returnToZone(); }, { class: "line", data: { start: "" }, "aria-label": `Continue descent: ${about}` }, el("span", {}, "Continue descent"), el("small", {}, about))
          : button("Enter the vault", showHome, { class: "line", data: { start: "" } }),
        run ? giveUp(sure) : null,
        button("Settings", () => settings.show(showTitle), { class: "line" })),
      el("p", { class: "foot-prompts", "aria-hidden": "true" }, prompt("browse"), " choose ", prompt("confirm"), " open"));
  }

  function interact(near) {
    if (near?.portal) session.nextFloor();
    else if (near) offers.open(near);
  }
  display.onInteract(interact);

  function dismissHint() {
    if (hint.hidden) return;
    preferences.dodgeHintSeen = true;
    hint.hidden = true;
    saveMeta();
  }
  const fillHint = () => hint.querySelector("p").replaceChildren(...settings.hintLine());
  hint.querySelector("button").addEventListener("click", dismissHint);
  onDevice(fillHint);

  bus.on("vault:zone:entered", () => {
    resume();
    fillHint();
    hint.hidden = Boolean(preferences.dodgeHintSeen);
    display.enterZone();
  });
  bus.on("vault:dodge:start", dismissHint);
  bus.on("vault:outcome", ({ victory, floor, abandoned }) => {
    hud.hidden = true;
    // A finished run found on loading has no scene to stand in. The title follows it anyway.
    if (session.world) outcome.show(victory, floor, abandoned);
  });

  return {
    showTitle,
    get screen() { return overlay.dataset.screen; },
    /** Escape and the controller's menu button: one step back from any screen, and the pause menu from the game. */
    toggleMenu() {
      const { root, back } = currentScreen();
      if (root) back?.();
      else showMenu();
    },
    update(dt) {
      display.update(dt);
      if (controls.pressed("tree")) trees.showRunTree();
      else if (controls.pressed("interact")) { display.refresh(); interact(display.near); }
    },
  };
}

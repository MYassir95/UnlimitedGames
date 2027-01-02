import { CLASSES } from "../data.mjs";
import { button, currentScreen, el, hud, openScreen, overlay, resume } from "./elements.mjs";
import { createCinema } from "./cinema.mjs";
import { underThreat } from "./director.mjs";
import { showInventory } from "./inventory.mjs";
import { createHud } from "./hud.mjs";
import { createLessons } from "./lessons.mjs";
import { createOffers } from "./offers.mjs";
import { createOutcome } from "./outcome.mjs";
import { createPause } from "./pause.mjs";
import { createSanctuary } from "./sanctuary.mjs";
import { createPreparation } from "./preparation.mjs";
import { prompt } from "./prompts.mjs";
import { createSettings } from "./settings.mjs";
import { createTreeScreens } from "./trees.mjs";
import { modeName, placeName } from "./words.mjs";

/** Seconds before a fight that was left goes on. */
const BREATH = 0.8;

/** Connects the screens to each other and to the session. Each one lives in its own file and knows only where "back" leads. */
export function createScreens({ session, controls, presentation, title, version, prepareFloor }) {
  const { bus, preferences } = session;
  const cinema = createCinema({ bus, prepareFloor }), { through } = cinema, { audio } = presentation;
  const lessons = createLessons({ session });
  const settings = createSettings({ session, controls, presentation, lessons, version });
  const trees = createTreeScreens({ session, play: audio.play });
  const { unspent } = trees;
  const showMenu = () => { if (session.active && !currentScreen().root) showPause(); };
  function inventory() {
    if (session.active && !currentScreen().root && !cinema.passing) showInventory(session, resume);
  }
  const showPause = createPause({ session, inventory: () => showInventory(session, showPause), showTree: () => trees.showRunTree(showPause), showSettings: settings.show, showTitle, giveUp });
  const display = createHud({ session, inventory, camera: presentation.camera, lessons, showTree: () => trees.showRunTree(), showMenu, onReady: () => audio.play("ready") });
  const offers = createOffers({ session, taken: display.refresh, play: audio.play });
  const preparation = createPreparation({ session, presentation, through, showSanctuary: showHome, showTree: () => trees.showMetaTree(preparation.show), unspent });
  const sanctuary = createSanctuary({ session, presentation, showTitle,
    showPreparation: () => preparation.show(), showTree: () => trees.showMetaTree(showHome) });
  function showHome() {
    hud.hidden = true;
    sanctuary();
  }
  const outcome = createOutcome({ session, showHome, unspent, showTree: () => trees.showMetaTree(showHome) });
  overlay.addEventListener("cycle", ({ detail }) => { if (overlay.dataset.screen === "home") preparation.cycle(detail); });

  /** A quiet tick for each control the eye moves to. A screen that opens puts focus somewhere itself, and that is silent. */
  const tick = () => audio.play("ui", { gain: 0.45, rate: 1.7 });
  let under = null;
  overlay.addEventListener("focusin", ({ target }) => { if (!("placing" in overlay.dataset) && target.matches(":focus-visible")) tick(); });
  overlay.addEventListener("pointerover", ({ target }) => {
    const control = target.closest("button:not(:disabled)");
    if (control && control !== under) tick();
    under = control;
  });

  /** Giving up a run takes two separate presses: the second half of a double click and a held key do not count. */
  function giveUp(sure, ask) {
    const embers = sure && session.homecoming;
    return button("Abandon descent", ({ detail }) => {
      if (detail > 1) return;
      if (sure) session.abandon();
      else ask({ sure: true });
    }, { class: "line", on: { keydown: (event) => { if (event.repeat) event.preventDefault(); } } },
    ...(sure ? [el("span", {}, "Abandon it for good?"), el("small", {}, `You lose the hero and ${embers ? `bring home ${embers} ${embers === 1 ? "ember" : "embers"}` : "earn no embers"}. Press again.`)] : ["Abandon descent"]));
  }

  function goOn() {
    if (session.awaitingRetry) { session.retry(); return; }
    resume();
    display.returnToZone();
    // A blow may be on its way already.
    if (underThreat(session.world)) presentation.director.hold(BREATH);
  }

  function showTitle({ sure = false } = {}) {
    hud.hidden = true;
    if (!session.active) presentation.showHero("title", preferences.classId);
    const run = session.active && { hero: CLASSES.find(({ id }) => id === session.state.data.classId), level: session.world.hero.level, floor: session.state.floor };
    const about = run && `${modeName(session.state.data.mode)} · ${run.hero.name}, level ${run.level} · ${placeName(run.floor)}`;
    openScreen("title", { label: title, back: sure ? () => showTitle() : null, class: "title-screen" },
      el("h2", { class: "wordmark metal" }, title), el("span", { class: "rule left" }),
      el("nav", { class: "menu", "aria-label": title },
        run ? button("Continue descent", goOn, { class: "line", data: { start: "" }, "aria-label": `Continue descent: ${about}` }, el("span", {}, "Continue descent"), el("small", {}, about))
          : button("Enter Sanctuary", showHome, { class: "line", data: { start: "" } }),
        run ? giveUp(sure, showTitle) : null,
        button("Settings", () => settings.show(showTitle), { class: "line" })),
      el("p", { class: "foot-prompts", "aria-hidden": "true" }, prompt("browse"), " choose ", prompt("confirm"), " open"));
  }

  function interact(near) {
    if (near?.portal) through(session.nextFloor, { swift: true, floor: session.state.floor < session.state.maxFloors ? session.state.floor + 1 : null });
    else if (near?.sealed) { session.breakSeal(near.id); display.refresh(); }
    else if (near) offers.open(near);
  }
  display.onInteract(interact);

  bus.on("vault:zone:entered", () => {
    resume();
    display.enterZone();
  });
  bus.on("vault:campaign:fall", ({ floor, guardian }) => {
    hud.hidden = true;
    outcome.showRecovery(floor, guardian, showTitle);
  });
  bus.on("vault:outcome", ({ victory, floor, abandoned }) => {
    hud.hidden = true;
    // A finished run found on loading has no scene to stand in. The title follows it anyway.
    if (session.world) outcome.show(victory, floor, abandoned);
  });

  return {
    ease: settings.ease,
    get passing() { return cinema.passing; },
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
      if (controls.pressed("inventory")) inventory();
      else if (controls.pressed("tree")) trees.showRunTree();
      else if (controls.pressed("interact")) { display.refresh(); interact(display.near); }
    },
  };
}

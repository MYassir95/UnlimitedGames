import { createRecorder, installDiagnostics } from "./diagnostics.mjs";
import { createGameLoop } from "../../template/src/core/game-loop.js";
import { observeCanvasResize } from "../../template/src/core/resize.js";
import { createSaveStore } from "../../template/src/core/save-store.js";
import { createVaultView } from "./render/view.mjs";
import { createSession } from "./session.mjs";
import { STEP } from "./sim/world.mjs";
import { hud, overlay, showFailure, showLoading, showTaken, waitForFiles } from "./ui/elements.mjs";
import { createGameInput } from "./ui/input.mjs";
import { onlyOneTab } from "./ui/one-tab.mjs";
import { createPresentation } from "./ui/presentation.mjs";
import { createScreens } from "./ui/screens.mjs";
import { installTestHook } from "./ui/test-hook.mjs";

/** Working title: the page heading, tab and menu all read it from here. */
const GAME_TITLE = "Ember Vault";
/** Filled in by the site build; "dev" everywhere else. */
const GAME_VERSION = document.querySelector('meta[name="game-version"]')?.content || "dev";

const canvas = document.querySelector("#game");
const error = document.querySelector("#error");
document.title = GAME_TITLE;
document.querySelector("#title").textContent = GAME_TITLE;
const SAVE_KEY = "unlimitedgames:ember-vault";
let taken = false;
const store = onlyOneTab(createSaveStore({ key: SAVE_KEY, version: 1 }), { key: SAVE_KEY, target: window, onTaken() {
  taken = true;
  loop.stop();
  presentation.audio.dispose();
  hud.hidden = true;
  showTaken();
} });
const diagnostics = new URLSearchParams(location.search).has("diagnostics") ? createRecorder() : null;
const session = readSaves(() => createSession({ store, diagnostics }));
const view = openView();
const resize = observeCanvasResize(canvas, { onResize: (size) => view.resize(size) });
const presentation = createPresentation({ session, view });
const playing = () => session.active && !overlay.children.length && !screens.passing;
const controls = createGameInput({ canvas, view, camera: presentation.camera, director: presentation.director, session, playing, toggleMenu: () => screens.toggleMenu() });
const screens = createScreens({ session, controls, presentation, title: GAME_TITLE, version: GAME_VERSION, prepareFloor: view.prepareFloor });
const markReady = installTestHook(window, { session, screens, update, prepareFloor: view.prepareFloor });

/** Progress that cannot be read is left alone, and the player is told instead of facing an empty page. */
function readSaves(read) {
  try {
    return read();
  } catch (cause) {
    showFailure("Your saved progress could not be read. It may come from a newer version of the game. Nothing was deleted. Reload the page to try again.");
    throw cause;
  }
}

function openView() {
  try {
    return createVaultView(canvas, { diagnostics, onProgress: (share) => {
      const bar = overlay.querySelector("progress");
      if (bar) bar.value = share;
    } });
  } catch (cause) {
    showFailure("This game needs WebGL 2. Turn on hardware acceleration in your browser settings, or try another browser.");
    throw cause;
  }
}

function notice(text) {
  error.textContent = text;
  error.dataset.calm = "";
  setTimeout(() => { if (error.textContent === text) error.textContent = ""; delete error.dataset.calm; }, 12000);
}

function warnStorage() {
  if (!store.persistent) error.textContent = `Saving is unavailable; progress lasts only until this page closes. ${store.lastError?.message ?? ""}`;
}
session.bus.on("vault:saved", warnStorage);
function fetchNextFloor() {
  if (!session.active || session.state.floor >= session.state.maxFloors) return;
  const level = session.state.floor + 1;
  // The next floor is optional. If the connection drops, retry behind the veil when the hero descends.
  requestAnimationFrame(() => view.prepareFloor(level)?.catch(() => {}));
}

function update(dt, intent) {
  const { world } = session;
  const active = playing();
  // Leave presses in the input queue and the interpolation clocks untouched during hit stop.
  if (active && world.hitStop.active) {
    session.update(dt);
    presentation.hold();
    return;
  }
  // A staged moment slows the game or holds it, while the camera keeps its own time.
  const { pace } = presentation.director, paced = active ? dt * pace : dt;
  presentation.begin(dt, active, paced);
  if (!active) controls.release();
  else if (!pace) {
    if (["attack", "dodge", "interact"].some(controls.pressed)) presentation.director.skip();
    presentation.pose(dt, world.hero, false, 0);
  } else {
    const { x, z, hp } = world.hero;
    const result = session.update(paced, intent ?? (hp > 0 ? controls.read() : {}));
    if (world === session.world) {
      presentation.pose(dt, { x, z }, hp <= 0, paced);
      if (result === "played" && session.active) screens.update(dt);
    }
  }
  controls.endFrame();
}

const loop = createGameLoop({ fixedStep: STEP,
  requestFrame: diagnostics ? installDiagnostics(diagnostics, session, GAME_VERSION, playing) : undefined,
  update: diagnostics ? dt => {
    const start = performance.now();
    update(dt);
    diagnostics.add("update", start);
  } : update,
  render(alpha) {
    const start = diagnostics && performance.now();
    presentation.render(alpha, !hud.hidden && overlay.children.length > 0);
    diagnostics?.add("render", start);
    if (screens.ease()) notice("The game ran slowly, so it now uses low quality. You can change this in Settings.");
  } });
async function openGame() {
  showLoading(GAME_TITLE);
  if (!await waitForFiles(view.ready)) return;
  readSaves(session.restore);
  // Restoring an active run has already dismissed the loading screen.
  if (session.active) showLoading(GAME_TITLE);
  if (!await waitForFiles(view.prepareFloor(session.world?.floor.floor ?? 1, session.world?.enemies)) || taken) return;
  screens.showTitle();
  if (session.setAside) {
    error.textContent = "Your unfinished run could not be opened. Your embers and unlocks are safe.";
    const stop = session.bus.on("vault:zone:entered", () => { error.textContent = ""; stop(); });
  }
  warnStorage();
  markReady?.();
  loop.start();
  presentation.audio.load();
  session.bus.on("vault:zone:entered", fetchNextFloor);
  fetchNextFloor();
}
await openGame();
// Losing focus must never close an existing menu or leave a fight running unattended.
function pauseAway() {
  if (!taken && playing()) screens.toggleMenu();
}
window.addEventListener("blur", pauseAway);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) return;
  pauseAway();
  session.checkpoint();
});
window.addEventListener("pagehide", ({ persisted }) => {
  session.checkpoint();
  loop.stop();
  // The back-forward cache restores this same document, including its WebGL view.
  if (persisted) return;
  resize.dispose();
  controls.dispose();
  session.dispose();
  presentation.dispose();
  view.dispose();
});
window.addEventListener("pageshow", ({ persisted }) => {
  if (persisted && !taken) loop.start();
});

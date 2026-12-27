import { CLASSES } from "../data.mjs";
import { button, hud, overlay, panel, paragraph, resume } from "./elements.mjs";
import { createHud } from "./hud.mjs";
import { createPreferences } from "./preferences.mjs";
import { createTreeScreens } from "./trees.mjs";

export function createScreens({ session, controls, presentation, title, version }) {
  const { bus, preferences, meta, saveMeta } = session;
  const { choices, controlsList, showHint } = createPreferences({ session, controls, presentation });
  const { showRunTree, showMetaTree } = createTreeScreens(session, showHome, () => display.refresh());
  const display = createHud(session, presentation.camera, showRunTree);

  function settings(section) {
    choices(section);
    paragraph(section, version);
    section.lastElementChild.className = "version";
  }

  function showTitle() {
    hud.hidden = true;
    const section = panel(title, "title");
    section.classList.add("title-panel");
    button(section, session.active ? "Continue descent" : "Enter the vault", () => {
      if (session.active) resume();
      else showHome();
    }).classList.add("primary");
    settings(section);
  }

  function showMenu() {
    if (!session.active || overlay.children.length) return;
    const section = panel("Paused", "menu");
    section.classList.add("menu-panel");
    button(section, "Resume", resume).classList.add("primary");
    controlsList(section);
    settings(section);
  }
  document.querySelector("#menu").addEventListener("click", showMenu);

  function showOutcome(victory, floorNumber) {
    hud.hidden = true;
    const section = panel(victory ? "The vault is conquered" : "You have fallen", victory ? "victory" : "dead");
    section.classList.add("outcome-panel");
    paragraph(section, victory ? `Victory. You cleared ${floorNumber} floors and carried the embers home.` : `Your descent ended on floor ${floorNumber}. Your embers remain.`);
    button(section, "Return to the sanctuary", () => showHome());
  }

  function showHome(note = "") {
    hud.hidden = true;
    const section = panel("Prepare the descent", "home");
    if (note) paragraph(section, note);
    paragraph(section, `Embers: ${meta.getCurrency("embers")} · Floors available: ${session.maxFloors}`);
    const choices = document.createElement("div");
    choices.className = "row classes";
    for (const hero of CLASSES) {
      button(choices, `${hero.name} · ${hero.health} HP · ${hero.damage} damage`, () => {
        preferences.classId = hero.id;
        preferences.subclass = false;
        saveMeta();
        showHome();
      }, preferences.classId === hero.id);
    }
    section.append(choices);
    const selected = CLASSES.find((entry) => entry.id === preferences.classId);
    paragraph(section, `${selected.name}: range ${selected.range}, speed ${selected.speed}.`);
    const options = document.createElement("div");
    options.className = "row";
    if (meta.isUnlocked(`subclass:${selected.id}`)) {
      button(options, `Subclass: ${preferences.subclass ? selected.subclass : "None"}`, () => {
        preferences.subclass = !preferences.subclass;
        saveMeta();
        showHome();
      });
    } else paragraph(options, "Defeat floor 1 to unlock this class's subclass.");
    if (meta.isUnlocked("relic:ember")) {
      button(options, `Relic: ${preferences.relic ? "Ember Sigil" : "None"}`, () => {
        preferences.relic = preferences.relic ? "" : "relic:ember";
        saveMeta();
        showHome();
      });
    } else paragraph(options, "Completing a run may unlock a persistent relic.");
    section.append(options);
    const controls = document.createElement("div");
    controls.className = "row";
    button(controls, "Start run", () => session.start()).classList.add("primary");
    button(controls, "Meta progression", showMetaTree);
    section.append(controls);
  }

  bus.on("vault:zone:entered", () => {
    resume();
    showHint();
    display.reset();
  });
  bus.on("vault:outcome", ({ victory, floor }) => showOutcome(victory, floor));
  bus.on("vault:item", display.refresh);
  bus.on("vault:enemy:death", display.refresh);

  return {
    showTitle,
    get screen() { return overlay.dataset.screen; },
    toggleMenu() {
      if (overlay.dataset.screen === "menu") resume();
      else showMenu();
    },
    update: display.update,
  };
}

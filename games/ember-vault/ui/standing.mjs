import { attributeOf, el, textOf, variableOf } from "./elements.mjs";
import { standingState } from "./hud-state.mjs";
import { icon } from "./icons.mjs";
import { STATUS_WORDS } from "./words.mjs";

/** Seconds that a broken shell says what it cost. */
const BROKEN = 1.6;

function createEntry(shape, kind) {
  const words = el("span", {}), root = el("li", { class: kind, hidden: true }, icon(shape), words);
  return { root, hidden: attributeOf(root, "hidden"), words: textOf(words), left: variableOf(root, "--left"), state: attributeOf(root, "data-state") };
}

/**
 * What holds for or against the hero right now, above the health bar: a strengthened next hit, a shell, silenced bonuses
 * and statuses. Each says what it does instead of naming itself, and a line under it shows how long it lasts. `lesson`
 * is what a new player is told, and stands over them.
 */
export function createStanding({ session, lesson }) {
  const { bus } = session;
  const silent = createEntry("crack", "silent"), next = createEntry("blade", "next"), shell = createEntry("shield", "good");
  const draw = createEntry("bow", "good");
  draw.words("Piercing shot");
  const list = el("ul", { class: "statuses", "aria-label": "Effects on you" }, silent.root, next.root, shell.root, draw.root);
  let span = 1, clock = 0, brokenUntil = 0, statusesSeen = "";

  bus.on("vault:prepared", ({ duration }) => { span = duration; });
  bus.on("vault:shell:broken", ({ gold }) => { brokenUntil = clock + BROKEN; shell.words(`The shell broke for ${gold} gold`); });
  bus.on("vault:zone:entered", () => { brokenUntil = 0; statusesSeen = ""; });

  return {
    root: el("div", { class: "standing" }, lesson, list),
    /** Every step. Returns what the health bar and the carried items need to know. */
    update(world, dt = 0) {
      clock += dt;
      const now = standingState(world, span);
      const charge = world.playerAttack.charge;
      draw.hidden(!charge);
      if (charge) draw.left(String(Math.round(charge * 100) / 100));
      const shaken = world.zone.arenaLocked && world.bonuses.shaken;
      silent.hidden(!now.silent && !shaken);
      if (shaken || now.silent) {
        silent.words(shaken ? "Shaken · −60% against guardian" : "Extra damage silenced");
        silent.left(String(now.silentLeft));
      }
      next.hidden(!now.next);
      if (now.next) { next.words(`Next hit +${now.next}%`); next.left(String(now.nextLeft)); next.state(now.silent ? "waiting" : null); }
      const broken = clock < brokenUntil;
      shell.hidden(!now.shell && !broken);
      if (now.shell && !broken) shell.words(now.shellHolds ? `Next blow costs ${now.shell} gold, not health` : `Shell needs ${now.shell} gold to hold`);
      shell.state(broken ? "broken" : now.shell && !now.shellHolds ? "waiting" : null);
      return now;
    },
    /** Now and then: statuses, compared by kind. */
    drawStatuses({ statuses }) {
      const active = [...(statuses.active.get("hero")?.keys() ?? [])].filter((kind) => STATUS_WORDS[kind]);
      if (active.join() === statusesSeen) return;
      statusesSeen = active.join();
      list.replaceChildren(silent.root, next.root, shell.root, draw.root, ...active.map((kind) => el("li", { class: ["guard", "haste"].includes(kind) ? "good" : "" }, icon(kind), STATUS_WORDS[kind])));
    },
  };
}

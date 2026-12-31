import { SHAKEN } from "../sim/bonuses.mjs";
import { el } from "./elements.mjs";
import { createLessonPlan, createObserver } from "./lesson-plan.mjs";
import { onDevice, prompt, usingPad } from "./prompts.mjs";

const key = (text) => el("kbd", { class: "prompt", data: { shape: "key" } }, text);

/** The words of each lesson: what is going on first, then what to press. */
const WORDS = {
  basics(world, { controls }) {
    const [move, attack] = usingPad() ? [[prompt("move"), " move"], [prompt("attack"), " attack"]]
      : controls === "click" ? [[key("Click"), " move or attack"], [key("Shift + click"), " attack on the spot"]]
        : [[key("W A S D"), " move"], [key("Click"), " attack"]];
    return [move, attack, [prompt("dodge"), " dodge"]].map((words) => el("span", { class: "step" }, words));
  },
  dodge: () => [el("b", {}, "The ground shows where a blow will land."), "Press ", prompt("dodge"), " as it falls to roll through unhurt and gain Focus."],
  block: () => [el("b", {}, "Your shield stops blows marked by a line or a wedge."), "Hold ", prompt("block"), " toward them. Raise it just as the blow falls and the enemy stands open."],
  counter: ({ stats }) => [el("b", {}, "Counter now!"), `Your first basic attack deals ${Number(stats.counterDamage.toFixed(2))}× damage.`],
  overreach: () => [el("b", {}, "It hit nothing and stands open. Strike now!"), "Until it recovers, everything you do to it counts 40% more."],
  round: () => [el("b", {}, "That blow went under your shield."), "Round marks strike out of the ground. Dodge those with ", prompt("dodge"), "."],
  behind: () => [el("b", {}, "That blow came from behind your shield."), "It covers only the side you face, as the arc at your feet shows."],
  broken: () => [el("b", {}, "Your shield is broken for a moment."), "Every blow it holds wears it down, and it mends while it is lowered. Dodge until it is back."],
  silence: () => [el("b", {}, "That blow silenced your extra damage."), `Go ${SHAKEN} seconds without being hit and it returns.`],
  shaken: () => [el("b", {}, "That blow left you shaken."), `For ${SHAKEN} seconds a guardian shrugs off most of what you do to it. Dodge first, then strike.`],
  hurt: () => [el("b", {}, "Health does not come back by itself."), "Some items restore it, and a fallen guardian gives a quarter."],
  ledge: () => [el("b", {}, "This ledge is giving way."), "It cracks before it drops. Stand clear, or leave an enemy on it."],
  blades: () => [el("b", {}, "Blades wait under these plates."), "They glow before they rise, for you and your enemies alike."],
  vent: () => [el("b", {}, "Fire rises through these grates."), "They glow before they burn, for you and your enemies alike."],
  shield: () => [el("b", {}, "A raised shield stops what comes from the front."), "Get behind it, or knock it open with a heavy blow."],
  champion: () => [el("b", {}, "A champion sleeps here, over something rare."), "It wakes when you come close or strike it. You can also leave it be."],
  stagger: () => [el("b", {}, "The pale bar under its health is its footing."), "Fill the bar and the guardian stands helpless for a moment."],
  skill: ({ skills }, preferences, { skill }) => [el("b", {}, `${skills.table[skill].name} is ready. `), prompt(skill), " spends Focus on it. Blows and close dodges earn Focus back."],
  ultimate: ({ skills }) => [el("b", {}, "Your Focus is full. "), prompt("ultimate"), ` spends all of it on ${skills.table.ultimate.name}.`],
  points: () => [el("b", {}, "You have a point to spend. "), prompt("tree"), " opens the passive tree, which lasts for this descent."],
};

/**
 * Tells a new player each thing once, when it first matters. `root` belongs at the edge of the screen. The keys at the very
 * start wait for "Got it" or for the player to walk and strike; everything after that comes and goes by itself.
 */
export function createLessons({ session }) {
  const { bus, preferences, saveMeta } = session;
  // From before there was more than one lesson.
  if (preferences.dodgeHintSeen) preferences.lessons = { basics: true, ...preferences.lessons };
  delete preferences.dodgeHintSeen;

  const words = el("p", { "aria-live": "polite" });
  const dismiss = el("button", { type: "button", on: { click: () => { plan.dismiss(); draw(); } } }, "Got it");
  const root = el("div", { class: "lesson", hidden: true }, words, dismiss);
  const plan = createLessonPlan({ seen: () => preferences.lessons ??= {}, learnt: saveMeta }), observe = createObserver(bus);
  let facts = null, drawn = null;

  function fill() {
    if (drawn) words.replaceChildren(...WORDS[drawn](session.world, preferences, facts));
  }
  function draw() {
    root.toggleAttribute("data-followed", plan.followed);
    if (plan.current === drawn) return;
    drawn = plan.current;
    root.hidden = !drawn;
    dismiss.hidden = drawn !== "basics";
    fill();
  }
  // Only the keys at the start are worded differently for a controller; prompts inside sentences redraw themselves.
  onDevice(() => { if (drawn === "basics") fill(); });
  const clear = () => { plan.clear(); draw(); };
  bus.on("vault:zone:entered", clear);
  bus.on("vault:outcome", clear);

  return {
    root,
    update(world, dt) {
      if (preferences.hints === false || world.hero.hp <= 0) { if (drawn) clear(); return; }
      facts = observe(world);
      plan.update(dt, facts);
      draw();
    },
    /** Off tells nothing more. On again starts over, for whoever wants to hear it all once more. */
    set(on) {
      preferences.hints = on;
      if (on) {
        preferences.lessons = {};
        bus.emit("vault:lessons:reset");
      }
      clear();
    },
  };
}

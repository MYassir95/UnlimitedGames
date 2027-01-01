import { DEPTHS, expeditionDepth } from "../expeditions.mjs";
import { BOSSES } from "../data.mjs";
import { button, el, focusScreen, openScreen } from "./elements.mjs";
import { oathsOf, subclassOf, unlocked as unlockedThing } from "./entries.mjs";
import { icon } from "./icons.mjs";
import { createTally } from "./tally.mjs";
import { duration, placeName } from "./words.mjs";

const KILLERS = { husk: "a husk", cultist: "a cultist", elite: "an elite", archer: "an archer", acolyte: "an acolyte", bulwark: "a bulwark", stalker: "a stalker", bearer: "an ember bearer" };
/** Who struck the last blow, in words: a guardian by name, anything else by kind. */
export function killerName(enemy) {
  if (!enemy) return null;
  return BOSSES.find(({ id }) => id === enemy.id || id === enemy.kind)?.name ?? enemy.name ?? KILLERS[enemy.kind] ?? null;
}

/** The run's end also moves other counters that the permanent progress keeps, and those are not embers. */
export const isReward = ({ currency, delta, source }) => currency === "embers" && delta > 0 && ["death", "victory"].includes(source);

/** What a run was made of, from the session's own state. Nothing here is counted by the interface. */
export function buildOf({ world }) {
  const { hero, items, sources } = world.build, { data } = world;
  return { hero, level: data.player.level, gold: data.player.gold, items, passives: sources.passives, build: world.build,
    subclass: data.subclass ? subclassOf(hero.id, data.subclass) : null, relic: sources.relic?.[0] ?? null, oaths: oathsOf(data.player) };
}

/** Falls before the first victory at which softer blows are offered, once. After that the setting speaks for itself. */
const OFFERED_AFTER = 3;
export const offersMercy = ({ preferences, meta, expeditionsUnlocked }) => !preferences.softened && !preferences.mercyOffered
  && meta.getCurrency("falls") >= OFFERED_AFTER && !expeditionsUnlocked;

/** Listens for what the end of a run brings, which the session announces but does not keep. */
export function createOutcome({ session, showHome, showTree, unspent }) {
  const { bus } = session, tally = createTally(bus);
  let earned = 0, unlocked = [], lastBlow = null;
  bus.on("rpg:meta:currency-changed", (change) => { if (isReward(change)) earned += change.delta; });
  bus.on("rpg:meta:unlocked", ({ id }) => unlocked.push(id));
  bus.on("vault:impact", ({ targetId, attackerId, killing }) => { if (targetId === "hero" && killing) lastBlow = session.world.actors.get(attackerId); });
  bus.on("vault:zone:entered", ({ floor }) => { if (floor.floor === 1) { earned = 0; unlocked = []; } lastBlow = null; });

  function descent(victory, floor, abandoned) {
    const { maxFloors } = session.state;
    return el("ol", { class: "descent", "aria-label": "Floors" }, Array.from({ length: maxFloors }, (_, index) => {
      const number = index + 1, state = number < floor || victory ? "cleared" : number === floor ? "fallen" : "unseen";
      const words = { cleared: "Guardian defeated", fallen: abandoned ? "Turned back here" : "Fell here", unseen: "Not reached" }[state];
      return el("li", { class: state }, el("span", { class: "tile", "aria-hidden": "true" }, icon({ cleared: "check", fallen: abandoned ? "portal" : "skull", unseen: "lock" }[state])),
        el("span", {}, el("b", {}, state === "unseen" ? `Floor ${number}` : placeName(number)), el("small", {}, words)));
    }));
  }

  /** What the run did, in the few numbers worth telling. */
  function deeds(time) {
    const { kills, dealt, best, taken, evaded, skills } = tally.counts, whole = (value) => Math.round(value).toLocaleString("en-US");
    const told = [time !== null && [duration(time), "in the vault"],
      ...tally.whole ? [[whole(kills), kills === 1 ? "enemy killed" : "enemies killed"], [whole(dealt), "damage dealt"], [whole(best), "hardest hit"], [whole(evaded), evaded === 1 ? "attack dodged through" : "attacks dodged through"], [whole(skills), skills === 1 ? "skill used" : "skills used"], [whole(taken), "damage taken"]] : []].filter(Boolean);
    return told.length ? el("dl", { class: "deeds", "aria-label": "What the run did" }, told.map(([value, name]) => el("div", {}, el("dt", {}, name), el("dd", {}, value)))) : null;
  }

  /** One press, said once, and never in the way of the next descent. */
  function mercy() {
    session.preferences.mercyOffered = true;
    session.saveMeta();
    const words = el("span", {}, "Too harsh? Enemies can hurt you half as much, and you earn just as much.");
    const accept = button("Soften the blows", () => {
      session.soften(true);
      words.textContent = "Blows now cost you half the health. Settings can undo it.";
      accept.remove();
      focusScreen();
    }, { class: "option" });
    return el("p", { class: "mercy", role: "status" }, words, accept);
  }

  function show(victory, floor, abandoned = false) {
    const run = buildOf(session), time = session.state.data.elapsed ?? null, killer = abandoned ? null : killerName(lastBlow), embers = unspent();
    const calling = [run.subclass?.name, run.relic?.name].filter(Boolean).join(" · ");
    const gains = [...new Set(unlocked)].map((id) => unlockedThing(id)).filter(Boolean);
    const name = victory ? "The vault is conquered" : abandoned ? "The descent is over" : "You have fallen";
    const depth = expeditionDepth(session.state.data)?.depth;
    const progress = victory && unlocked.includes(`depth-cleared:${depth}`)
      ? (depth < DEPTHS.length ? ` · Depth ${depth + 1} unlocked` : " · Maximum depth cleared") : "";
    const story = victory ? `The ${run.hero.name} cleared ${floor === 1 ? "the floor" : `all ${floor} floors`} and carried the embers home.`
      : `The ${run.hero.name} ${abandoned ? "turned back" : "fell"} on floor ${floor}, ${placeName(floor)}${killer ? `, to ${killer.replace(/^The /, "the ")}` : ""}.`;
    const things = [...run.items, ...run.oaths, ...run.passives], carried = things.map((item) => el("li", {}, el("span", { class: `tile small ${item.rarity ?? ""}`, "aria-hidden": "true" }, icon(item)), item.name));
    openScreen(victory ? "victory" : "dead", { label: name, back: () => showHome(), class: `outcome-screen veiled ${victory ? "won" : "lost"}` },
      el("div", { class: "outcome-head" }, el("h2", { class: `metal ${victory || abandoned ? "" : "cold"}` }, name), el("span", { class: "rule" }), el("p", { class: "story" }, story)),
      depth ? el("p", { class: "aside" }, `Expedition · Depth ${depth}${progress}`) : null,
      descent(victory, floor, abandoned),
      deeds(time),
      el("div", { class: "outcome-body" },
        el("section", { class: "slab", "aria-label": "The build" },
          el("h3", {}, "The build"),
          el("p", { class: "build-line" }, el("span", { class: "medal", "aria-hidden": "true" }, icon(run.hero.id)), el("span", {}, el("b", {}, `${run.hero.name}, level ${run.level}`),
            el("small", {}, calling || "No subclass or relic"))),
          things.length ? el("ul", { class: "carried" }, carried) : el("p", { class: "aside" }, "Nothing carried and nothing learned."),
          run.gold ? el("p", { class: "aside" }, `${run.gold} gold unspent`) : null),
        el("section", { class: `slab ${earned || gains.length ? "gilt" : ""}`, "aria-label": "What it earned" },
          el("h3", {}, "What it earned"),
          el("p", { class: "earned" }, icon("flame"), el("b", {}, `+${earned}`), el("span", {}, `ember${earned === 1 ? "" : "s"}`, el("small", {}, `${session.meta.getCurrency("embers")} in all`))),
          gains.length ? el("ul", { class: "gains" }, gains.map(({ entry, line }) => el("li", {}, el("span", { class: "tile gilt", "aria-hidden": "true" }, icon(entry)), el("span", {}, el("b", {}, entry.name), el("small", {}, line)))))
            : progress ? null : el("p", { class: "aside" }, "Nothing new unlocked."))),
      !victory && !abandoned && offersMercy(session) ? mercy() : null,
      el("footer", { class: "actions" },
        button("Return to Sanctuary", () => showHome(), { class: "primary slab gilt", data: { start: "" } }),
        embers ? button("Spend embers", () => showTree(), { class: "option", "aria-label": `Spend embers, ${embers} in hand` }, icon("tree"), "Spend embers", el("span", { class: "count" }, embers)) : null));
  }

  function showRecovery(floor, guardian, showTitle) {
    const checkpoint = guardian ? "guardian checkpoint" : "floor entrance";
    openScreen("recovery", { label: "You have fallen", class: "outcome-screen veiled lost" },
      el("div", { class: "outcome-head" }, el("h2", { class: "metal cold" }, "You have fallen"),
        el("span", { class: "rule" }),
        el("p", { class: "story" }, `Retry from the ${checkpoint} on floor ${floor}. Progress since that checkpoint will be lost.`)),
      offersMercy(session) ? mercy() : null,
      el("footer", { class: "actions" },
        button("Retry checkpoint", () => session.retry(), { class: "primary slab gilt", data: { start: "" } }),
        button("Leave to title", showTitle, { class: "option" })));
  }

  return { show, showRecovery };
}

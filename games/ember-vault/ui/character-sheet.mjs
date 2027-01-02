import { DODGE } from "../combat.mjs";
import { FOCUS } from "../sim/focus.mjs";
import { subclassTrait } from "../subclasses.mjs";
import { synergyChanges } from "./comparison.mjs";
import { el, worded } from "./elements.mjs";
import { momentsOf } from "./moments.mjs";
import { buildOf } from "./outcome.mjs";

const number = value => String(+value.toFixed(2));
const percent = value => number(value * 100) + "%";

export function measuresOf(world) {
  const { hero, stats, shield, statuses } = world;
  return {
    Offense: [["Base damage", number(stats.damage)], ["Reach", number(stats.range) + " m"],
      ["Focus", Math.floor(hero.focus) + " / " + FOCUS.max], ["Focus per basic hit", FOCUS.basic]],
    Defense: [["Health", Math.ceil(hero.hp) + " / " + stats.health], ["Dodge protection", DODGE.invulnerable + " s"],
      ["Guardian heal", percent(stats.noHeal ? 0 : Math.max(0, stats.guardianHeal))],
      ...(shield ? [["Guard", Math.ceil(shield.points) + " / " + stats.guardPoints], ["Blocked damage", percent(1 - stats.blockLeak)],
        ["Guard recovery", number(stats.guardRegen) + " / s"]] : [])],
    Utility: [["Move speed", number(stats.speed * statuses.speed("hero")) + " m/s"], ["XP bonus", percent(stats.xpGain)],
      ["Ember multiplier", "×" + number(stats.rewardMultiplier)], ["Shop prices", stats.noShop ? "Closed" : percent(stats.prices)]],
  };
}

export function characterSheet(session) {
  const { world } = session, run = buildOf(session), { build, bonuses, time } = world;
  const innate = subclassTrait(run.hero.id, world.data.subclass);
  const pairs = synergyChanges({ entries: [] }, build).gained;
  const effects = [...(world.statuses.active.get("hero")?.values() ?? [])].map(s => s.kind + " · " + number(s.remaining) + " s");
  if (bonuses.ward?.until > time) effects.push("Ward · " + Math.ceil(bonuses.ward.amount) + " health");
  if (bonuses.prepared?.until > time && bonuses.prepared.usedAt === undefined) effects.push("Next hit · +" + percent(bonuses.prepared.damage));
  if (bonuses.shell) effects.push("Shell · requires " + bonuses.shell.gold + " gold");
  const list = (title, items, empty) => el("section", {}, el("h3", {}, title),
    items.length ? el("ul", {}, items.map(text => el("li", {}, worded(text)))) : el("p", { class: "aside" }, empty));
  return el("div", { class: "character-sheet", tabindex: "0" },
    el("h3", {}, [run.hero.name, run.subclass?.name, "Level " + run.level, run.gold + " gold"].filter(Boolean).join(" · ")),
    innate && el("p", {}, innate.description),
    el("div", { class: "sheet-stats" }, Object.entries(measuresOf(world)).map(([title, rows]) =>
      el("section", {}, el("h3", {}, title), el("dl", {}, rows.map(([label, value]) =>
        el("div", {}, el("dt", {}, label), el("dd", {}, String(value)))))))),
    el("div", { class: "sheet-groups" },
      list("Active synergies", pairs, "No active pairs. Inspect gear to compare combinations."),
      list("Effects on you", effects, "No temporary effects."),
      list("Relic, oaths and passives", [run.relic, ...run.oaths, ...run.passives].filter(Boolean).map(entry => entry.name), "None acquired yet.")),
    el("h3", {}, "Build effects"),
    el("div", { class: "sheet-groups" }, momentsOf(build, world.data).map(({ name, parts }) =>
      list(name, parts.map(part => part.name + " · " + part.text)))));
}

import { treeView } from "../tree-view.mjs";
import { applyEffects } from "../rules.mjs";
import { button, panel, paragraph, resume } from "./elements.mjs";

export function createTreeScreens(session, showHome, refreshHud) {
  function showMetaTree() {
    const section = panel(`Meta progression · ${session.meta.getCurrency("embers")} embers`, "meta");
    paragraph(section, "Permanent purchases cannot be refunded. Hardship nodes increase enemy health and damage in exchange for more embers.");
    const { tree, owned, difficulty, available, buy } = session.metaTree();
    paragraph(section, `Current enemy strength: ${Math.round(difficulty.enemyMultiplier * 100)}% · Ember reward: ${Math.round(difficulty.rewardMultiplier * 100)}%`);
    treeView(section, { tree, owned, currency: "embers", available,
      buy(node) { buy(node); showMetaTree(); } });
    button(section, "Back", () => showHome());
  }

  function showRunTree() {
    const { data, build } = session.world;
    const { hero, stats: total, items: ownedItems, sources } = build;
    const { tree, owned, available, buy, reset } = session.runTree();
    const section = panel(`Passive tree · ${data.player.points} points`, "passives");
    paragraph(section, "One point per level. Nodes require all linked prerequisites; reset the entire tree for free during this run.");
    paragraph(section, `Stats (base → total): Health ${hero.health} → ${total.health} · Damage ${hero.damage} → ${total.damage} · Range ${hero.range} → ${total.range.toFixed(1)} · Speed ${hero.speed} → ${total.speed.toFixed(1)}`);
    paragraph(section, `Sources: ${data.player.nodes.length} passives · ${sources.meta.length} meta upgrades · Items: ${ownedItems.map((item) => item.name).join(", ") || "none"}${data.subclass ? ` · ${hero.subclass}` : ""}${data.relic ? " · relic" : ""}`);
    const labels = { passives: "Passives", meta: "Meta", items: "Items and synergies", subclass: "Subclass", relic: "Relic" };
    for (const [key, entries] of Object.entries(sources)) {
      const bonuses = applyEffects({}, entries);
      const details = ["health", "damage", "range", "speed"].filter((key) => bonuses[key])
        .map((key) => `${key} ${bonuses[key] > 0 ? "+" : ""}${Number(bonuses[key].toFixed(2))}`);
      if (details.length) paragraph(section, `${labels[key]}: ${details.join(" · ")}`);
    }
    treeView(section, { tree, owned, currency: "point", available,
      buy(node) { buy(node); showRunTree(); } });
    button(section, "Reset all passives (free)", () => { reset(); showRunTree(); }, owned.length === 0);
    button(section, "Close", () => { resume(); refreshHud(); });
  }

  return { showRunTree, showMetaTree };
}

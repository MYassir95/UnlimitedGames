import { ITEMS } from "../data.mjs";
import { SLOTS, slotOf } from "../equipment.mjs";
import { synergyChanges } from "./comparison.mjs";
import { characterSheet } from "./character-sheet.mjs";
import { button, el, openScreen } from "./elements.mjs";
import { buildWith, wordsFor } from "./entries.mjs";
import { icon } from "./icons.mjs";
import { statChanges } from "./moments.mjs";

/** Inspect everything carried, and compare a replacement before equipping it. */
export function showInventory(session, back) {
  let selected = null, tab = "inventory";
  const { world } = session, hero = world.hero;
  const itemById = (id) => ITEMS.find((item) => item.id === id);
  const owned = (hero.items ?? []).map(itemById).filter(Boolean);
  const status = (item) => !hero.equipment ? "Active · legacy" : !slotOf(item.id) ? "Active" : hero.equipment[slotOf(item.id)] === item.id ? "Equipped" : "In backpack · Inactive";
  function show(focus) {
    const chosen = itemById(selected), slot = chosen && slotOf(chosen.id);
    const current = slot && hero.equipment ? itemById(hero.equipment[slot]) : null;
    const replacement = Boolean(chosen && slot && hero.equipment && current?.id !== chosen.id);
    const after = replacement ? buildWith(session, { item: chosen.id }) : world.build;
    const { gained: gains, lost: losses } = synergyChanges(world.build, after);
    const detail = chosen ? el("section", { class: "inventory-detail", "aria-label": "Item details", "aria-live": "polite" },
      el("p", { class: "inventory-label" }, `${status(chosen)}${slot ? ` · ${SLOTS[slot]}` : " · Slotless"}`),
      el("h3", {}, chosen.name), el("small", { class: "rarity" }, chosen.rarity), ...wordsFor(chosen, after).lines.map((line) => el("p", {}, line)),
      wordsFor(chosen, after).synergies.map(pair => el("p", { class: pair.active ? "pair-on" : "aside" }, pair.text)),
      replacement && current ? el("div", { class: "replaced-item" }, el("h4", {}, "Currently equipped · " + current.name),
        wordsFor(current, world.build).lines.map(text => el("p", {}, text))) : null,
      replacement ? el("div", {}, el("h4", {}, "If equipped"), ...statChanges(world.build, after).map(({ label, from, to, better }) => el("p", { class: better ? "pair-on" : "pair-off" }, `${label}  ${from} → ${to}`)),
        gains.map((pair) => el("p", {class: "pair-on"}, `Gained: ${pair}`)), losses.map((pair) => el("p", {class: "pair-off"}, `Lost: ${pair}`)),
        !gains.length && !losses.length ? el("p", {}, "No active synergy changes.") : null,
        button("Equip", () => { if (session.equipItem(chosen.id)) show(`slot-${slot}`); }, { disabled: !session.canEquip }),
        !session.canEquip ? el("p", {}, "Equipment can be changed outside combat.") : null) : null)
      : el("section", { class: "inventory-detail" }, el("h3", {}, "Inspect an item"), el("p", {}, "Choose an item to see its effects and compare equipment."));
    openScreen("inventory", { label: "Inventory", back, focus, class: "inventory-screen" },
      el("header", { class: "inventory-header" }, el("h2", {}, "Inventory"), button("Close", back)),
      el("nav", { class: "inventory-tabs", "aria-label": "Character pages" },
        button("Inventory", () => { tab = "inventory"; show("inventory-tab"); }, { key: "inventory-tab", "aria-pressed": String(tab === "inventory") }),
        button("Character sheet", () => { tab = "character"; show("character-tab"); }, { key: "character-tab", "aria-pressed": String(tab === "character") })),
      tab === "character" ? characterSheet(session) : el("div", { class: "inventory-layout" },
        el("section", { class: "inventory-equipment" }, el("h3", {}, "Equipment"),
          !hero.equipment ? el("p", {}, "Legacy run: all carried items are active.") : null,
          el("div", { class: "inventory-slots" }, Object.entries(SLOTS).map(([id, label]) => {
            const item = itemById(hero.equipment?.[id]);
            return item ? button(label, () => { selected = item.id; show(`slot-${id}`); }, { key: `slot-${id}`, class: `inventory-slot ${item.rarity}` }, el("small", {}, label), icon(item), el("b", {}, item.name), el("small", {}, "Equipped"))
              : el("div", { class: "inventory-slot empty" }, el("small", {}, label), el("span", {}, hero.equipment ? "Empty" : "Legacy"));
          }))),
        el("section", { class: "inventory-bag" }, el("h3", {}, "Carried loot"),
          owned.length ? el("div", { class: "inventory-grid" }, owned.map((item, index) => button(item.name, () => { selected = item.id; show(`item-${item.id}-${index}`); },
            { key: `item-${item.id}-${index}`, class: `inventory-item ${item.rarity}`, "aria-pressed": String(selected === item.id) }, icon(item), el("b", {}, item.name), el("small", {}, status(item))))) : el("p", {}, "No loot carried yet.")), detail));
    if (focus?.startsWith("item-") || focus?.startsWith("slot-")) {
      document.querySelector(".inventory-detail")?.scrollIntoView({ block: "nearest" });
    }
  }
  show();
}

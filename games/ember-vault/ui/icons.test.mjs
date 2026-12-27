import assert from "node:assert/strict";
import test from "node:test";
import { CLASSES, ITEMS, META_TREE, RELICS, RUN_TREE } from "../data.mjs";
import { SHAPES } from "./icon-shapes.mjs";
import { iconMarkup, iconName } from "./icons.mjs";
import { STATUS_WORDS } from "./words.mjs";

test("everything the game can show has a drawing of its own", () => {
  for (const entry of [...CLASSES, ...ITEMS, ...RELICS, ...RUN_TREE, ...META_TREE, ...Object.keys(STATUS_WORDS)]) {
    const name = iconName(entry);
    assert.ok(SHAPES[name], `${entry.id ?? entry} has no icon`);
    assert.notEqual(name, "stone", `${entry.id ?? entry} fell back to the plain mark`);
  }
});

test("an unknown entry is drawn by its words, its effect or its kind, and never fails", () => {
  assert.ok(SHAPES[iconName({ id: "new-thing", name: "Gilded Shield" })]);
  assert.ok(SHAPES[iconName({ id: "zzz", name: "Zzz", effects: { health: 5 } })]);
  assert.equal(iconName({ id: "zzz", name: "Zzz" }), "stone");
  assert.match(iconMarkup("stone"), /^<svg/);
});

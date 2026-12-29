import assert from "node:assert/strict";
import test from "node:test";
import { CLASSES, ITEMS, META_TREE, RELICS, RUN_TREE } from "../data.mjs";
import { ICON_OF, SHAPES } from "./icon-shapes.mjs";
import { iconMarkup, iconName } from "./icons.mjs";
import { STATUS_WORDS } from "./words.mjs";

test("everything the game can show has a drawing of its own", () => {
  for (const entry of [...CLASSES, ...ITEMS, ...RELICS, ...RUN_TREE, ...META_TREE, ...Object.keys(STATUS_WORDS)]) {
    const name = iconName(entry);
    assert.ok(SHAPES[name], `${entry.id ?? entry} has no icon`);
    assert.notEqual(name, "stone", `${entry.id ?? entry} fell back to the plain mark`);
  }
});

test("nodes of the web that share a name are drawn by what they do", () => {
  const of = (id) => iconName(META_TREE.find((node) => node.id === id));
  assert.notEqual(of("warmth-1"), of("warmth-2"));
  assert.equal(of("warmth-2"), of("gleaning-1"));
  assert.equal(of("giant-slayer"), "axe");
});

test("words are matched whole, so a bowl is not a bow", () => {
  for (const name of ["Rainbow Thing", "Bowline", "Ringing Steel", "Wardenship"]) assert.equal(iconName({ id: "zzz", name }), "stone", name);
  assert.equal(iconName({ id: "zzz", name: "Two Rings" }), "ring");
  assert.equal(iconName({ id: "zzz", name: "Zzz", family: "gold" }), "coin");
});

test("every id is mapped to a drawing that exists", () => {
  for (const [id, shape] of Object.entries(ICON_OF)) assert.ok(SHAPES[shape], `${id} asks for ${shape}`);
});

test("an unknown entry is drawn by its words, its effect or its kind, and never fails", () => {
  assert.ok(SHAPES[iconName({ id: "new-thing", name: "Gilded Shield" })]);
  assert.ok(SHAPES[iconName({ id: "zzz", name: "Zzz", effects: { health: 5 } })]);
  assert.equal(iconName({ id: "zzz", name: "Zzz" }), "stone");
  assert.match(iconMarkup("stone"), /^<svg/);
});

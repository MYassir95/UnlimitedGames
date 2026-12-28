import test from "node:test";
import assert from "node:assert/strict";
import { ITEMS } from "./data.mjs";
import { thingsInReach } from "./interact.mjs";
import { LAYOUTS } from "./controls.mjs";
import { createInput } from "../../template/src/core/input.js";

const [first, second] = ITEMS;
/** Treasure at x 0, shop at x 4 and portal at x 2, all within reach of x 2. */
const scene = (changes = {}) => ({
  player: { x: 2, z: 0, hp: 10, gold: 50, ...changes.player },
  state: { bossDefeated: true, treasure: { item: first.id, claimed: false }, shop: { item: second.id, claimed: false }, ...changes.state },
  floor: { treasure: { x: 0, y: 0 }, shop: { x: 2, y: 0 }, arena: { center: { x: 1, y: 0 } } },
  shopPrice: 40, lastFloor: false, ...changes.rest,
});
const kinds = (...args) => thingsInReach(scene(...args)).map(({ kind }) => kind);

test("the nearest thing comes first, wherever the hero stands between several", () => {
  assert.equal(kinds()[0], "portal");
  assert.equal(kinds({ player: { x: 0.5 } })[0], "treasure");
  assert.equal(kinds({ player: { x: 3.4 } })[0], "shop");
  assert.deepEqual(kinds({ player: { x: 6 } }), ["shop"]);
  assert.deepEqual(kinds({ player: { x: 9 } }), []);
});

test("claimed things, an empty shop and a portal still guarded are not offered", () => {
  assert.deepEqual(kinds({ state: { bossDefeated: false, treasure: { item: first.id, claimed: true }, shop: { item: null, claimed: false } } }), []);
});

test("a shop item the hero cannot pay for is shown with its price but refused", () => {
  const shop = (gold) => thingsInReach(scene({ player: { x: 4, gold } }))[0];
  assert.deepEqual([shop(39).price, shop(39).allowed], [40, false]);
  assert.equal(shop(40).allowed, true);
  assert.match(shop(40).action, new RegExp(`^Buy ${second.name}$`));
});

test("a hero at 0 health reaches nothing", () => {
  assert.deepEqual(kinds({ player: { hp: 0 } }), []);
});

test("holding G counts as one press, so a restocked shop does not sell twice", () => {
  for (const { bindings } of Object.values(LAYOUTS)) {
    const canvas = new EventTarget(), input = createInput(canvas, { getSize: () => ({ width: 1, height: 1 }), bindings });
    const key = (type, repeat = false) => canvas.dispatchEvent(Object.assign(new Event(type), { key: "g", code: "KeyG", repeat }));
    const step = () => { const pressed = input.wasActionPressed("interact"); input.endFrame(); return pressed; };
    key("keydown");
    assert.equal(step(), true);
    key("keydown", true);
    assert.equal(step(), false);
    key("keyup");
    key("keydown");
    assert.equal(step(), true);
    input.dispose();
  }
});

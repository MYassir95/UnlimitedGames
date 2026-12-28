import test from "node:test";
import assert from "node:assert/strict";
import { getPlayerMovement } from "../../template/src/gameplay/player.js";
import { createPointerControls, hintFor, layoutOf, LAYOUTS } from "./controls.mjs";

const setup = (layout) => { const pointer = createPointerControls(); pointer.setLayout(layout); return pointer; };

test("in the WASD layout a click attacks and never walks", () => {
  const pointer = setup("wasd");
  assert.equal(pointer.press({}), false);
  assert.deepEqual([pointer.attacking, pointer.walking, pointer.takePress(), pointer.takePress()], [true, false, true, false]);
  pointer.sync({ buttons: 0 });
  assert.equal(pointer.attacking, false);
});

test("in the click layout holding walks, and Shift attacks on the spot while it is down", () => {
  const pointer = setup("click");
  assert.equal(pointer.press({ shiftKey: false }), true);
  assert.deepEqual([pointer.walking, pointer.attacking, pointer.takePress()], [true, false, false]);
  pointer.sync({ shiftKey: true });
  assert.deepEqual([pointer.walking, pointer.attacking, pointer.takePress()], [false, true, true]);
  pointer.sync({ shiftKey: false });
  assert.deepEqual([pointer.walking, pointer.attacking], [true, false]);
  assert.equal(pointer.press({ shiftKey: true }), false);
  assert.equal(pointer.attacking, true);
});

test("holding on an enemy does not walk on once it is picked", () => {
  const pointer = setup("click");
  pointer.press({});
  pointer.pickEnemy();
  assert.deepEqual([pointer.walking, pointer.holdingEnemy], [false, true]);
});

test("when the picked enemy is gone a held button walks again, and a released one does not", () => {
  for (const held of [true, false]) {
    const pointer = setup("click");
    pointer.press({});
    pointer.pickEnemy();
    if (!held) pointer.sync({ buttons: 0 });
    pointer.dropEnemy();
    assert.deepEqual([pointer.walking, pointer.attacking, pointer.holdingEnemy], [held, false, false]);
  }
});

test("a release that happened outside the window, and a layout change, cannot leave an attack stuck", () => {
  const pointer = setup("click");
  pointer.press({ shiftKey: true });
  pointer.sync({ shiftKey: true, buttons: 0 });
  assert.equal(pointer.attacking, false);
  pointer.press({ shiftKey: true });
  pointer.setLayout("wasd");
  assert.deepEqual([pointer.attacking, pointer.takePress()], [false, false]);
});

test("unknown saved layouts fall back to WASD, and both layouts bind attack and dodge to different keys", () => {
  assert.deepEqual([layoutOf(undefined), layoutOf("toString"), layoutOf("click")], ["wasd", "wasd", "click"]);
  for (const { bindings } of Object.values(LAYOUTS)) {
    const keys = Object.values(bindings).flat();
    assert.equal(new Set(keys).size, keys.length);
    assert.ok(bindings.attack.length && bindings.dodge.length);
  }
});

test("only a hero with a shield is told about blocking, and F blocks too", () => {
  for (const [id, { bindings }] of Object.entries(LAYOUTS)) {
    const block = hintFor(id, true).filter(([, action]) => action === "block");
    assert.deepEqual(block, [["hold right click", "block"]]);
    assert.ok(bindings.block.includes("f"));
    assert.deepEqual(hintFor(id, false), LAYOUTS[id].hint);
  }
});

test("WASD moves only in the WASD layout", () => {
  for (const [id, { bindings }] of Object.entries(LAYOUTS)) {
    const input = { getBindings: () => bindings, isDown: (key) => key === "w", isActionDown: (action) => bindings[action].includes("w") };
    const { x, z } = getPlayerMovement(input, 0);
    assert.equal(Math.hypot(x, z) > 0, id === "wasd");
  }
});

const none = { pressed: false, held: false };

test("the right button blocks like the key: one press, held until it is let go", () => {
  for (const layout of ["wasd", "click"]) {
    const pointer = setup(layout);
    pointer.pressBlock();
    assert.deepEqual([pointer.attacking, pointer.walking], [false, false]);
    assert.deepEqual([pointer.block(none), pointer.block(none)], [{ pressed: true, held: true }, { pressed: false, held: true }]);
    pointer.sync({ buttons: 0 });
    assert.deepEqual(pointer.block(none), none);
    pointer.pressBlock();
    pointer.sync({ buttons: 0 });
    assert.deepEqual(pointer.block(none), { pressed: true, held: false }, "a tap between two steps still counts");
  }
});

test("the two mouse buttons do not disturb each other, whichever goes down or up first", () => {
  const pointer = setup("wasd");
  pointer.press({});
  pointer.pressBlock();
  pointer.sync({ buttons: 3 });
  assert.deepEqual([pointer.attacking, pointer.block(none).held], [true, true]);
  pointer.sync({ buttons: 2 });
  assert.deepEqual([pointer.attacking, pointer.block(none).held], [false, true]);
  pointer.press({});
  pointer.sync({ buttons: 1 });
  assert.deepEqual([pointer.attacking, pointer.block(none).held], [true, false]);
});

test("with the key and the button both down, letting go of one keeps the shield up and neither counts as a new press", () => {
  const key = { pressed: false, held: true }, held = { pressed: false, held: true }, pointer = setup("wasd");
  assert.deepEqual(pointer.block({ pressed: true, held: true }), { pressed: true, held: true });
  pointer.pressBlock();
  assert.deepEqual(pointer.block(key), held);
  assert.deepEqual(pointer.block(none), held, "key let go");
  assert.deepEqual(pointer.block({ pressed: true, held: true }), held, "key pressed again");
  pointer.sync({ buttons: 0 });
  assert.deepEqual(pointer.block(key), held, "button let go");
  assert.deepEqual(pointer.block(none), none);
});

test("losing focus or opening a menu drops the shield, and a button still down does not raise it again", () => {
  const pointer = setup("wasd");
  pointer.pressBlock();
  pointer.release();
  pointer.sync({ buttons: 2 });
  assert.deepEqual(pointer.block(none), none);
});

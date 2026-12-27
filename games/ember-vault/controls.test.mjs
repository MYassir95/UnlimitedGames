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

test("only a hero with a shield is told about blocking, with a key that blocks", () => {
  for (const [id, { bindings }] of Object.entries(LAYOUTS)) {
    const block = hintFor(id, true).filter(([, action]) => action === "block");
    assert.deepEqual(block, [["hold F", "block"]]);
    assert.ok(bindings.block.includes(block[0][0].at(-1).toLowerCase()));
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

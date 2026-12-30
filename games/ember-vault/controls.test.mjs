import test from "node:test";
import assert from "node:assert/strict";
import { getPlayerMovement } from "../../template/src/gameplay/player.js";
import { createPointerControls, layoutOf, LAYOUTS, withAbility } from "./controls.mjs";
import { withPad } from "./ui/gamepad.mjs";

test("both layouts and four gamepads share the same combat actions", () => {
  for (const { bindings, list, hint } of Object.values(LAYOUTS)) {
    const pad = withPad(bindings);
    for (const [action, key, button] of [["skill1", "q", 4], ["skill2", "e", 5], ["ultimate", "r", 3], ["attack", "v", 7], ["block", "f", 6]]) {
      assert.deepEqual(bindings[action], [key]);
      assert.deepEqual(pad[action].filter((b) => b.button === button).map((b) => b.gamepadIndex), [0, 1, 2, 3]);
    }
    for (const labels of [list, hint]) assert.ok(labels.some(([key]) => key === "C"));
  }
});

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

test("the right button holds the shield in both layouts, beside whatever the left one does", () => {
  for (const layout of ["wasd", "click"]) {
    const pointer = setup(layout);
    pointer.press({});
    pointer.pressBlock();
    const { attacking, walking } = pointer;
    assert.deepEqual([pointer.blocking, pointer.takeBlock(), pointer.takeBlock()], [true, true, false]);
    pointer.sync({ buttons: 2 });
    assert.deepEqual([pointer.blocking, pointer.attacking, pointer.walking], [true, false, false]);
    pointer.press({});
    pointer.sync({ buttons: 1 });
    assert.deepEqual([pointer.blocking, pointer.attacking, pointer.walking], [false, attacking, walking]);
    pointer.pressBlock();
    pointer.release();
    assert.deepEqual([pointer.blocking, pointer.takeBlock()], [false, false]);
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

test("WASD moves only in the WASD layout", () => {
  for (const [id, { bindings }] of Object.entries(LAYOUTS)) {
    const input = { getBindings: () => bindings, isDown: (key) => key === "w", isActionDown: (action) => bindings[action].includes("w") };
    const { x, z } = getPlayerMovement(input, 0);
    assert.equal(Math.hypot(x, z) > 0, id === "wasd");
  }
});

test("the shield's button casts a class ability once per press for a hero without a shield", () => {
  const pressed = { block: true, blockPressed: true, skill: undefined, dodge: false };
  assert.equal(withAbility(pressed, { shield: {} }), pressed);
  assert.deepEqual(withAbility(pressed, { shield: null }), { block: false, blockPressed: false, skill: "secondary", dodge: false });
  assert.equal(withAbility({ ...pressed, blockPressed: false }, { shield: null }).skill, undefined, "holding it casts nothing more");
  assert.equal(withAbility({ ...pressed, skill: "ultimate" }, { shield: null }).skill, "ultimate");
});

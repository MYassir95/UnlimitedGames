import assert from "node:assert/strict";
import test from "node:test";
import { createGamepad, createRepeater, steer, stick, withPad } from "./gamepad.mjs";
import { padNames } from "./prompts.mjs";

const view = { yaw: 0, hero: { x: 10, z: 20 }, facing: { x: 0, z: 1 } }, rest = { x: 0, y: 0, strength: 0 };
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} is not ${expected}`);

test("a resting stick wobbles without moving anything and a pushed one gives a direction", () => {
  assert.equal(stick(0.1, -0.15).strength, 0);
  assert.equal(stick(undefined, undefined).strength, 0);
  const pushed = stick(0.6, -0.8);
  near(Math.hypot(pushed.x, pushed.y), 1);
  assert.equal(stick(0, 1).strength, 1);
});

test("the hero faces the right stick, else where it walks, else where it faced", () => {
  const intent = { attack: true }, up = stick(0, -1), side = stick(1, 0);
  const walking = steer(intent, { ...view, left: up, right: rest });
  assert.equal(walking.attack, true);
  near(walking.move.x, walking.aim.x);
  near(walking.move.z, walking.aim.z);
  const strafing = steer(intent, { ...view, left: up, right: side });
  near(strafing.move.x * strafing.aim.x + strafing.move.z * strafing.aim.z, 0);
  assert.deepEqual(steer(intent, { ...view, left: rest, right: rest }).aim, view.facing);
});

test("aimed skills land in front of the hero, further out as the stick is pushed", () => {
  const reach = (right) => { const { cursor } = steer({}, { ...view, left: rest, right }); return Math.hypot(cursor.x - view.hero.x, cursor.z - view.hero.z); };
  assert.ok(reach(stick(0, -0.4)) < reach(stick(0, -1)));
});

test("a turned camera turns the sticks with it", () => {
  const { move } = steer({}, { ...view, yaw: Math.PI / 2, left: stick(0, -1), right: rest }), { move: straight } = steer({}, { ...view, left: stick(0, -1), right: rest });
  near(move.x * straight.x + move.z * straight.z, 0);
});

test("a held direction repeats after a pause, and a new one acts at once", () => {
  const repeat = createRepeater();
  assert.equal(repeat("down", 0), "down");
  assert.equal(repeat("down", 0.2), null);
  assert.equal(repeat("down", 0.4), "down");
  assert.equal(repeat("up", 0.41), "up");
  assert.equal(repeat(null, 0.5), null);
  assert.equal(repeat("up", 0.51), "up");
});

test("pad buttons join the keys of an action and leave the rest alone", () => {
  const bindings = withPad({ attack: ["e"], left: ["a"] });
  assert.equal(bindings.attack[0], "e");
  assert.ok(bindings.attack.some(({ type, button, gamepadIndex }) => type === "gamepad-button" && button === 7 && gamepadIndex === 1));
  assert.deepEqual(bindings.left, ["a"]);
});

function setup() {
  const calls = [], input = { events: [] }, pad = { id: "Pad", index: 1, connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false })) };
  const menu = Object.fromEntries(["move", "confirm", "back", "tree", "cycle", "options", "sticks"].map((name) => [name, (value) => calls.push(value === undefined ? name : `${name} ${typeof value === "object" ? "…" : value}`)]));
  let time = 0;
  const game = createGamepad({ input, menu, getPads: () => [null, pad], now: () => time });
  const step = (playing, ...buttons) => {
    time += 1 / 60;
    pad.buttons.forEach((button, index) => { button.pressed = buttons.includes(index); });
    input.events = buttons.map((button) => ({ type: "gamepadbuttondown", button }));
    calls.length = 0;
    game.update({ playing, camera: { reset: () => calls.push("reset"), zoom: () => calls.push("zoom") } });
    return [...calls];
  };
  return { step };
}

test("buttons drive menus while a screen is open and the camera while playing", () => {
  const { step } = setup();
  assert.deepEqual(step(false, 0), ["confirm"]);
  assert.deepEqual(step(false, 1), ["back"]);
  assert.deepEqual(step(false, 5), ["cycle 1"]);
  assert.deepEqual(step(false, 13), ["move down"]);
  assert.deepEqual(step(true, 0), []);
  assert.deepEqual(step(true, 15), []);
  assert.deepEqual(step(true, 13), ["zoom"]);
  assert.deepEqual(step(true, 9), ["options"]);
});

test("the press that opens a screen does nothing more in it", () => {
  const { step } = setup();
  step(true);
  assert.deepEqual(step(false, 8), []);
  assert.deepEqual(step(false, 8), ["tree"]);
});

test("prompts follow the controller's maker", () => {
  assert.equal(padNames("DualSense Wireless Controller").confirm, "Cross");
  assert.equal(padNames("Xbox 360 Controller").confirm, "A");
  assert.equal(padNames("").confirm, "A");
});

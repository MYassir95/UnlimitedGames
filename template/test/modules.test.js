import test from "node:test";
import assert from "node:assert/strict";
import { createEventBus } from "../src/core/event-bus.js";
import { intersectsAABB, intersectsAABB3D, intersectsCircle, clampAABB, clampAABB3D } from "../src/physics/index.js";
import { createScoreSystem, createRoundRules, getPlayerMovement } from "../src/gameplay/index.js";
import {
  createParticleSystem,
  createScreenShake,
  createTween,
  createTweenSystem,
  createFlashFadeSystem,
  createDomOverlay,
  EASING,
  PARTICLE_PRESETS,
} from "../src/vfx/index.js";
import { getMovementTuning } from "../src/balance/index.js";

test("physics handles overlap, edge contact, circles, and bounds", () => {
  assert.equal(intersectsAABB({ x: 0, y: 0, width: 4, height: 4 }, { x: 3, y: 3, width: 4, height: 4 }), true);
  assert.equal(intersectsAABB({ x: 0, y: 0, width: 4, height: 4 }, { x: 4, y: 0, width: 4, height: 4 }), false);
  assert.equal(intersectsCircle({ x: 0, y: 0, radius: 2 }, { x: 3, y: 0, radius: 2 }), true);
  assert.equal(intersectsAABB3D(
    { x: 0, y: 0, z: 0, width: 2, height: 2, depth: 2 },
    { x: 1, y: 1, z: 1, width: 2, height: 2, depth: 2 },
  ), true);
  assert.deepEqual(clampAABB({ x: -2, y: 20, width: 5, height: 5 }, { x: 0, y: 0, width: 20, height: 20 }), {
    box: { x: 0, y: 15, width: 5, height: 5 },
    hitX: true,
    hitY: true,
  });
  assert.deepEqual(clampAABB3D(
    { x: -2, y: 0, z: 20, width: 5, height: 5, depth: 5 },
    { x: 0, y: 0, z: 0, width: 20, height: 20, depth: 20 },
  ), {
    box: { x: 0, y: 0, z: 15, width: 5, height: 5, depth: 5 },
    hitX: true,
    hitY: false,
    hitZ: true,
  });
});

test("gameplay scoring and round rules react to bus events", () => {
  const bus = createEventBus();
  const score = createScoreSystem(bus);
  const rules = createRoundRules(bus, { targetScore: 2 });
  let wins = 0;
  bus.on("game:win", () => { wins += 1; });
  bus.emit("game:collision", { points: 1 });
  bus.emit("game:collision", { points: 1 });
  bus.emit("game:collision", { points: 1 });
  assert.equal(score.score, 3);
  assert.equal(rules.ended, true);
  assert.equal(wins, 1);
  assert.deepEqual(getPlayerMovement({ isDown: (key) => key === "w" }, 0), { x: 0, z: 1 });
  assert.deepEqual(getPlayerMovement({ isDown: (key) => key === "d" }, 0), { x: -1, z: 0 });
  score.dispose();
  rules.dispose();
});

test("particle system creates, advances, renders, and disposes particles", () => {
  const bus = createEventBus();
  const particles = createParticleSystem(bus, { count: 2, random: () => 0.5 });
  bus.emit("game:collision", { x: 10, y: 12 });
  assert.equal(particles.size, 2);
  let rendered = 0;
  particles.render({ drawBox() { rendered += 1; } });
  assert.equal(rendered, 2);
  particles.update(1);
  assert.equal(particles.size, 0);
  particles.dispose();
});

test("particle presets share a bounded pool and reuse expired slots", () => {
  const bus = createEventBus();
  const particles = createParticleSystem(bus, { count: 1, capacity: 2, random: () => 0.5 });
  assert.deepEqual(Object.keys(PARTICLE_PRESETS), ["burst", "trail", "explosion", "pickupSparkle"]);
  bus.emit("vfx:emit", { preset: "explosion", x: 1, y: 2, z: 3, count: 4 });
  assert.equal(particles.size, 2);
  assert.equal(particles.capacity, 2);
  assert.equal(particles.droppedCount, 2);
  particles.update(2);
  assert.equal(particles.size, 0);
  bus.emit("vfx:emit", { preset: "pickupSparkle", x: 0, y: 0, count: 1 });
  assert.equal(particles.size, 1);
  bus.emit("vfx:emit", {
    preset: "trail", x: 5, y: 0, z: 0, direction: { x: 1, y: 0, z: 0 }, count: 1,
  });
  const rendered = [];
  particles.render({ drawBox(box) { rendered.push({ ...box }); } });
  assert.equal(rendered.length, 2);
  assert.ok(rendered[1].x < 5);
  particles.dispose();
  bus.emit("vfx:emit", { preset: "burst", x: 0, y: 0 });
  assert.equal(particles.size, 0);
});

test("tweens support named easing and event-driven completion", () => {
  const tween = createTween({ from: 0, to: 10, duration: 1 });
  assert.equal(tween.update(0.5), 5);
  assert.equal(tween.done, false);
  assert.equal(tween.update(0.5), 10);
  assert.equal(tween.done, true);
  const eased = createTween({ from: 0, to: 10, duration: 1, ease: "easeOutQuad" });
  assert.equal(eased.update(0.5), 7.5);
  assert.equal(EASING.easeInQuad(0.5), 0.25);

  const tweenBus = createEventBus();
  const tweens = createTweenSystem(tweenBus);
  const completed = [];
  tweenBus.on("vfx:tween:complete", (event) => completed.push(event));
  tweenBus.emit("vfx:tween", { id: "fade", from: 0, to: 1, duration: 1 });
  tweens.update(0.5);
  assert.equal(tweens.get("fade").value, 0.5);
  tweens.update(0.5);
  tweens.update(0.5);
  assert.deepEqual(completed, [{ id: "fade", value: 1 }]);
  tweens.dispose();
});

test("screen shake accumulates trauma and decays through the legacy interface", () => {
  const bus = createEventBus();
  const shake = createScreenShake(bus, { random: () => 1 });
  bus.emit("vfx:shake", { magnitude: 0.12, duration: 0.5 });
  shake.update(0.25);
  assert.equal(shake.offset.x, 0.06);
  bus.emit("vfx:shake", { magnitude: 0.12, duration: 0.5 });
  shake.update(0);
  assert.equal(shake.offset.x, 0.18);
  shake.update(0.5);
  assert.deepEqual(shake.offset, { x: 0, y: 0, z: 0 });
  shake.dispose();
});

test("flash and fade events update state and an optional DOM overlay", () => {
  const bus = createEventBus();
  const effects = createFlashFadeSystem(bus);
  const style = {
    position: "", inset: "", pointerEvents: "", zIndex: "",
    opacity: "0.5", backgroundColor: "red", transition: "",
  };
  const originalStyles = { ...style };
  const overlay = createDomOverlay(bus, {
    element: { style, getBoundingClientRect() {} },
  });
  bus.emit("vfx:flash", { color: "#ffffff", opacity: 0.8, duration: 1, ease: "linear" });
  effects.update(0.5);
  assert.equal(effects.state.opacity, 0.4);
  assert.equal(effects.state.active, true);
  assert.equal(style.backgroundColor, "#ffffff");
  assert.equal(style.opacity, "0");

  bus.emit("vfx:fade", { color: "#000000", from: 0.4, to: 1, duration: 1, ease: "linear" });
  effects.update(1);
  assert.equal(effects.state.opacity, 1);
  assert.equal(effects.state.active, false);
  assert.equal(style.opacity, "1");
  overlay.dispose();
  assert.deepEqual(style, originalStyles);
  effects.dispose();
});

test("balance curve is bounded and increases the round target", () => {
  assert.equal(getMovementTuning(2).speed, 5.75);
  assert.equal(getMovementTuning(2).targetScore, 10);
  assert.equal(getMovementTuning(99).speed, 12);
});

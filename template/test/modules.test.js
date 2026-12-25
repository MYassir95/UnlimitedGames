import test from "node:test";
import assert from "node:assert/strict";
import { createEventBus } from "../src/core/event-bus.js";
import { intersectsAABB, intersectsAABB3D, intersectsCircle, clampAABB, clampAABB3D } from "../src/physics/index.js";
import {
  createComboSystem,
  createEnemy,
  createHazard,
  createLivesSystem,
  createObjectiveSystem,
  createPickup,
  createPlayerController,
  createRoundRules,
  createScoreSystem,
  getPlayerMovement,
} from "../src/gameplay/index.js";
import { createParticleSystem, createScreenShake, createTween } from "../src/vfx/index.js";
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
  let winPayload;
  const scoreEvents = [];
  bus.on("game:win", (payload) => {
    wins += 1;
    winPayload = payload;
  });
  bus.on("game:score", (payload) => scoreEvents.push(payload));
  bus.emit("game:collision", { points: 1 });
  bus.emit("game:collision", { points: 1 });
  bus.emit("game:collision", { points: 1 });
  assert.equal(score.score, 3);
  assert.equal(rules.ended, true);
  assert.equal(wins, 1);
  assert.deepEqual(winPayload, { score: 2 });
  assert.deepEqual(scoreEvents[scoreEvents.length - 1], { score: 3 });
  assert.deepEqual(getPlayerMovement({ isDown: (key) => key === "w" }, 0), { x: 0, z: 1 });
  assert.deepEqual(getPlayerMovement({ isDown: (key) => key === "d" }, 0), { x: -1, z: 0 });
  score.dispose();
  rules.dispose();
});

test("player controller emits normalized, speed-scaled movement", () => {
  const bus = createEventBus();
  const input = { isDown: (key) => key === "w" || key === "d" };
  const controller = createPlayerController(bus, { input, getYaw: () => 0, speed: 2 });
  const movements = [];
  bus.on("game:player-move", (movement) => movements.push(movement));

  assert.deepEqual(controller.update(0.25), { x: -Math.SQRT2, z: Math.SQRT2 });
  assert.deepEqual(movements, [{ x: -Math.SQRT2, z: Math.SQRT2, deltaSeconds: 0.25 }]);
  assert.deepEqual(controller.movement, { x: -Math.SQRT2, z: Math.SQRT2 });
});

test("combo bonuses integrate with scoring and expire through fixed updates", () => {
  const bus = createEventBus();
  const score = createScoreSystem(bus);
  const combo = createComboSystem(bus, { windowSeconds: 0.5 });
  bus.emit("game:collision", { points: 1 });
  bus.emit("game:collision", { points: 1 });

  assert.equal(score.score, 3);
  assert.equal(combo.count, 2);
  assert.equal(combo.multiplier, 2);
  combo.update(0.5);
  assert.equal(combo.count, 0);
  assert.equal(combo.multiplier, 1);
  combo.dispose();
  score.dispose();
});

test("objectives gate round wins and duplicate objective IDs count once", () => {
  const bus = createEventBus();
  const score = createScoreSystem(bus);
  const rules = createRoundRules(bus, { targetScore: 2, targetObjectives: 1 });
  const objectives = createObjectiveSystem(bus, { target: 1 });
  let wins = 0;
  bus.on("game:win", () => { wins += 1; });

  bus.emit("game:collision", { points: 1 });
  bus.emit("game:collision", { points: 1 });
  assert.equal(rules.ended, false);
  bus.emit("game:objective-complete", { id: "exit" });
  bus.emit("game:objective-complete", { id: "exit" });

  assert.equal(objectives.completed, 1);
  assert.equal(objectives.complete, true);
  assert.equal(rules.ended, true);
  assert.equal(wins, 1);
  objectives.dispose();
  rules.dispose();
  score.dispose();
});

test("lives emit one loss at zero and can be reset", () => {
  const bus = createEventBus();
  const lives = createLivesSystem(bus, { lives: 2 });
  const rules = createRoundRules(bus, { targetScore: 100 });
  let losses = 0;
  bus.on("game:lose", () => { losses += 1; });
  bus.on("game:lives", ({ lives: remaining }) => {
    if (remaining === 0) bus.emit("game:damage", { source: "reentrant" });
  });

  bus.emit("game:damage", { source: "hazard" });
  bus.emit("game:damage", { amount: 2, source: "enemy" });
  bus.emit("game:damage", { source: "hazard" });
  assert.equal(lives.lives, 0);
  assert.equal(lives.ended, true);
  assert.equal(rules.ended, true);
  assert.equal(losses, 1);

  lives.reset(3);
  rules.reset();
  assert.equal(lives.lives, 3);
  assert.equal(lives.ended, false);
  lives.dispose();
  rules.dispose();
});

test("pickups, hazards, and enemies react to bus events", () => {
  const bus = createEventBus();
  const score = createScoreSystem(bus);
  const lives = createLivesSystem(bus, { lives: 5 });
  const pickup = createPickup(bus, { id: "coin", points: 4 });
  const hazard = createHazard(bus, { id: "spikes", damage: 2 });
  const enemy = createEnemy(bus, { id: "slime", health: 2, damage: 1, points: 3 });
  let retriedDefeatedEnemy = false;
  bus.on("game:enemy-damaged", ({ health }) => {
    if (health === 0 && !retriedDefeatedEnemy) {
      retriedDefeatedEnemy = true;
      enemy.hit();
    }
  });

  bus.emit("game:collision", { entityId: "coin", points: 0 });
  bus.emit("game:collision", { entityId: "coin", points: 0 });
  bus.emit("game:collision", { entityId: "spikes", points: 0 });
  bus.emit("game:collision", { entityId: "slime", points: 0 });
  assert.equal(pickup.collected, true);
  assert.equal(score.score, 4);
  assert.equal(lives.lives, 2);

  enemy.hit();
  enemy.hit();
  assert.equal(enemy.health, 0);
  assert.equal(enemy.defeated, true);
  assert.equal(score.score, 7);
  assert.equal(enemy.hit(), false);
  pickup.dispose();
  hazard.dispose();
  enemy.dispose();
  lives.dispose();
  score.dispose();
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

test("VFX tween and screen shake decay through their public interfaces", () => {
  const tween = createTween({ from: 0, to: 10, duration: 1 });
  assert.equal(tween.update(0.5), 5);
  assert.equal(tween.done, false);
  assert.equal(tween.update(0.5), 10);
  assert.equal(tween.done, true);

  const bus = createEventBus();
  const shake = createScreenShake(bus, { random: () => 1 });
  bus.emit("vfx:shake", { magnitude: 0.12, duration: 0.5 });
  shake.update(0.25);
  assert.equal(shake.offset.x, 0.06);
  shake.update(0.25);
  assert.deepEqual(shake.offset, { x: 0, y: 0, z: 0 });
  shake.dispose();
});

test("balance curve is bounded and increases the round target", () => {
  assert.equal(getMovementTuning(2).speed, 5.75);
  assert.equal(getMovementTuning(2).targetScore, 10);
  assert.equal(getMovementTuning(99).speed, 12);
});

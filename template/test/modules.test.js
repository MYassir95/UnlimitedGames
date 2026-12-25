import test from "node:test";
import assert from "node:assert/strict";
import { createEventBus } from "../src/core/event-bus.js";
import {
  intersectsAABB,
  intersectsAABB3D,
  intersectsCircle,
  clampAABB,
  clampAABB3D,
  intersectsSphere3D,
  intersectsSphereAABB3D,
  raycastAABB3D,
  raycastSphere3D,
  createSpatialGrid,
  resolveAABB3D,
  applyGravity,
  applyFriction,
  integrateVelocity,
  integratePosition,
  stepPhysics,
  createTriggerTracker,
} from "../src/physics/index.js";
import { createScoreSystem, createRoundRules, getPlayerMovement } from "../src/gameplay/index.js";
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

test("physics tests 3D spheres against spheres and AABBs", () => {
  assert.equal(intersectsSphere3D(
    { x: 0, y: 0, z: 0, radius: 2 },
    { x: 3, y: 0, z: 0, radius: 2 },
  ), true);
  assert.equal(intersectsSphere3D(
    { x: 0, y: 0, z: 0, radius: 1 },
    { x: 2, y: 0, z: 0, radius: 1 },
  ), false);
  assert.equal(intersectsSphereAABB3D(
    { x: 2, y: 0.5, z: 0.5, radius: 1 },
    { x: 0, y: 0, z: 0, width: 1, height: 1, depth: 1 },
  ), false);
  assert.throws(() => intersectsSphere3D(
    { x: 0, y: 0, z: 0, radius: -1 },
    { x: 0, y: 0, z: 0, radius: 1 },
  ), RangeError);
});

test("3D raycasts return nearest forward hit point and normal", () => {
  const ray = { origin: { x: -2, y: 0.5, z: 0.5 }, direction: { x: 5, y: 0, z: 0 } };
  const box = { x: 0, y: 0, z: 0, width: 1, height: 1, depth: 1 };
  assert.deepEqual(raycastAABB3D(ray, box), {
    distance: 2,
    point: { x: 0, y: 0.5, z: 0.5 },
    normal: { x: -1, y: 0, z: 0 },
  });
  assert.deepEqual(raycastSphere3D(ray, { x: 1, y: 0.5, z: 0.5, radius: 0.5 }), {
    distance: 2.5,
    point: { x: 0.5, y: 0.5, z: 0.5 },
    normal: { x: -1, y: 0, z: 0 },
  });
  assert.equal(raycastAABB3D(ray, box, { maxDistance: 1 }), null);
  assert.throws(() => raycastSphere3D(
    { origin: { x: 0, y: 0, z: 0 }, direction: { x: 0, y: 0, z: 0 } },
    { x: 0, y: 0, z: 0, radius: 1 },
  ), RangeError);
});

test("spatial grid returns stable broadphase candidates without duplicate pairs", () => {
  const grid = createSpatialGrid({ cellSize: 2 });
  grid.insert("a", { x: 0, y: 0, z: 0, width: 3, height: 1, depth: 1 });
  grid.insert("b", { x: 2, y: 0, z: 0, width: 1, height: 1, depth: 1 });
  grid.insert("c", { x: 20, y: 0, z: 0, width: 1, height: 1, depth: 1 });
  assert.deepEqual(grid.query({ x: 2, y: 0, z: 0, width: 1, height: 1, depth: 1 }), ["a", "b"]);
  assert.deepEqual(grid.pairs(), [{ a: "a", b: "b" }]);
  grid.insert("b", { x: 20, y: 0, z: 0, width: 1, height: 1, depth: 1 });
  assert.deepEqual(grid.pairs(), [{ a: "c", b: "b" }]);
  assert.equal(grid.remove("a"), true);
  assert.equal(grid.size, 2);
});

test("AABB resolution separates overlaps and removes or reflects inward velocity", () => {
  const a = { x: 0, y: 0, z: 0, width: 2, height: 2, depth: 2 };
  const b = { x: 1, y: 0, z: 0, width: 2, height: 2, depth: 2 };
  assert.deepEqual(resolveAABB3D(a, b, {
    velocity: { x: 3, y: 0, z: 0 },
    restitution: 0.5,
  }), {
    box: { ...a, x: -1 },
    velocity: { x: -1.5, y: 0, z: 0 },
    normal: { x: -1, y: 0, z: 0 },
    depth: 1,
    collided: true,
  });
  assert.equal(resolveAABB3D(a, { ...b, x: 2 }).collided, false);
});

test("movement helpers integrate only fixed steps deterministically", () => {
  assert.deepEqual(applyGravity({ x: 0, y: 2, z: 0 }, { x: 0, y: -4, z: 0 }, 0.5), {
    x: 0, y: 0, z: 0,
  });
  assert.deepEqual(applyFriction({ x: 2, y: -2, z: 0 }, 0.5, 1), {
    x: 1, y: -1, z: 0,
  });
  assert.deepEqual(integrateVelocity({ x: 1, y: 0, z: 0 }, { x: 2, y: 0, z: 0 }, 0.5), {
    x: 2, y: 0, z: 0,
  });
  assert.deepEqual(integratePosition({ x: 0, y: 1, z: 0 }, { x: 2, y: 0, z: 0 }, 0.5), {
    x: 1, y: 1, z: 0,
  });
  const body = {
    x: 0, y: 1, z: 0, width: 1, height: 1, depth: 1,
    velocity: { x: 2, y: 0, z: 0 },
  };
  const options = { fixedStep: 0.5, gravity: { x: 0, y: -2, z: 0 } };
  const stepped = stepPhysics([body], 0.5, options);
  assert.deepEqual(stepped, stepPhysics([body], 0.5, options));
  assert.deepEqual(stepped[0], {
    ...body,
    x: 1,
    y: 0.5,
    velocity: { x: 2, y: -1, z: 0 },
  });
  assert.throws(() => stepPhysics([body], 0.25, options), RangeError);
});

test("trigger tracker reports enter, stay, exit, and reset transitions", () => {
  const tracker = createTriggerTracker();
  const entities = [{ id: "player", bounds: { x: 0, y: 0, z: 0, width: 1, height: 1, depth: 1 } }];
  const triggers = [{ id: "goal", bounds: { x: 0.5, y: 0, z: 0, width: 1, height: 1, depth: 1 } }];
  assert.deepEqual(tracker.update(entities, triggers), {
    entered: [{ entityId: "player", triggerId: "goal" }],
    exited: [],
    overlaps: [{ entityId: "player", triggerId: "goal" }],
  });
  assert.deepEqual(tracker.update(entities, triggers).entered, []);
  const outside = [{ ...entities[0], bounds: { ...entities[0].bounds, x: 3 } }];
  assert.deepEqual(tracker.update(outside, triggers), {
    entered: [],
    exited: [{ entityId: "player", triggerId: "goal" }],
    overlaps: [],
  });
  tracker.reset();
  assert.deepEqual(tracker.update(entities, triggers).entered, [{ entityId: "player", triggerId: "goal" }]);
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

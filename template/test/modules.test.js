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
import {
  DEMO_CONFIG,
  GAME_CONFIG_SCHEMA,
  LEVELS,
  SCENE_IDS,
  SCENE_TRANSITIONS,
  createDemoLevel,
  createGameConfig,
  createLevelLoader,
  createSceneFlow,
  formatTimer,
  loadLevel,
  updateHud,
  validateGameConfig,
} from "../src/design/index.js";
import { createSceneManager } from "../src/core/scene-manager.js";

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

  const movement = controller.update(0.25);
  assert.ok(Math.abs(movement.x + Math.SQRT2) < 1e-12);
  assert.ok(Math.abs(movement.z - Math.SQRT2) < 1e-12);
  assert.equal(movements.length, 1);
  assert.ok(Math.abs(movements[0].x + Math.SQRT2) < 1e-12);
  assert.ok(Math.abs(movements[0].z - Math.SQRT2) < 1e-12);
  assert.equal(movements[0].deltaSeconds, 0.25);
  assert.ok(Math.abs(controller.movement.x + Math.SQRT2) < 1e-12);
  assert.ok(Math.abs(controller.movement.z - Math.SQRT2) < 1e-12);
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

test("design configuration preserves demo defaults and rejects invalid overrides", () => {
  assert.equal(DEMO_CONFIG.playerSize, 0.7);
  assert.equal(DEMO_CONFIG.targetSize, 0.9);
  assert.equal(DEMO_CONFIG.width, 800);
  assert.equal(DEMO_CONFIG.renderer, "3d");
  assert.equal(Object.isFrozen(DEMO_CONFIG), true);
  assert.equal(GAME_CONFIG_SCHEMA.additionalProperties, false);
  assert.equal(validateGameConfig(createGameConfig({ startingLives: 3 })), true);
  assert.equal(createGameConfig({ renderer: "2d" }).renderer, "2d");
  assert.throws(() => createGameConfig({ targetSize: 0 }), /targetSize.*greater than 0/);
  assert.throws(() => createGameConfig({ renderer: "canvas" }), /renderer.*one of/);
  assert.throws(() => createGameConfig({ unexpected: true }), /unknown property "unexpected"/);
});

test("player movement honors configured action bindings", () => {
  const input = {
    isDown: () => false,
    isActionDown: (action) => action === "moveRight",
    getBindings: () => ({ moveUp: ["i"], moveDown: ["k"], moveLeft: ["j"], moveRight: ["l"] }),
  };
  const movement = getPlayerMovement(input, Math.PI);
  assert.equal(movement.x, 1);
  assert.ok(Math.abs(movement.z) < 1e-12);
});

test("level loader validates, lists, and returns independent copies of example levels", () => {
  assert.equal(LEVELS.length, 3);
  const loader = createLevelLoader();
  assert.deepEqual(loader.list().map(({ id }) => id), ["demo", "tight-corners", "wide-arena"]);
  const firstLoad = loader.load("demo");
  firstLoad.target.x = 100;
  assert.notEqual(loader.load("demo").target.x, 100);
  assert.deepEqual(loadLevel("demo").target, createDemoLevel().target);
  assert.throws(() => loader.load("missing"), /Unknown level "missing"/);
  assert.throws(() => createLevelLoader([{ id: "broken" }]), /Invalid level/);
  assert.throws(() => createDemoLevel(0), /finite positive number/);
});

test("HUD updates optional status, timer, message, and overlay accessibly", () => {
  const selectors = ["#game-title", "#score", "#health", "#lives", "#timer", "#message", "#overlay"];
  const nodes = new Map(selectors.map((selector) => [selector, {
    textContent: "",
    hidden: false,
    attributes: {},
    setAttribute(name, value) { this.attributes[name] = value; },
  }]));
  const hud = { querySelector(selector) { return nodes.get(selector) ?? null; } };

  updateHud(hud, {
    score: 12,
    title: "Ready",
    health: 2,
    lives: 3,
    timer: 60.2,
    message: "Collect the key",
    overlay: "Paused",
  });
  assert.equal(nodes.get("#score").textContent, "Score: 12");
  assert.equal(nodes.get("#health").textContent, "Health: 2");
  assert.equal(nodes.get("#lives").textContent, "Lives: 3");
  assert.equal(nodes.get("#timer").textContent, "Time: 1:01");
  assert.equal(nodes.get("#overlay").textContent, "Paused");
  assert.equal(nodes.get("#overlay").hidden, false);

  updateHud(hud, { score: 0 });
  assert.equal(nodes.get("#timer").hidden, true);
  assert.equal(nodes.get("#overlay").attributes["aria-hidden"], "true");
  assert.equal(formatTimer(0), "0:00");
  assert.throws(() => formatTimer(-1), /non-negative number/);
});

test("scene flow permits defined transitions and rejects invalid scene changes", () => {
  const manager = createSceneManager();
  for (const name of Object.values(SCENE_IDS)) manager.add(name, {});
  const flow = createSceneFlow(manager);

  assert.equal(flow.start(), SCENE_IDS.menu);
  assert.equal(flow.canTransition(SCENE_IDS.play), true);
  assert.equal(flow.transition(SCENE_IDS.play), SCENE_IDS.play);
  assert.equal(flow.transition(SCENE_IDS.pause), SCENE_IDS.pause);
  assert.equal(flow.transition(SCENE_IDS.play), SCENE_IDS.play);
  assert.equal(flow.transition(SCENE_IDS.win), SCENE_IDS.win);
  assert.equal(flow.canTransition(SCENE_IDS.pause), false);
  assert.throws(() => flow.transition(SCENE_IDS.pause), /not allowed/);
  assert.deepEqual(SCENE_TRANSITIONS[SCENE_IDS.gameOver], [SCENE_IDS.play, SCENE_IDS.menu]);
});

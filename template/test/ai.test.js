import test from "node:test";
import assert from "node:assert/strict";
import {
  BEHAVIOR_STATUS,
  ENEMY_BRAIN_CONFIGS,
  arrive,
  canHear,
  canSee,
  createAction,
  createAggroLeash,
  createBossPhaseController,
  createCondition,
  createEnemyBrain,
  createFlowField,
  createInverter,
  createPathCache,
  createSelector,
  createSequence,
  createStateMachine,
  createWander,
  findPath,
  flee,
  obstacleAvoidance,
  seek,
  separation,
} from "../src/ai/index.js";

function createBus() {
  const listeners = new Map();
  return {
    on(name, listener) {
      const current = listeners.get(name) ?? [];
      current.push(listener);
      listeners.set(name, current);
    },
    emit(name, payload) {
      for (const listener of listeners.get(name) ?? []) listener(payload);
    },
  };
}

function createTilemap(width, height) {
  return { width, height, tileSize: 16, layers: [{ name: "ground", data: Array(width * height).fill(0) }] };
}

test("state machine runs lifecycle callbacks, transitions, and emits namespaced events", () => {
  const bus = createBus();
  const calls = [];
  const events = [];
  bus.on("ai:state-changed", (event) => events.push(event));
  const machine = createStateMachine({
    initial: "idle",
    context: { updates: 0 },
    bus,
    states: {
      idle: {
        enter: () => calls.push("enter idle"),
        update(context, deltaSeconds) { context.updates += deltaSeconds; },
        exit: () => calls.push("exit idle"),
      },
      chase: { enter: () => calls.push("enter chase") },
    },
  });

  machine.update(0.25);
  assert.equal(machine.context.updates, 0.25);
  assert.equal(machine.transition("idle"), false);
  assert.equal(machine.transition("chase", { target: "player" }), true);
  assert.equal(machine.current, "chase");
  assert.deepEqual(calls, ["enter idle", "exit idle", "enter chase"]);
  assert.deepEqual(events, [{
    previous: "idle", current: "chase", payload: { target: "player" },
  }]);
  machine.dispose();
  assert.throws(() => machine.update(0.1), /disposed/);
});

test("behavior tree composites remember running children and reset on completion", () => {
  let attempts = 0;
  const sequence = createSequence([
    createCondition((context) => context.ready),
    createAction(() => {
      attempts += 1;
      return attempts === 1 ? BEHAVIOR_STATUS.RUNNING : BEHAVIOR_STATUS.SUCCESS;
    }),
  ]);
  assert.equal(sequence.tick({ ready: true }), BEHAVIOR_STATUS.RUNNING);
  assert.equal(sequence.tick({ ready: true }), BEHAVIOR_STATUS.SUCCESS);
  assert.equal(sequence.tick({ ready: false }), BEHAVIOR_STATUS.FAILURE);
  assert.equal(attempts, 2);

  const selector = createSelector([
    createCondition(() => false),
    createInverter(createCondition(() => false)),
  ]);
  assert.equal(selector.tick({}), BEHAVIOR_STATUS.SUCCESS);
});

test("steering behaviors return bounded movement vectors and use injected wander randomness", () => {
  const agent = { position: { x: 0, y: 0 }, velocity: { x: 0, y: 0 }, maxSpeed: 2 };
  const seekForce = seek(agent, { x: 3, y: 4 });
  assert.ok(Math.abs(seekForce.x - 1.2) < 1e-12);
  assert.ok(Math.abs(seekForce.y - 1.6) < 1e-12);
  assert.deepEqual(flee(agent, { x: 1, y: 0 }), { x: -2, y: 0 });
  assert.deepEqual(arrive(agent, { x: 2, y: 0 }, { slowRadius: 4 }), { x: 1, y: 0 });
  assert.deepEqual(separation(agent, [{ position: { x: 0.5, y: 0 } }]), { x: -2, y: 0 });
  assert.ok(obstacleAvoidance(
    { ...agent, velocity: { x: 1, y: 0 }, forward: { x: 1, y: 0 } },
    [{ position: { x: 2, y: 0.2 }, radius: 0.5 }],
  ).y < 0);
  const wander = createWander({ distance: 2, radius: 1, jitter: 2, rng: () => 0.5 });
  assert.deepEqual(wander(agent, 1), { x: 2, y: 0 });
  assert.throws(() => createWander({ rng: () => 1 })(agent), /\[0, 1\)/);
});

test("perception applies cone and hearing ranges; aggro state observes its leash", () => {
  const observer = { position: { x: 0, y: 0 }, forward: { x: 1, y: 0 } };
  assert.equal(canSee(observer, { position: { x: 3, y: 0 } }, { range: 5 }), true);
  assert.equal(canSee(observer, { position: { x: 0, y: 2 } }, { range: 5 }), false);
  assert.equal(canHear(observer, { position: { x: 0, y: 3 } }, 3), true);

  const bus = createBus();
  const events = [];
  bus.on("ai:aggro:acquired", (event) => events.push(event));
  bus.on("ai:aggro:lost", (event) => events.push(event));
  const aggro = createAggroLeash({ aggroRange: 3, leashRange: 5, bus });
  assert.equal(aggro.update({ x: 0, y: 0 }, { x: 2, y: 0 }).aggro, true);
  assert.equal(aggro.update({ x: 0, y: 0 }, { x: 6, y: 0 }).aggro, false);
  assert.deepEqual(events.map(({ reason }) => reason ?? "acquired"), ["acquired", "leash"]);
});

test("A* smooths grid routes, prevents diagonal corner cutting, and caches copies", () => {
  const tilemap = createTilemap(5, 5);
  const isBlocked = (x, y) => x === 2 && y < 4;
  const start = { x: 0, y: 2 };
  const goal = { x: 4, y: 2 };
  const route = findPath(tilemap, start, goal, { isBlocked, smooth: false });
  assert.ok(route.length > 5);
  assert.deepEqual(route[0], start);
  assert.deepEqual(route.at(-1), goal);
  assert.ok(route.every(({ x, y }) => !isBlocked(x, y)));
  const smoothed = findPath(tilemap, start, goal, { isBlocked, smooth: true });
  assert.ok(smoothed.length < route.length);
  assert.deepEqual(smoothed.at(-1), goal);

  const cornerMap = createTilemap(2, 2);
  const cornerBlocked = (x, y) => (x === 1 && y === 0) || (x === 0 && y === 1);
  assert.equal(findPath(cornerMap, { x: 0, y: 0 }, { x: 1, y: 1 }, {
    isBlocked: cornerBlocked, diagonal: true,
  }), null);

  const cache = createPathCache({ maxEntries: 2 });
  const first = cache.findPath(tilemap, start, goal, { isBlocked, smooth: false });
  first[0].x = 99;
  assert.deepEqual(cache.findPath(tilemap, start, goal, { isBlocked, smooth: false }), route);
  assert.equal(cache.size, 1);
  let worldBlocked = false;
  const dynamicBlocked = () => worldBlocked;
  assert.ok(cache.findPath(tilemap, start, goal, { isBlocked: dynamicBlocked }));
  worldBlocked = true;
  assert.equal(cache.findPath(tilemap, start, goal, {
    isBlocked: dynamicBlocked, smooth: false, revision: 1,
  }), null);
  assert.equal(cache.size, 2);
  cache.clear();
  assert.equal(cache.size, 0);
});

test("flow field routes many agents around obstacles toward its target", () => {
  const tilemap = createTilemap(5, 5);
  const isBlocked = (x, y) => x === 2 && y < 4;
  const field = createFlowField(tilemap, { x: 4, y: 2 }, { isBlocked });
  assert.equal(field.costAt(4, 2), 0);
  assert.ok(Number.isFinite(field.costAt(0, 2)));
  assert.equal(field.costAt(2, 2), Infinity);
  assert.deepEqual(field.nextStep(2, 4), { x: 3, y: 4 });
  assert.deepEqual(field.directionAt(4, 2), { x: 0, y: 0 });
  assert.equal(field.nextStep(-1, 0), null);
});

test("brain configs are independent data and boss phases emit on threshold changes", () => {
  assert.deepEqual(Object.keys(ENEMY_BRAIN_CONFIGS), [
    "meleeChaser", "rangedKiter", "patroller", "bossPhases",
  ]);
  const brain = createEnemyBrain("meleeChaser", { movement: { speed: 4 } });
  assert.equal(brain.movement.speed, 4);
  assert.equal(ENEMY_BRAIN_CONFIGS.meleeChaser.movement.speed, 3);
  assert.throws(() => createEnemyBrain("unknown"), /unknown enemy brain/);

  const bus = createBus();
  const changes = [];
  bus.on("ai:boss:phase-changed", (event) => changes.push(event));
  const boss = createBossPhaseController({ bus });
  assert.equal(boss.update(100, 100).id, "phase-1");
  assert.equal(boss.update(50, 100).id, "phase-2");
  assert.equal(boss.update(20, 100).id, "phase-3");
  assert.equal(changes.length, 3);
  assert.equal(changes[0].previous, null);
  assert.equal(changes[2].healthRatio, 0.2);
});

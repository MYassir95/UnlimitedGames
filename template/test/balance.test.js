import test from "node:test";
import assert from "node:assert/strict";
import {
  BALANCE_SCHEMA,
  BALANCE_TABLES,
  createAdaptiveDifficulty,
  createBalanceConfig,
  createBalanceTuningOverlay,
  createDifficultyCurve,
  getMovementTuning,
  simulateDifficultyCurve,
  validateBalanceConfig,
} from "../src/balance/index.js";

test("balance tables are reusable, validated, and isolated from defaults", () => {
  assert.equal(Object.isFrozen(BALANCE_TABLES.enemies.grunt), true);
  assert.deepEqual(BALANCE_TABLES.player, { movementSpeed: 5, maxHealth: 3 });
  assert.equal(BALANCE_SCHEMA.type, "object");
  assert.equal(validateBalanceConfig(BALANCE_TABLES).valid, true);

  const config = createBalanceConfig({ player: { movementSpeed: 7 } });
  config.player.movementSpeed = 9;
  assert.equal(BALANCE_TABLES.player.movementSpeed, 5);
  assert.equal(createBalanceConfig({ player: { movementSpeed: 7 } }).player.movementSpeed, 7);
  assert.throws(() => createBalanceConfig({ player: { maxHealth: 1.5 } }), /maxHealth: must be an integer/);
  assert.throws(() => createBalanceConfig({ spawnRates: { initialPerSecond: 3 } }), /maxPerSecond: must be at least/);
  assert.throws(() => createBalanceConfig(JSON.parse('{"__proto__":{"unexpected":true}}')), /__proto__: is not allowed/);
  assert.equal({}.unexpected, undefined);
  assert.equal(validateBalanceConfig({ ...BALANCE_TABLES, unexpected: true }).valid, false);
});

test("movement tuning retains the existing defaults and bounds", () => {
  assert.deepEqual(getMovementTuning(2), { speed: 5.75, targetScore: 10 });
  assert.equal(getMovementTuning(99).speed, 12);
});

test("difficulty curves clamp progress and preserve their requested endpoints", () => {
  for (const type of ["linear", "exponential", "stepped", "ease"]) {
    const curve = createDifficultyCurve({ type, from: 2, to: 12 });
    assert.equal(curve(0), 2);
    assert.equal(curve(1), 12);
    assert.equal(curve(-1), 2);
    assert.equal(curve(2), 12);
  }
  assert.equal(createDifficultyCurve({ type: "stepped", steps: 4 })(0.49), 0.25);
  assert.equal(createDifficultyCurve({ type: "ease" })(0.5), 0.5);
  assert.equal(Number.isFinite(createDifficultyCurve({ type: "exponential", rate: 1000 })(0.99)), true);
  assert.throws(() => createDifficultyCurve({ type: "unknown" }), /Unknown difficulty curve/);
  assert.throws(() => createDifficultyCurve({ type: "stepped", steps: 0 }), /positive integer/);
});

test("headless curve simulation includes the exact endpoint and caps sample count", () => {
  assert.deepEqual(simulateDifficultyCurve(
    { type: "linear", from: 0, to: 10 },
    { duration: 5, stepSeconds: 2 },
  ), [
    { time: 0, progress: 0, value: 0 },
    { time: 2, progress: 0.4, value: 4 },
    { time: 4, progress: 0.8, value: 8 },
    { time: 5, progress: 1, value: 10 },
  ]);
  assert.throws(() => simulateDifficultyCurve({}, { duration: 100, stepSeconds: 0.001 }), /sample limit/);
});

test("adaptive difficulty responds to success metrics within bounded multipliers", () => {
  const adaptive = createAdaptiveDifficulty({ responseRate: 1 });
  assert.ok(adaptive.update({ successRate: 1 }) > 1);
  const harderMultiplier = adaptive.value;
  assert.equal(adaptive.apply(10), 10 * harderMultiplier);
  assert.ok(adaptive.update({ successRate: 0 }, 1) < harderMultiplier);
  assert.equal(adaptive.update({ successRate: 0 }, 0), adaptive.value);
  assert.equal(adaptive.reset(), 1);
  assert.throws(() => adaptive.update({ successRate: 2 }), /between 0 and 1/);
});

class FakeElement {
  constructor(tagName, ownerDocument) {
    this.tagName = tagName.toUpperCase();
    this.ownerDocument = ownerDocument;
    this.dataset = {};
    this.attributes = {};
    this.children = [];
    this.listeners = new Map();
    this.style = {};
    this.hidden = false;
    this.value = "";
    this.parentNode = null;
    this.textContent = "";
  }

  setAttribute(name, value) {
    this.attributes[name] = value;
  }

  appendChild(child) {
    this.children.push(child);
    child.parentNode = this;
    return child;
  }

  removeChild(child) {
    this.children.splice(this.children.indexOf(child), 1);
    child.parentNode = null;
    return child;
  }

  addEventListener(name, listener) {
    if (!this.listeners.has(name)) this.listeners.set(name, new Set());
    this.listeners.get(name).add(listener);
  }

  removeEventListener(name, listener) {
    this.listeners.get(name)?.delete(listener);
  }

  dispatch(name, event = {}) {
    const dispatched = {
      ...event,
      target: event.target ?? this,
      defaultPrevented: false,
      preventDefault() {
        this.defaultPrevented = true;
      },
    };
    for (const listener of this.listeners.get(name) ?? []) listener(dispatched);
    return dispatched;
  }
}

class FakeDocument {
  constructor() {
    this.defaultView = new FakeElement("window", this);
  }

  createElement(tagName) {
    return new FakeElement(tagName, this);
  }
}

function findElement(root, predicate) {
  if (predicate(root)) return root;
  for (const child of root.children) {
    const match = findElement(child, predicate);
    if (match) return match;
  }
  return null;
}

test("tuning overlay toggles, validates live edits, and disposes listeners", () => {
  const document = new FakeDocument();
  const parent = document.createElement("main");
  const changes = [];
  const overlay = createBalanceTuningOverlay({
    parent,
    onChange: (values, path) => changes.push({ values, path }),
  });
  assert.equal(overlay.visible, false);
  document.defaultView.dispatch("keydown", { key: "b" });
  assert.equal(overlay.visible, true);

  const movementSpeed = findElement(overlay.element, (element) => element.dataset.balancePath === "player.movementSpeed");
  movementSpeed.value = "8";
  movementSpeed.dispatch("input");
  assert.equal(overlay.getValues().player.movementSpeed, 8);
  assert.equal(changes.at(-1).path, "player.movementSpeed");

  const maxHealth = findElement(overlay.element, (element) => element.dataset.balancePath === "player.maxHealth");
  maxHealth.value = "1.5";
  maxHealth.dispatch("input");
  assert.equal(overlay.getValues().player.maxHealth, 3);
  assert.match(findElement(overlay.element, (element) => element.attributes.role === "status").textContent, /must be an integer/);

  document.defaultView.dispatch("keydown", { key: "b", target: movementSpeed });
  assert.equal(overlay.visible, true);
  overlay.setValues({ rewards: { enemyDefeat: 20 } });
  assert.equal(overlay.getValues().rewards.enemyDefeat, 20);
  overlay.dispose();
  assert.equal(parent.children.length, 0);
  document.defaultView.dispatch("keydown", { key: "b" });
  assert.equal(overlay.visible, false);
});

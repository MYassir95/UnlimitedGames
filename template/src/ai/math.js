export function assertFiniteNumber(value, name) {
  if (!Number.isFinite(value)) throw new TypeError(`${name} must be a finite number`);
}

export function assertVector2(value, name) {
  if (!value || typeof value !== "object") throw new TypeError(`${name} must be a 2D vector`);
  assertFiniteNumber(value.x, `${name}.x`);
  assertFiniteNumber(value.y, `${name}.y`);
}

export function assertDelta(deltaSeconds) {
  assertFiniteNumber(deltaSeconds, "deltaSeconds");
  if (deltaSeconds < 0) throw new RangeError("deltaSeconds must be non-negative");
}

export function assertRng(rng) {
  if (typeof rng !== "function") throw new TypeError("rng must be a function");
}

export function randomValue(rng) {
  const value = rng();
  assertFiniteNumber(value, "rng() result");
  if (value < 0 || value >= 1) throw new RangeError("rng() must return a value in [0, 1)");
  return value;
}

export function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function normalized(vector) {
  const length = Math.hypot(vector.x, vector.y);
  if (length === 0) return { x: 0, y: 0 };
  return { x: vector.x / length, y: vector.y / length };
}

export function limit(vector, maximum) {
  const length = Math.hypot(vector.x, vector.y);
  if (length <= maximum || length === 0) return { x: vector.x, y: vector.y };
  const scale = maximum / length;
  return { x: vector.x * scale, y: vector.y * scale };
}

export function steering(agent, desired) {
  const result = limit({
    x: desired.x - (agent.velocity?.x ?? 0),
    y: desired.y - (agent.velocity?.y ?? 0),
  }, agent.maxForce ?? Infinity);
  return { x: result.x || 0, y: result.y || 0 };
}

export function assertAgent(agent) {
  if (!agent || typeof agent !== "object") throw new TypeError("agent must be an object");
  assertVector2(agent.position, "agent.position");
  if (agent.velocity !== undefined) assertVector2(agent.velocity, "agent.velocity");
  assertFiniteNumber(agent.maxSpeed, "agent.maxSpeed");
  if (agent.maxSpeed < 0) throw new RangeError("agent.maxSpeed must be non-negative");
  if (agent.maxForce !== undefined) {
    assertFiniteNumber(agent.maxForce, "agent.maxForce");
    if (agent.maxForce < 0) throw new RangeError("agent.maxForce must be non-negative");
  }
}

export function assertBus(bus) {
  if (bus !== undefined && (!bus || typeof bus.emit !== "function")) {
    throw new TypeError("bus must expose emit(name, payload)");
  }
}

export function emit(bus, name, payload) {
  bus?.emit(name, payload);
}

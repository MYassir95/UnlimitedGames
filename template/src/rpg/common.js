export function assertBus(bus) {
  if (!bus || typeof bus.on !== "function" || typeof bus.emit !== "function") {
    throw new TypeError("bus must provide on() and emit()");
  }
}

export function assertFinite(value, name) {
  if (!Number.isFinite(value)) throw new TypeError(`${name} must be a finite number`);
}

export function assertNonNegative(value, name) {
  assertFinite(value, name);
  if (value < 0) throw new RangeError(`${name} must be non-negative`);
}

export function assertId(value, name = "id") {
  if ((typeof value !== "string" && typeof value !== "number") || String(value).length === 0) {
    throw new TypeError(`${name} must be a non-empty string or number`);
  }
}

export function matchesOwner(ownerId, targetId) {
  return ownerId === undefined || targetId === undefined || ownerId === targetId;
}

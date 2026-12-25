import {
  assertBus,
  assertFiniteNumber,
  assertVector2,
  distance,
  emit,
  normalized,
} from "./math.js";

function validateRange(range, name = "range") {
  assertFiniteNumber(range, name);
  if (range < 0) throw new RangeError(`${name} must be non-negative`);
}

export function canSee(observer, target, {
  range,
  fieldOfView = Math.PI / 2,
  isVisible = () => true,
} = {}) {
  assertVector2(observer?.position, "observer.position");
  assertVector2(target?.position, "target.position");
  validateRange(range);
  assertFiniteNumber(fieldOfView, "fieldOfView");
  if (fieldOfView < 0 || fieldOfView > Math.PI * 2) {
    throw new RangeError("fieldOfView must be between 0 and 2π");
  }
  if (typeof isVisible !== "function") throw new TypeError("isVisible must be a function");
  const offset = {
    x: target.position.x - observer.position.x,
    y: target.position.y - observer.position.y,
  };
  const gap = Math.hypot(offset.x, offset.y);
  if (gap > range) return false;
  if (gap > 0) {
    const heading = observer.forward ?? observer.direction;
    assertVector2(heading, "observer.forward or observer.direction");
    const forward = normalized(heading);
    if (forward.x === 0 && forward.y === 0) throw new TypeError("observer.forward or observer.direction must be non-zero");
    const direction = { x: offset.x / gap, y: offset.y / gap };
    const dot = forward.x * direction.x + forward.y * direction.y;
    if (dot < Math.cos(fieldOfView / 2)) return false;
  }
  return Boolean(isVisible(observer, target));
}

export function canHear(listener, source, radius) {
  assertVector2(listener?.position, "listener.position");
  assertVector2(source?.position, "source.position");
  validateRange(radius);
  return distance(listener.position, source.position) <= radius;
}

export function createAggroLeash({ aggroRange, leashRange, bus } = {}) {
  validateRange(aggroRange, "aggroRange");
  validateRange(leashRange, "leashRange");
  if (leashRange < aggroRange) throw new RangeError("leashRange must be at least aggroRange");
  assertBus(bus);
  let aggro = false;
  let target = null;

  function update(position, targetPosition) {
    assertVector2(position, "position");
    assertVector2(targetPosition, "targetPosition");
    const gap = distance(position, targetPosition);
    const previous = aggro;
    if (!aggro && gap <= aggroRange) {
      aggro = true;
      target = { ...targetPosition };
      emit(bus, "ai:aggro:acquired", {
        position: { ...position }, targetPosition: { ...targetPosition }, distance: gap,
      });
    } else if (aggro && gap > leashRange) {
      aggro = false;
      target = null;
      emit(bus, "ai:aggro:lost", {
        position: { ...position }, targetPosition: { ...targetPosition }, distance: gap, reason: "leash",
      });
    } else if (aggro) {
      target = { ...targetPosition };
    }
    return { aggro, changed: aggro !== previous, distance: gap, target: target && { ...target } };
  }

  return {
    update,
    get aggro() {
      return aggro;
    },
    get target() {
      return target && { ...target };
    },
    reset() {
      if (aggro) emit(bus, "ai:aggro:lost", { targetPosition: target && { ...target }, reason: "reset" });
      aggro = false;
      target = null;
    },
  };
}

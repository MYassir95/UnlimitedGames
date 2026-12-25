import { assertFinite, assertNonNegative } from "./common.js";

function assertPoint(point, name) {
  if (!point || typeof point !== "object") throw new TypeError(`${name} must be a point`);
  assertFinite(point.x, `${name}.x`);
  assertFinite(point.y, `${name}.y`);
}

function angleDelta(a, b) {
  return Math.atan2(Math.sin(a - b), Math.cos(a - b));
}

function pointSegmentDistanceSquared(point, start, end) {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const lengthSquared = dx * dx + dy * dy;
  if (lengthSquared === 0) {
    return (point.x - start.x) ** 2 + (point.y - start.y) ** 2;
  }
  const amount = Math.max(0, Math.min(1, ((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSquared));
  const closestX = start.x + amount * dx;
  const closestY = start.y + amount * dy;
  return (point.x - closestX) ** 2 + (point.y - closestY) ** 2;
}

export function pointInCircle(point, circle) {
  assertPoint(point, "point");
  assertPoint(circle, "circle");
  assertNonNegative(circle.radius, "circle.radius");
  return (point.x - circle.x) ** 2 + (point.y - circle.y) ** 2 <= circle.radius ** 2;
}

export function intersectsCircle2D(a, b) {
  assertPoint(a, "a");
  assertPoint(b, "b");
  assertNonNegative(a.radius, "a.radius");
  assertNonNegative(b.radius, "b.radius");
  return (a.x - b.x) ** 2 + (a.y - b.y) ** 2 <= (a.radius + b.radius) ** 2;
}

export function intersectsCone2D(origin, direction, range, halfAngle, target) {
  assertPoint(origin, "origin");
  assertPoint(direction, "direction");
  assertNonNegative(range, "range");
  assertNonNegative(halfAngle, "halfAngle");
  assertPoint(target, "target");
  assertNonNegative(target.radius ?? 0, "target.radius");
  const dx = target.x - origin.x;
  const dy = target.y - origin.y;
  const distance = Math.hypot(dx, dy);
  const radius = target.radius ?? 0;
  if (distance <= radius) return true;
  if (distance - radius > range) return false;
  const directionLength = Math.hypot(direction.x, direction.y);
  if (directionLength === 0) throw new RangeError("direction must be non-zero");
  const facing = Math.atan2(direction.y, direction.x);
  const targetAngle = Math.atan2(dy, dx);
  const angularRadius = distance === 0 ? Math.PI : Math.asin(Math.min(1, radius / distance));
  return Math.abs(angleDelta(targetAngle, facing)) <= halfAngle + angularRadius;
}

export function intersectsArc2D(origin, facing, radius, arcAngle, target) {
  assertPoint(origin, "origin");
  assertFinite(facing, "facing");
  assertNonNegative(radius, "radius");
  assertNonNegative(arcAngle, "arcAngle");
  assertPoint(target, "target");
  assertNonNegative(target.radius ?? 0, "target.radius");
  const dx = target.x - origin.x;
  const dy = target.y - origin.y;
  const distance = Math.hypot(dx, dy);
  const targetRadius = target.radius ?? 0;
  if (distance - targetRadius > radius) return false;
  if (distance <= targetRadius) return true;
  const angularRadius = Math.asin(Math.min(1, targetRadius / distance));
  return Math.abs(angleDelta(Math.atan2(dy, dx), facing)) <= arcAngle / 2 + angularRadius;
}

export function intersectsProjectileCircle(projectile, target) {
  if (!projectile || typeof projectile !== "object") throw new TypeError("projectile must be an object");
  assertPoint(target, "target");
  assertNonNegative(projectile.radius ?? 0, "projectile.radius");
  assertNonNegative(target.radius ?? 0, "target.radius");
  const start = projectile.previous ?? projectile;
  assertPoint(start, "projectile.previous");
  const end = projectile.position ?? projectile;
  assertPoint(end, "projectile.position");
  const combinedRadius = (projectile.radius ?? 0) + (target.radius ?? 0);
  return pointSegmentDistanceSquared(target, start, end) <= combinedRadius ** 2;
}

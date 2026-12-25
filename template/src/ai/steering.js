import {
  assertAgent,
  assertDelta,
  assertFiniteNumber,
  assertRng,
  assertVector2,
  distance,
  limit,
  normalized,
  randomValue,
  steering,
} from "./math.js";

function targetVector(agent, target, direction = 1) {
  assertAgent(agent);
  assertVector2(target, "target");
  const offset = {
    x: (target.x - agent.position.x) * direction,
    y: (target.y - agent.position.y) * direction,
  };
  const directionVector = normalized(offset);
  return steering(agent, { x: directionVector.x * agent.maxSpeed, y: directionVector.y * agent.maxSpeed });
}

export function seek(agent, target) {
  return targetVector(agent, target);
}

export function flee(agent, threat) {
  return targetVector(agent, threat, -1);
}

export function arrive(agent, target, { slowRadius = 2 } = {}) {
  assertAgent(agent);
  assertVector2(target, "target");
  assertFiniteNumber(slowRadius, "slowRadius");
  if (slowRadius <= 0) throw new RangeError("slowRadius must be positive");
  const offset = { x: target.x - agent.position.x, y: target.y - agent.position.y };
  const remaining = Math.hypot(offset.x, offset.y);
  const speed = agent.maxSpeed * Math.min(1, remaining / slowRadius);
  const direction = normalized(offset);
  return steering(agent, { x: direction.x * speed, y: direction.y * speed });
}

export function createWander({
  distance: circleDistance = 2,
  radius = 1,
  jitter = 2,
  rng = Math.random,
} = {}) {
  for (const [name, value] of [["distance", circleDistance], ["radius", radius], ["jitter", jitter]]) {
    assertFiniteNumber(value, name);
    if (value < 0) throw new RangeError(`${name} must be non-negative`);
  }
  assertRng(rng);
  let angle = 0;
  return (agent, deltaSeconds = 1 / 60) => {
    assertAgent(agent);
    assertDelta(deltaSeconds);
    angle += (randomValue(rng) * 2 - 1) * jitter * deltaSeconds;
    const heading = normalized(agent.velocity ?? { x: 0, y: 0 });
    const forward = Math.hypot(heading.x, heading.y) > 0 ? heading : { x: 1, y: 0 };
    const target = {
      x: agent.position.x + forward.x * circleDistance + Math.cos(angle) * radius,
      y: agent.position.y + forward.y * circleDistance + Math.sin(angle) * radius,
    };
    return seek(agent, target);
  };
}

export function separation(agent, neighbors, { desiredDistance = 1 } = {}) {
  assertAgent(agent);
  if (!Array.isArray(neighbors)) throw new TypeError("neighbors must be an array");
  assertFiniteNumber(desiredDistance, "desiredDistance");
  if (desiredDistance <= 0) throw new RangeError("desiredDistance must be positive");
  let x = 0;
  let y = 0;
  let count = 0;
  for (const neighbor of neighbors) {
    if (!neighbor || typeof neighbor !== "object") throw new TypeError("each neighbor must be an object");
    assertVector2(neighbor.position, "neighbor.position");
    const away = { x: agent.position.x - neighbor.position.x, y: agent.position.y - neighbor.position.y };
    const gap = Math.hypot(away.x, away.y);
    if (gap === 0 || gap >= desiredDistance) continue;
    const direction = normalized(away);
    const weight = (desiredDistance - gap) / desiredDistance;
    x += direction.x * weight;
    y += direction.y * weight;
    count += 1;
  }
  if (count === 0) return { x: 0, y: 0 };
  const direction = normalized({ x: x / count, y: y / count });
  return steering(agent, { x: direction.x * agent.maxSpeed, y: direction.y * agent.maxSpeed });
}

export function obstacleAvoidance(agent, obstacles, { lookAhead = 3, clearance = 0.5 } = {}) {
  assertAgent(agent);
  if (!Array.isArray(obstacles)) throw new TypeError("obstacles must be an array");
  assertFiniteNumber(lookAhead, "lookAhead");
  assertFiniteNumber(clearance, "clearance");
  if (lookAhead < 0 || clearance < 0) throw new RangeError("lookAhead and clearance must be non-negative");
  const heading = agent.forward ?? agent.velocity ?? { x: 0, y: 0 };
  assertVector2(heading, "agent.forward");
  const forward = normalized(heading);
  if (forward.x === 0 && forward.y === 0) return { x: 0, y: 0 };

  let nearest = null;
  for (const obstacle of obstacles) {
    if (!obstacle || typeof obstacle !== "object") throw new TypeError("each obstacle must be an object");
    assertVector2(obstacle.position, "obstacle.position");
    assertFiniteNumber(obstacle.radius, "obstacle.radius");
    if (obstacle.radius < 0) throw new RangeError("obstacle.radius must be non-negative");
    const offset = {
      x: obstacle.position.x - agent.position.x,
      y: obstacle.position.y - agent.position.y,
    };
    const projection = offset.x * forward.x + offset.y * forward.y;
    if (projection < 0 || projection > lookAhead) continue;
    const closest = { x: forward.x * projection, y: forward.y * projection };
    const side = { x: offset.x - closest.x, y: offset.y - closest.y };
    const sideDistance = Math.hypot(side.x, side.y);
    if (sideDistance >= obstacle.radius + clearance) continue;
    if (!nearest || projection < nearest.projection) {
      let direction;
      if (sideDistance > 0) {
        direction = { x: -side.x / sideDistance, y: -side.y / sideDistance };
      } else {
        direction = { x: -forward.y, y: forward.x };
      }
      nearest = { projection, direction };
    }
  }
  if (!nearest) return { x: 0, y: 0 };
  return steering(agent, {
    x: nearest.direction.x * agent.maxSpeed,
    y: nearest.direction.y * agent.maxSpeed,
  });
}

export { distance };

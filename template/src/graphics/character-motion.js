export function turnToward(current, target, rate, dt) {
  const delta = Math.atan2(Math.sin(target - current), Math.cos(target - current));
  return current + delta * (1 - Math.exp(-rate * dt));
}

export function createCharacterMotion({ x = 0, z = 0, yaw = 0 } = {}) {
  let current = { x, z, yaw, speed: 0, forward: 0, strafe: 0, stride: 0, attack: 0, hit: 0, death: 0 };
  let previous = { ...current };
  return {
    trigger(name) {
      if (name === "attack" || name === "hit") current[name] = 1;
      else throw new RangeError(`Unsupported animation: ${name}`);
    },
    update({ x: nextX, z: nextZ, yaw: nextYaw, dead = false }, dt) {
      previous = { ...current };
      const dx = nextX - current.x, dz = nextZ - current.z;
      const speed = Math.hypot(dx, dz) / Math.max(dt, 1e-6);
      current.x = nextX;
      current.z = nextZ;
      current.yaw = turnToward(current.yaw, nextYaw, 12, dt);
      current.speed += (speed - current.speed) * (1 - Math.exp(-10 * dt));
      const blend = 1 - Math.exp(-10 * dt);
      const length = Math.hypot(dx, dz);
      const forward = length > 1e-6 ? (dx * Math.sin(current.yaw) + dz * Math.cos(current.yaw)) / length : 0;
      const strafe = length > 1e-6 ? (dx * Math.cos(current.yaw) - dz * Math.sin(current.yaw)) / length : 0;
      current.forward += (forward - current.forward) * blend;
      current.strafe += (strafe - current.strafe) * blend;
      current.stride += current.speed * dt * 2.8;
      current.attack = Math.max(0, current.attack - dt * 3);
      current.hit = Math.max(0, current.hit - dt * 4);
      current.death = dead ? Math.min(1, current.death + dt * 1.6) : 0;
    },
    sample(alpha = 1) {
      const t = Math.max(0, Math.min(1, alpha));
      const result = {};
      for (const key of ["x", "z", "yaw", "speed", "forward", "strafe", "stride", "attack", "hit", "death"]) {
        result[key] = previous[key] + (current[key] - previous[key]) * t;
      }
      return result;
    },
  };
}

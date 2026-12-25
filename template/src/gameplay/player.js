export function getPlayerMovement(input, yaw) {
  const strafe = (input.isDown("d") || input.isDown("ArrowRight") ? 1 : 0)
    - (input.isDown("a") || input.isDown("ArrowLeft") ? 1 : 0);
  const forward = (input.isDown("w") || input.isDown("ArrowUp") ? 1 : 0)
    - (input.isDown("s") || input.isDown("ArrowDown") ? 1 : 0);
  const length = Math.hypot(strafe, forward) || 1;
  return {
    x: (-Math.cos(yaw) * strafe + Math.sin(yaw) * forward) / length,
    z: (Math.sin(yaw) * strafe + Math.cos(yaw) * forward) / length,
  };
}

export function createPlayerController(bus, { input, getYaw = () => 0, speed = 1 } = {}) {
  if (!input || typeof input.isDown !== "function") {
    throw new TypeError("Player controller requires an input interface with isDown(key)");
  }
  if (typeof getYaw !== "function") {
    throw new TypeError("Player controller getYaw must be a function");
  }
  if (!Number.isFinite(speed) || speed < 0) {
    throw new RangeError("Player controller speed must be a finite non-negative number");
  }

  let movement = { x: 0, z: 0 };

  return {
    get movement() {
      return { ...movement };
    },
    update(deltaSeconds) {
      if (!Number.isFinite(deltaSeconds) || deltaSeconds < 0) {
        throw new RangeError("Player controller deltaSeconds must be finite and non-negative");
      }
      const intent = getPlayerMovement(input, getYaw());
      movement = { x: intent.x * speed, z: intent.z * speed };
      bus.emit("game:player-move", { ...movement, deltaSeconds });
      return { ...movement };
    },
  };
}

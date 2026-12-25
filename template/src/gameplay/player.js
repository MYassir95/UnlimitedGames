import { cameraGroundBasis } from "../graphics/camera.js";

export function getPlayerMovement(input, yaw) {
  const actions = input.getBindings?.() ?? {};
  const useActions = typeof input.isActionDown === "function"
    && ["moveUp", "moveDown", "moveLeft", "moveRight"].some((action) => Object.hasOwn(actions, action));
  const isMoveDown = (action, ...keys) => useActions
    ? input.isActionDown(action)
    : keys.some((key) => input.isDown(key));
  const strafe = (isMoveDown("moveRight", "d", "ArrowRight") ? 1 : 0)
    - (isMoveDown("moveLeft", "a", "ArrowLeft") ? 1 : 0);
  const forward = (isMoveDown("moveUp", "w", "ArrowUp") ? 1 : 0)
    - (isMoveDown("moveDown", "s", "ArrowDown") ? 1 : 0);
  const basis = cameraGroundBasis(yaw);
  const length = Math.hypot(strafe, forward);
  if (!length) return { x: 0, z: 0 };
  return {
    x: (basis.right.x * strafe + basis.forward.x * forward) / length,
    z: (basis.right.z * strafe + basis.forward.z * forward) / length,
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

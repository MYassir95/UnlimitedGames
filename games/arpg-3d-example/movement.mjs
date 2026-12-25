export function movementDirection(input, yaw) {
  const forward = Number(input.isActionDown("moveUp")) - Number(input.isActionDown("moveDown"));
  const right = Number(input.isActionDown("moveRight")) - Number(input.isActionDown("moveLeft"));
  const length = Math.hypot(forward, right);
  if (!length) return { x: 0, z: 0 };
  return {
    x: (forward * Math.sin(yaw) - right * Math.cos(yaw)) / length,
    z: (forward * Math.cos(yaw) + right * Math.sin(yaw)) / length,
  };
}

import { cameraGroundBasis } from "../../template/src/graphics/camera.js";

export function getMinimapTransform(floor, yaw, width, height) {
  const { right, forward } = cameraGroundBasis(yaw);
  // Fit the entire floor and objective markers at every camera angle.
  const scale = Math.min(width, height) / (Math.hypot(floor.width, floor.height) + 4);
  const a = right.x * scale, b = -forward.x * scale;
  const c = right.z * scale, d = -forward.z * scale;
  const x = (floor.width - 1) / 2, y = (floor.height - 1) / 2;
  return [a, b, c, d, width / 2 - a * x - c * y, height / 2 - b * x - d * y];
}

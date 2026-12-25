import { createFollowCamera } from "../../graphics/index.js";

export function createArpgCamera(options = {}) {
  return createFollowCamera({ yaw: Math.PI / 4, pitch: Math.PI / 3, distance: 18, fov: 45, ...options });
}

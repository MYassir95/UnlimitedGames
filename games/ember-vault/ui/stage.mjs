import { cameraGroundBasis } from "../../../template/src/graphics/camera.js";
import { PLAY_VIEW } from "./director.mjs";

/**
 * Where the camera stands on the screens before a run. `side` puts the hero that many metres right of the middle,
 * `height` is what the camera looks at above the ground, and `turned` is how far the hero looks away from it.
 */
export const SHOTS = {
  title: { yaw: 3.02, pitch: 0.06, distance: 5.4, height: 1.5, side: 1.35, turned: 2.75 },
  hero: { yaw: 3.0, pitch: 0.07, distance: 3.9, height: 0.74, side: 0, turned: 0.12 },
};
const FOV = 45;
const GLIDE = 1.3;
const ease = (t) => t * t * (3 - 2 * t);

/** Glides between the shots and drifts a little at rest. It works from the drawn clock, so it is smooth at any refresh rate. */
export function createStage({ still = () => globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false } = {}) {
  let from = null, to = null, began = null, spot = { x: 0, z: 0 }, last = null;

  function shotAt(time) {
    began ??= time;
    const part = from && !still() ? ease(Math.min(1, Math.max(0, (time - began) / GLIDE))) : 1;
    const shot = {};
    for (const key of Object.keys(to)) shot[key] = part < 1 ? from[key] + (to[key] - from[key]) * part : to[key];
    return shot;
  }

  return {
    get shown() { return Boolean(to); },
    show(name, point) {
      from = to && last;
      to = SHOTS[name];
      began = null;
      spot = { x: point.x, z: point.z };
    },
    /** Which way the hero stands: toward the camera, less the shot's turn. */
    facing: () => (last ?? to).yaw + Math.PI + to.turned,
    /** Places the camera for one drawn frame. */
    frame(camera, time) {
      last = shotAt(time);
      const drift = still() ? 0 : 1;
      const yaw = last.yaw + Math.sin(time * 0.16) * 0.035 * drift, pitch = last.pitch + Math.sin(time * 0.11) * 0.012 * drift;
      const { right } = cameraGroundBasis(yaw);
      Object.assign(camera, { yaw, pitch, distance: last.distance, fov: FOV });
      camera.followImmediately({ x: spot.x - right.x * last.side, y: last.height, z: spot.z - right.z * last.side });
    },
    /** Hands the camera back to the game. */
    leave(camera) {
      if (to) Object.assign(camera, PLAY_VIEW);
      from = to = last = null;
    },
  };
}

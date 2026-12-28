import { createArpgCamera } from "../../template/src/genres/arpg/index.js";
import { generateZone, worldAt } from "./zone.mjs";

const SEED = "threshold";
/** Where the hero stands, measured from the middle of the hall, and how the camera frames them. Angles are in radians. */
export const SHOT = { hero: { x: 0, z: 0, yaw: 6.1 }, aim: { x: 0, y: 1.9, z: 0 }, yaw: 3.5, pitch: 0.02, distance: 5.7, fov: 40, drift: 0.025 };

/**
 * The view behind the start screen: the chosen hero in the first guardian's hall, seen from low down.
 * It uses the game's own renderer and models, and is separate from any saved run.
 */
export function createTitleScene({ still = false } = {}) {
  const floor = generateZone({ seed: SEED, floor: 1 }), center = worldAt(floor.arena.center);
  const camera = createArpgCamera({ far: 300 });
  const gone = { hp: 0, x: -999, z: -999 };
  const zone = { enemies: [], boss: { ...gone, id: "gatekeeper", boss: true }, bossDefeated: false, arenaLocked: false,
    treasure: { claimed: true }, shop: { claimed: true } };
  const pose = { speed: 0, forward: 0, strafe: 0, stride: 0, attack: 0, hit: 0, death: 0 };
  const animations = new Map([["hero", { sample: () => pose }]]);
  return {
    floor, seed: SEED, camera,
    /** What the renderer needs for one frame. `aspect` keeps the hero beside the menu on any window shape. */
    frame({ classId, time, aspect }) {
      const { hero, aim, yaw, pitch, distance, fov, drift } = SHOT;
      Object.assign(pose, { x: center.x + hero.x, z: center.z + hero.z, yaw: hero.yaw });
      camera.yaw = yaw + (still ? 0 : Math.sin(time * 0.11) * drift);
      camera.pitch = pitch + (still ? 0 : Math.sin(time * 0.07) * drift * 0.3);
      camera.distance = distance;
      camera.fov = fov;
      // The hero stands right of the middle; the wider the window, the further.
      const aside = Math.tan(fov * Math.PI / 360) * distance * Math.max(0, aspect - 0.7) * 0.5;
      camera.setTarget({ x: pose.x + aim.x + Math.cos(camera.yaw) * aside, y: aim.y, z: pose.z + aim.z - Math.sin(camera.yaw) * aside });
      return { source: camera, time, animations, dusk: true, data: { classId, player: { ...pose, hp: 1 }, zone } };
    },
  };
}

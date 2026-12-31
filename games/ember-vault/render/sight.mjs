import { PLAY_VIEW } from "../ui/director.mjs";
import { TILE_SIZE, floorField, worldAt } from "../zone.mjs";

/** Metres of height that hide one metre of the ground behind, as seen by the play camera. It never turns and looks towards +z. */
const SLOPE = Math.tan(PLAY_VIEW.pitch), AROUND = 3, TALLEST = 14;
/** A wall beside the floor may cover this much of its edge, or every wall to the left and right would have to go. */
const EDGE = 0.6;
/** Stone up to this height only covers the foot of its own wall. */
export const LOW = 1;

/**
 * What the ruins may not cover: the ground a guardian is fought on, and the first metres of the way in.
 * `hides(x, y, z)` tells whether something there stands between the camera and that ground, and `limit(x, z)` how tall a
 * thing may be before it does.
 */
export function createSight(zone) {
  const center = worldAt(zone.arena.center), rim = (zone.arena.radius ?? 4) * TILE_SIZE + AROUND;
  const fought = (x, z) => Math.hypot(x - center.x, z - center.z) < rim && [-EDGE, 0, EDGE].every((aside) => floorField(zone, x + aside, z) >= 0.5);
  const hides = (x, y, z) => fought(x, z + y / SLOPE);
  const limit = (x, z) => {
    if (Math.abs(x - center.x) > rim || z > center.z + rim || z < center.z - rim - TALLEST / SLOPE) return Infinity;
    for (let y = LOW; y < TALLEST; y += 0.25) if (hides(x, y, z)) return y;
    return Infinity;
  };
  return { hides, limit };
}

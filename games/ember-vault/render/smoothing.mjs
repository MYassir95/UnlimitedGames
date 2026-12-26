/**
 * The game moves in fixed steps while the screen refreshes at its own rate, so each frame is drawn part-way between
 * the last two steps. Everything has to use the same point in between: if the camera or a projectile jumps by whole
 * steps while the figures glide, the figures judder against the room.
 */
export function createSmoothing({ step = 1 / 60 } = {}) {
  let from = null, fromTime = 0, posed = false, ticked = false;
  return {
    /** Call as a step begins, with the camera target and clock it starts from. */
    begin(target, time) {
      from = { ...target };
      fromTime = time;
      ticked = true;
      posed = false;
    },
    /** Call once a step is going to move the figures; without it they rest where they are. */
    pose() { posed = true; },
    /** A step in which everything stands still. */
    hold() { ticked = posed = false; },
    /** The camera was placed rather than moved, so there is nothing to glide from. */
    snap() { from = null; },
    /** Where to draw the camera, the clock and the figures, `alpha` of the way through the current step. */
    sample(alpha, target, time) {
      const part = ticked ? alpha : 1, mix = (a, b) => a + (b - a) * part;
      return {
        alpha: posed ? alpha : 1,
        time: ticked ? mix(fromTime, time) : time,
        target: from && ticked ? { x: mix(from.x, target.x), y: mix(from.y, target.y), z: mix(from.z, target.z) } : target,
      };
    },
    /** Projectiles only know where they are now, so step them back along their path. */
    projectile(shot, alpha) {
      const back = shot.speed * step * (1 - alpha);
      return { ...shot, x: shot.x - shot.dx * back, z: shot.z - shot.dz * back };
    },
  };
}

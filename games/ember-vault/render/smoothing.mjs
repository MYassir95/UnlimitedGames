/**
 * The game moves in fixed steps while the screen refreshes at its own rate, so each frame is drawn part-way between
 * the last two steps. Everything has to use the same point in between: if the camera or a projectile jumps by whole
 * steps while the figures glide, the figures judder against the room.
 */
export function createSmoothing({ step = 1 / 60 } = {}) {
  let from = null, fromTime = 0, posed = false, ticked = false, winding = new Map(), rolled = Infinity;
  return {
    /** Call as a step begins, with the camera target and clock it starts from. */
    begin(target, time) {
      from = { ...target };
      fromTime = time;
      ticked = true;
      posed = false;
    },
    /** Call once a step is going to move the figures, with the attacks and dodge it starts from; without it they rest where they are. */
    pose(attacks = new Map(), dodge = null) {
      posed = true;
      winding = new Map();
      for (const [id, { attack, windup, area }] of attacks) if (windup > 0) winding.set(id, { attack, windup, area: { ...area } });
      rolled = dodge?.elapsed ?? Infinity;
    },
    /** A step in which everything stands still. */
    hold() { ticked = posed = false; },
    /** The camera was placed rather than moved, so there is nothing to glide from. */
    snap() { from = null; winding.clear(); rolled = Infinity; },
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
    /** Enemy attacks as drawn: the warning and the wind-up pose run on until the blow lands on screen. The rules keep the real ones. */
    attacks(attacks, alpha) {
      return new Map([...attacks].map(([id, state]) => {
        const start = winding.get(id);
        // A warning that has just appeared has nothing to glide from.
        if (!start || !state.area || start.attack !== state.attack || state.windup > start.windup) return [id, state];
        const a = start.area, b = state.area, mix = (from, to) => from + (to - from) * alpha;
        const angle = Math.atan2(a.dx, a.dz) + Math.atan2(b.dx * a.dz - b.dz * a.dx, a.dx * b.dx + a.dz * b.dz) * alpha;
        return [id, { ...state, windup: mix(start.windup, state.windup),
          area: { ...b, x: mix(a.x, b.x), z: mix(a.z, b.z), dx: Math.sin(angle), dz: Math.cos(angle) } }];
      }));
    },
    /** Seconds since the dodge began, as drawn; Infinity when there has been none. */
    dodge({ elapsed }, alpha) {
      if (elapsed === Infinity) return Infinity;
      const start = elapsed < rolled ? 0 : rolled;
      return start + (elapsed - start) * alpha;
    },
  };
}

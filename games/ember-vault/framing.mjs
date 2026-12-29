/** One fixed angle, in radians, so every fight reads the same way. Only the distance, in metres, changes. */
export const VIEW = { yaw: 0, pitch: 1.05, distance: 20, nearest: 16, farthest: 24, step: 1 };
/**
 * While a guardian's arena is sealed the camera stands `back` metres further away and looks `lower` metres below the
 * hero, so the longest line fits between the guardian's health bar and the bottom of the window, whichever way it points.
 */
export const ARENA = { back: 4, lower: 1.5, seconds: 1.4 };

/** How far the wheel and the arena have moved the camera. Times are in seconds, on the game's own clock. */
export function createFraming() {
  let zoom = VIEW.distance, from = 0, to = 0, start = -Infinity;
  const share = (time) => {
    const t = Math.max(0, Math.min(1, (time - start) / ARENA.seconds));
    return from + (to - from) * t * t * (3 - 2 * t);
  };
  return {
    zoom(steps) { zoom = Math.max(VIEW.nearest, Math.min(VIEW.farthest, zoom + steps * VIEW.step)); },
    /** Eases towards the arena's framing or back out of it. */
    seal(sealed, time) {
      if (Number(sealed) === to) return;
      from = share(time);
      to = Number(sealed);
      start = time;
    },
    /** For a floor that has just loaded, where there is nothing to ease from. */
    place(sealed) { from = to = Number(sealed); },
    distance: (time) => zoom + ARENA.back * share(time),
    lower: (time) => ARENA.lower * share(time),
  };
}

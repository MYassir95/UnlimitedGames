const LEVELS = [1, 0.86, 0.74, 0.62], WINDOW = 800, SLOW = 1.12, SIXTY = 1000 / 60;

/** The screen's own frame time in milliseconds, from intervals measured while nothing was being drawn. */
export function screenInterval(intervals) {
  const usable = intervals.filter((ms) => ms > 3 && ms < 40).sort((a, b) => a - b);
  return usable.length < 10 ? SIXTY : usable[Math.floor(usable.length / 4)];
}

/**
 * Lowers the drawing resolution when frames arrive slower than the screen shows them, because uneven frames look worse
 * than slightly softer ones. The last level is kept for machines that cannot reach 60 frames a second.
 */
export function createPacer({ interval = SIXTY } = {}) {
  let level = 0, best = 0, sum = 0, count = 0, strikes = 0, settle = 1200, started = null, trial = false, goal = interval;
  const listen = (wait) => { sum = count = strikes = 0; settle = wait; };
  const canDrop = (mean) => level < LEVELS.length - 1 && (level + 1 < LEVELS.length - 1 || mean > SIXTY * SLOW);
  return {
    get scale() { return LEVELS[level]; },
    /** Takes the time since the last frame; returns true when `scale` has changed. */
    frame(ms) {
      // A hidden tab or a loading hitch says nothing about drawing speed.
      if (ms > 100) { listen(300); return false; }
      if (settle > 0) { settle -= ms; return false; }
      sum += ms;
      count += 1;
      if (sum < WINDOW) return false;
      const mean = sum / count;
      sum = count = 0;
      if (mean <= goal * SLOW) { strikes = 0; started = null; return false; }
      if (++strikes < 2) return false;
      if (canDrop(mean)) {
        started ??= { mean, level };
        level += 1;
        if (trial) { best = level; trial = false; }
        listen(400);
        return true;
      }
      // Fewer pixels did not help, so something else is slow: go back to the sharp picture and settle for this pace.
      if (started && mean > started.mean * 0.95) {
        level = started.level;
        goal = started.mean;
        started = null;
        listen(400);
        return true;
      }
      strikes = 0;
      return false;
    },
    /** Tries one level sharper in each new zone, unless that level has already proved too slow. */
    enterZone() {
      started = null;
      listen(1200);
      trial = level > best;
      if (trial) level -= 1;
      return trial;
    },
    reset() {
      level = best = 0;
      trial = false;
      goal = interval;
      started = null;
      listen(1200);
    },
  };
}

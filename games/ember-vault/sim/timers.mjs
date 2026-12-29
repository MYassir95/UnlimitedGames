const EPSILON = 1e-9;

export function startTimer({ duration, interval }) {
  if (!Number.isFinite(duration) || duration < 0) throw new RangeError("Expected finite non-negative duration");
  if (interval === undefined) return { remaining: duration };
  if (!Number.isFinite(interval) || interval <= EPSILON) throw new RangeError("Expected a positive tick interval");
  return { remaining: duration, untilTick: interval };
}

/** Whether something saved can be run down: time left, and with ticks the next one due within one interval. */
export const isTimer = ({ remaining, interval, untilTick }) => Number.isFinite(remaining) && remaining >= 0
  && (interval === undefined || (Number.isFinite(interval) && interval > EPSILON && untilTick > EPSILON && untilTick <= interval + EPSILON));

/** A tick exactly at expiry counts. A partial interval left over at expiry does not. */
export function advanceTimer(timer, dt, tick) {
  const elapsed = Math.min(timer.remaining, dt);
  timer.remaining -= elapsed;
  if (timer.interval) {
    timer.untilTick -= elapsed;
    while (timer.untilTick <= EPSILON) {
      timer.untilTick += timer.interval;
      tick();
    }
  }
  if (timer.remaining > EPSILON) return false;
  timer.remaining = 0;
  return true;
}

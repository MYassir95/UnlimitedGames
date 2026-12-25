const CURVE_TYPES = new Set(["linear", "exponential", "stepped", "ease"]);
const clamp01 = (value) => Math.max(0, Math.min(1, value));

export function createDifficultyCurve({
  type = "linear",
  from = 0,
  to = 1,
  steps = 5,
  rate = 4,
} = {}) {
  if (!CURVE_TYPES.has(type)) throw new TypeError(`Unknown difficulty curve: ${type}`);
  if (!Number.isFinite(from) || !Number.isFinite(to)) {
    throw new TypeError("Curve endpoints must be finite numbers");
  }
  if (!Number.isInteger(steps) || steps < 1) throw new RangeError("Curve steps must be a positive integer");
  if (!Number.isFinite(rate) || rate <= 0) throw new RangeError("Exponential curve rate must be a positive finite number");

  return (progress) => {
    if (!Number.isFinite(progress)) throw new TypeError("Curve progress must be a finite number");
    const t = clamp01(progress);
    let shaped = t;

    if (type === "exponential") {
      shaped = Math.exp(rate * (t - 1)) * (-Math.expm1(-rate * t)) / (-Math.expm1(-rate));
    }
    if (type === "stepped") shaped = t === 1 ? 1 : Math.floor(t * steps) / steps;
    if (type === "ease") shaped = t * t * (3 - (2 * t));

    return from + (to - from) * shaped;
  };
}

export function simulateDifficultyCurve(curveOptions, {
  duration = 10,
  stepSeconds = 1,
  maxSamples = 10000,
} = {}) {
  if (!Number.isFinite(duration) || duration < 0) throw new RangeError("Simulation duration must be non-negative and finite");
  if (!Number.isFinite(stepSeconds) || stepSeconds <= 0) throw new RangeError("Simulation step must be positive and finite");
  if (!Number.isInteger(maxSamples) || maxSamples < 1) throw new RangeError("Maximum samples must be a positive integer");
  if (Math.ceil(duration / stepSeconds) + 1 > maxSamples) {
    throw new RangeError(`Simulation exceeds the ${maxSamples} sample limit`);
  }

  const curve = createDifficultyCurve(curveOptions);
  if (duration === 0) return [{ time: 0, progress: 1, value: curve(1) }];

  const samples = [];
  for (let time = 0; time < duration; time += stepSeconds) {
    const progress = time / duration;
    samples.push({ time, progress, value: curve(progress) });
  }
  const last = samples[samples.length - 1];
  if (!last || last.time !== duration) samples.push({ time: duration, progress: 1, value: curve(1) });
  return samples;
}

export function createAdaptiveDifficulty({
  targetSuccessRate = 0.6,
  minMultiplier = 0.75,
  maxMultiplier = 1.25,
  sensitivity = 0.5,
  responseRate = 0.5,
} = {}) {
  if (!Number.isFinite(targetSuccessRate) || targetSuccessRate < 0 || targetSuccessRate > 1) {
    throw new RangeError("Target success rate must be between 0 and 1");
  }
  if (!Number.isFinite(minMultiplier) || !Number.isFinite(maxMultiplier)
    || minMultiplier <= 0 || minMultiplier > 1 || maxMultiplier < 1) {
    throw new RangeError("Multiplier bounds must be positive and include 1");
  }
  if (!Number.isFinite(sensitivity) || sensitivity < 0) throw new RangeError("Sensitivity must be non-negative and finite");
  if (!Number.isFinite(responseRate) || responseRate < 0) throw new RangeError("Response rate must be non-negative and finite");

  let multiplier = 1;
  return {
    get value() {
      return multiplier;
    },
    update(metrics, deltaSeconds = 1) {
      if (!metrics || !Number.isFinite(metrics.successRate) || metrics.successRate < 0 || metrics.successRate > 1) {
        throw new TypeError("Adaptive difficulty requires a successRate between 0 and 1");
      }
      if (!Number.isFinite(deltaSeconds) || deltaSeconds < 0) {
        throw new RangeError("Adaptive update delta must be non-negative and finite");
      }
      const desired = Math.max(
        minMultiplier,
        Math.min(maxMultiplier, 1 + (metrics.successRate - targetSuccessRate) * sensitivity),
      );
      const blend = 1 - Math.exp(-responseRate * deltaSeconds);
      multiplier += (desired - multiplier) * blend;
      return multiplier;
    },
    apply(value) {
      if (!Number.isFinite(value)) throw new TypeError("Adaptive value must be finite");
      return value * multiplier;
    },
    reset() {
      multiplier = 1;
      return multiplier;
    },
  };
}

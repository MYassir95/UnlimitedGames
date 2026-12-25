export const DIFFICULTY = Object.freeze({
  speedPerLevel: 0.75,
  maxSpeed: 12,
  targetScorePerLevel: 5,
});

export function getMovementTuning(level = 1) {
  const normalizedLevel = Math.max(1, Math.floor(level));
  return {
    speed: Math.min(5 + (normalizedLevel - 1) * DIFFICULTY.speedPerLevel, DIFFICULTY.maxSpeed),
    targetScore: normalizedLevel * DIFFICULTY.targetScorePerLevel,
  };
}

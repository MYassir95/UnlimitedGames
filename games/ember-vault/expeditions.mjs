/** Depth bonuses add to the permanent web. Only completed floors and guardians pay extra. */
export const DEPTHS = [
  { depth: 1, name: "Threshold", effects: {}, description: "Standard enemies and ember rewards." },
  { depth: 2, name: "Patrol", effects: { elites: 1, rewardMultiplier: 0.2 },
    description: "One extra elite per floor. +20% floor and guardian embers." },
  { depth: 3, name: "Pursuit", effects: { elites: 1, enemySpeed: 0.12, rewardMultiplier: 0.4 },
    description: "One extra elite per floor. Enemies move 12% faster. +40% floor and guardian embers." },
  { depth: 4, name: "Reckoning", effects: { elites: 2, enemySpeed: 0.12, rewardMultiplier: 0.6 },
    description: "Two extra elites per floor. +12% enemy speed. Advanced guardian attacks. +60% floor and guardian embers." },
  { depth: 5, name: "Abyss", effects: { elites: 2, enemySpeed: 0.12, enemyDamage: 0.15, guardianPower: 0.25, rewardMultiplier: 0.8 },
    description: "Two extra elites per floor. +12% speed, +15% enemy and trap damage. Advanced guardians gain another 25% health and damage. +80% floor and guardian embers." },
];

export function expeditionDepth(data) {
  if (data.mode !== "expedition") return null;
  return DEPTHS.find(({ depth }) => depth === data.depth) ?? DEPTHS[0];
}

export function highestDepth(meta) {
  let depth = 1;
  while (depth < DEPTHS.length && meta.isUnlocked(`depth-cleared:${depth}`)) depth++;
  return depth;
}

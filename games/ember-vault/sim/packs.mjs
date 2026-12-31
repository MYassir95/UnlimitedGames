/** Front, clear shot, then flanks. The first through fight on each route introduces one new threat. */
const PACKS = {
  1: {
    first: [["husk", "husk", "husk"]],
    path: [["husk", "archer", "husk"], ["husk", "archer", "cultist"], ["husk", "archer", "archer"]],
    pocket: [["husk", "cultist", "husk"], ["cultist", "husk", "husk"], ["cultist", "archer", "cultist"]],
    guard: [["elite", "archer", "husk"], ["elite", "cultist", "husk"], ["elite", "archer", "archer"]],
  },
  2: {
    guard: [["bulwark", "archer", "husk", "husk"], ["bulwark", "husk", "husk", "archer"], ["bulwark", "archer", "archer", "bulwark"]],
    path: [["bulwark", "acolyte", "husk", "husk"], ["bulwark", "acolyte", "archer", "husk"]],
    pocket: [["husk", "acolyte", "husk", "archer"], ["bulwark", "acolyte", "husk", "husk"], ["husk", "husk", "husk", "acolyte"]],
    elite: [["elite", "acolyte", "husk", "husk"], ["elite", "archer", "bulwark", "husk"], ["elite", "husk", "husk", "husk"]],
  },
  3: {
    guard: [["bulwark", "acolyte", "stalker", "bulwark", "stalker"], ["bulwark", "acolyte", "stalker", "stalker", "acolyte"], ["bulwark", "acolyte", "stalker", "bulwark", "acolyte"]],
    path: [["bulwark", "acolyte", "bearer", "stalker", "bearer"], ["bearer", "acolyte", "stalker", "bulwark", "bearer"], ["bulwark", "acolyte", "bearer", "bulwark", "stalker"]],
    pocket: [["bearer", "acolyte", "stalker", "stalker", "bearer"], ["bulwark", "acolyte", "bearer", "bearer", "stalker"], ["bearer", "bearer", "bearer", "acolyte", "bulwark"]],
    elite: [["elite", "acolyte", "stalker", "bulwark", "bearer"], ["elite", "acolyte", "bearer", "bearer", "stalker"], ["elite", "stalker", "stalker", "bulwark", "acolyte"]],
  },
};

/**
 * Around a sealed chest. Each wave is one of a few ranks of the same size, so knowing one chest does not solve the next.
 * A survivor can still be fighting when the next wave arrives.
 */
export const WAVES = {
  1: [
    [["husk", "husk", "cultist"], ["husk", "archer", "husk"]],
    [["husk", "archer", "husk", "cultist"], ["cultist", "cultist", "archer", "husk"]],
  ],
  2: [
    [["bulwark", "archer", "husk"], ["husk", "husk", "acolyte"]],
    [["bulwark", "acolyte", "husk", "husk"], ["bulwark", "bulwark", "archer", "acolyte"]],
    [["elite", "archer", "husk", "husk"], ["elite", "bulwark", "acolyte", "husk"]],
  ],
  3: [
    [["bulwark", "acolyte", "stalker", "stalker"], ["bearer", "bearer", "acolyte", "stalker"]],
    [["bearer", "acolyte", "bearer", "stalker"], ["bulwark", "bulwark", "acolyte", "bearer"]],
    [["elite", "acolyte", "stalker", "bulwark", "bearer"], ["elite", "stalker", "stalker", "acolyte", "bearer"]],
  ],
};

export function formation(pack, level, rng) {
  if (!pack.role) return []; // The classic caves stored no ranks.
  const table = PACKS[level];
  const role = level === 1 && pack.id === "pack-0" ? "first" : pack.elite ? (table.elite ? "elite" : "guard") : pack.role;
  return rng.pick(table[role]);
}

export function packModels(level) {
  return new Set([...Object.values(PACKS[level]).flat(2), ...WAVES[level].flat(2)]);
}

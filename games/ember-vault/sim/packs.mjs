/** Front, clear shot, then flanks. The first through fight on each route introduces one new threat. */
const PACKS = {
  1: {
    first: [["husk", "husk", "husk"]],
    path: [["husk", "archer", "husk"], ["husk", "archer", "cultist"]],
    pocket: [["husk", "cultist", "husk"], ["cultist", "husk", "husk"]],
    guard: [["elite", "archer", "husk"], ["elite", "cultist", "husk"]],
  },
  2: {
    guard: [["bulwark", "archer", "husk", "husk"], ["bulwark", "husk", "husk", "archer"]],
    path: [["bulwark", "acolyte", "husk", "husk"]],
    pocket: [["husk", "acolyte", "husk", "archer"], ["bulwark", "acolyte", "husk", "husk"]],
    elite: [["elite", "acolyte", "husk", "husk"], ["elite", "archer", "bulwark", "husk"]],
  },
  3: {
    guard: [["bulwark", "acolyte", "stalker", "bulwark", "stalker"], ["bulwark", "acolyte", "stalker", "stalker", "acolyte"]],
    path: [["bulwark", "acolyte", "bearer", "stalker", "bearer"], ["bearer", "acolyte", "stalker", "bulwark", "bearer"]],
    pocket: [["bearer", "acolyte", "stalker", "stalker", "bearer"], ["bulwark", "acolyte", "bearer", "bearer", "stalker"]],
    elite: [["elite", "acolyte", "stalker", "bulwark", "bearer"], ["elite", "acolyte", "bearer", "bearer", "stalker"]],
  },
};

/** Around a sealed chest. A survivor can still be fighting when the next wave arrives. */
export const WAVES = {
  1: [["husk", "husk", "cultist"], ["husk", "archer", "husk", "cultist"]],
  2: [["bulwark", "archer", "husk"], ["bulwark", "acolyte", "husk", "husk"], ["elite", "archer", "husk", "husk"]],
  3: [["bulwark", "acolyte", "stalker", "stalker"], ["bearer", "acolyte", "bearer", "stalker"], ["elite", "acolyte", "stalker", "bulwark", "bearer"]],
};

export function formation(pack, level, rng) {
  if (!pack.role) return []; // The classic caves stored no ranks.
  const table = PACKS[level];
  const role = level === 1 && pack.id === "pack-0" ? "first" : pack.elite ? (table.elite ? "elite" : "guard") : pack.role;
  return rng.pick(table[role]);
}

export function packModels(level) {
  return new Set([...Object.values(PACKS[level]).flat(2), ...WAVES[level].flat()]);
}

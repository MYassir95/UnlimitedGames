import { ENEMY_ATTACKS, enemyKind } from "./attacks.mjs";
import { createDodge } from "./combat.mjs";
import { createGuard } from "./guard.mjs";
import { createPassives } from "./passives.mjs";

/**
 * The timers of a fight, as they are saved with a descent. Without them, leaving and continuing would mend the shield,
 * ready the dodge, bring back the passives' damage after a blow and call off every attack on its way.
 */
export function saveFight({ guard, dodge, playerAttack, passives, projectiles, enemyAttacks }) {
  return {
    guard: { ...guard }, playerAttack: { ...playerAttack }, passives: passives.state(), projectiles: projectiles.map((shot) => ({ ...shot })),
    // A dodge that never happened has lasted forever, which JSON cannot hold.
    dodge: { ...dodge, elapsed: Number.isFinite(dodge.elapsed) ? dodge.elapsed : null },
    // Attacks are saved by name, so a later version's changes to them apply.
    enemyAttacks: [...enemyAttacks].map(([id, state]) => {
      const { shape, ...area } = state.area ?? {};
      return [id, { ...state, attack: state.attack?.id ?? null, area: state.area && area }];
    }),
  };
}

/** The other way round. Saves without a fight, from older versions, start with everything at rest. */
export function loadFight(saved, enemies, guardPoints) {
  const attacks = (saved?.enemyAttacks ?? []).flatMap(([id, state]) => {
    const enemy = enemies.find((entry) => entry.id === id && entry.hp > 0);
    if (!enemy) return [];
    if (!state.attack) return [[id, { ...state }]];
    const attack = ENEMY_ATTACKS[enemyKind(enemy)].attacks.find((entry) => entry.id === state.attack);
    return attack ? [[id, { ...state, attack, area: { ...state.area, shape: attack.shape } }]] : [];
  });
  return {
    guard: { ...createGuard(guardPoints), ...saved?.guard },
    dodge: { ...createDodge(), ...saved?.dodge, elapsed: saved?.dodge.elapsed ?? Infinity },
    playerAttack: { cooldown: 0, pending: 0, ...saved?.playerAttack },
    passives: createPassives(saved?.passives),
    projectiles: (saved?.projectiles ?? []).map((shot) => ({ ...shot })),
    enemyAttacks: new Map(attacks),
  };
}

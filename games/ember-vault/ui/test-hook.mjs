import { STEP } from "../sim/world.mjs";

function snapshot(session, screen) {
  const { world, state } = session;
  const status = state?.status ?? "idle", floor = state?.floor ?? 0;
  // Copy every nested value. Test callers must not be able to mutate actors or saved inventories.
  return JSON.parse(JSON.stringify({
    screen, status, floor, run: { status, floor, seed: state?.seed ?? null, maxFloors: state?.maxFloors ?? 0 },
    time: world?.time ?? 0, arenaLocked: world?.zone.arenaLocked ?? false, bossDefeated: world?.zone.bossDefeated ?? false,
    hero: world ? { ...world.hero, classId: world.data.classId, aim: world.aim, maxHp: world.stats.health,
      attack: world.playerAttack, dodge: world.dodge } : null,
    enemies: world?.enemies.map((enemy) => ({ ...enemy, attack: world.enemyAttacks.get(enemy.id) ?? null })) ?? [],
    projectiles: world?.projectiles ?? [], areas: world?.areas ?? [],
  }));
}

export function installTestHook(target, { session, screens, update }) {
  if (!new URLSearchParams(target.location.search).has("test")) return;
  let ready = false;
  target.vaultTest = {
    get ready() { return ready; },
    start({ classId, seed, floor = 1 }) { session.start({ classId, seed, floor }); },
    snapshot() { return snapshot(session, screens.screen); },
    advance(seconds, intent = {}) {
      if (!Number.isFinite(seconds) || seconds < 0) throw new RangeError("Expected finite, non-negative seconds");
      const steps = Math.round(seconds / STEP);
      for (let i = 0; i < steps; i++) update(STEP, intent);
    },
  };
  return () => { ready = true; };
}

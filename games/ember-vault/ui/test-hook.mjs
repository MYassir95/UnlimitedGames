import { STEP } from "../sim/world.mjs";
import { hazardPhase } from "../zone.mjs";

function snapshot(session, screen) {
  const { world, state } = session;
  const status = state?.status ?? "idle", floor = state?.floor ?? 0;
  const statuses = (id) => [...(world.statuses.active.get(id)?.values() ?? [])];
  // Copy every nested value. Test callers must not be able to mutate actors or saved inventories.
  return JSON.parse(JSON.stringify({
    screen, status, floor, run: { status, floor, seed: state?.seed ?? null, maxFloors: state?.maxFloors ?? 0 },
    time: world?.time ?? 0, arenaLocked: world?.zone.arenaLocked ?? false, bossDefeated: world?.zone.bossDefeated ?? false,
    hero: world ? { ...world.hero, classId: world.data.classId, aim: world.aim, maxHp: world.stats.health,
      attack: world.playerAttack, dodge: world.dodge, shield: world.shield, statuses: statuses("hero"),
      cooldowns: world.skills.cooldowns, casting: world.skills.casting, bonuses: world.bonuses } : null,
    enemies: world?.enemies.map((enemy) => ({ ...enemy, attack: world.enemyAttacks.get(enemy.id) ?? null,
      statuses: statuses(enemy.id), stagger: world.statuses.buildup.get(enemy.id) ?? 0 })) ?? [],
    projectiles: world?.projectiles ?? [], areas: world?.areas ?? [],
    events: (world?.floor.events ?? []).map((event) => ({ ...event, state: world.zone.eventStates[event.id] ?? "untouched" })),
    hazards: (world?.floor.hazards ?? []).map((hazard) => ({ ...hazard, ...hazardPhase(hazard, world.time) })),
  }));
}

export function installTestHook(target, { session, screens, update, prepareFloor }) {
  if (!new URLSearchParams(target.location.search).has("test")) return;
  let ready = false;
  target.vaultTest = {
    get ready() { return ready; },
    start({ classId, seed, floor = 1, fixedRoute = false }) {
      const start = () => session.start({ classId, seed, floor, fixedRoute });
      const pending = prepareFloor?.(floor);
      return pending ? pending.then(start) : start();
    },
    snapshot() { return snapshot(session, screens.screen); },
    advance(seconds, intent = {}) {
      if (!Number.isFinite(seconds) || seconds < 0) throw new RangeError("Expected finite, non-negative seconds");
      const steps = Math.round(seconds / STEP);
      for (let i = 0; i < steps; i++) update(STEP, intent);
    },
  };
  return () => { ready = true; };
}

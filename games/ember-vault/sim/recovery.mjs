import { createFlowField } from "../../../template/src/ai/index.js";
import { canStandInZone } from "../combat.mjs";
import { blocked, insideArena, worldAt } from "../zone.mjs";

const copy = (value) => JSON.parse(JSON.stringify(value));

function arenaApproach(floor) {
  const walkable = (x, y) => {
    const point = worldAt({ x, y });
    return !blocked(floor, x, y) && canStandInZone(floor, point.x, point.z);
  };
  const entrance = createFlowField(floor, floor.entrance, { isBlocked: (x, y) =>
    !walkable(x, y) || insideArena(floor, worldAt({ x, y })) });
  const arena = createFlowField(floor, floor.arena.center, { isBlocked: (x, y) => !walkable(x, y) });
  const traps = new Set((floor.hazards ?? []).flatMap(({ cells }) => cells.map(({ x, y }) => y * floor.width + x)));
  let approach = worldAt(floor.entrance), bestArena = Infinity, bestEntrance = Infinity;
  for (let y = 0; y < floor.height; y++) for (let x = 0; x < floor.width; x++) {
    const toEntrance = entrance.costAt(x, y), toArena = arena.costAt(x, y);
    if (!Number.isFinite(toEntrance) || !Number.isFinite(toArena) || traps.has(y * floor.width + x)) continue;
    if (toArena < bestArena || (toArena === bestArena && toEntrance < bestEntrance)) {
      approach = worldAt({ x, y });
      bestArena = toArena;
      bestEntrance = toEntrance;
    }
  }
  return approach;
}

/** Record durable progress at floor entry or when the guardian's arena seals. */
export function captureRecovery(world, guardian) {
  const { floor, data, runtime } = world;
  const { player, zone } = copy({ player: data.player, zone: data.zone });
  // A seal can fire during a simulation step, before the session copies progression into the save.
  if (runtime) {
    player.level = runtime.progression.level;
    player.xp = runtime.progression.xp;
  }
  Object.assign(player, guardian ? arenaApproach(floor) : worldAt(floor.entrance));
  if (guardian) {
    const { id, kind, maxHp, damage, speed, xp } = zone.boss;
    zone.boss = { id, kind, ...worldAt(floor.arena.center), hp: maxHp, maxHp, damage, speed, xp, timer: 1, boss: true, phase: 1 };
    zone.bossDefeated = false;
    zone.arenaLocked = false;
    delete zone.blowsAtSeal;
    zone.enemies = zone.enemies.filter((enemy) => !enemy.returned && !enemy.summoned && (!enemy.event || enemy.champion));
    // Active summons and their trial clocks are discarded together. Completed events stay spent.
    for (const { id, kind } of floor.events ?? []) {
      if (kind === "champion" || zone.eventStates?.[id] !== "active") continue;
      delete zone.eventStates[id];
      if (zone.trials) delete zone.trials[id];
    }
  }
  return { guardian, player, zone, beforeOath: data.beforeOath ?? null };
}

/** Install independent copies so playing after a retry cannot mutate its checkpoint. */
export function applyRecovery(data, health) {
  const { player, zone } = copy(data.recovery);
  player.hp = health;
  Object.assign(data, { player, zone });
  if (data.recovery.beforeOath) data.beforeOath = data.recovery.beforeOath;
  else delete data.beforeOath;
  delete data.fight;
}

import { BOSSES, ITEMS } from "../data.mjs";
import { enemyKind, packKind } from "../attacks.mjs";
import { canStandInZone, refitBossHealth } from "../combat.mjs";
import { generateLegacyFloor, pickItem } from "../rules.mjs";
import { migrateLegacyZone, worldAt } from "../zone.mjs";

export function spawnPack(pack, level, multiplier) {
  return pack.cells.map((cell, index) => {
    const id = `${pack.id}-${index}`, elite = pack.elite && index === 0;
    const hp = (25 + level * 8) * multiplier * (elite ? 1.6 : 1);
    return { id, kind: packKind(id, elite), ...worldAt(cell), hp, maxHp: hp,
      damage: (5 + level * 2) * multiplier * (elite ? 1.3 : 1), speed: 1.15 + level * 0.1,
      xp: elite ? 20 : 12, timer: 0.8, elite };
  });
}

function newZoneState(data, floor, multiplier, rng) {
  const enemies = floor.encounters.flatMap((pack) => spawnPack(pack, floor.floor, multiplier));
  const definition = BOSSES[floor.floor - 1];
  const boss = { id: definition.id, kind: definition.id, ...worldAt(floor.arena.center), hp: definition.health * multiplier,
    maxHp: definition.health * multiplier, damage: definition.damage * multiplier,
    speed: definition.speed, xp: definition.xp, timer: 1, boss: true };
  const eligible = ITEMS.filter((item) => data.itemPool.includes(item.id) && !data.player.items.includes(item.id));
  const treasure = pickItem(eligible, rng);
  const shop = pickItem(eligible.filter((item) => item.id !== treasure?.id), rng);
  return { layoutVersion: floor.layoutVersion, enemies, boss, bossDefeated: false, arenaLocked: false, explored: [],
    treasure: { item: treasure?.id ?? "", claimed: false }, shop: { item: shop?.id ?? "", claimed: false } };
}

function restorePosition(actor, floor, arenaLocked) {
  const safe = (x, z) => canStandInZone(floor, x, z, Boolean(actor.boss && arenaLocked));
  if (safe(actor.x, actor.z)) return;
  let best = null, distance = Infinity;
  for (let y = 0; y < floor.height; y++) for (let x = 0; x < floor.width; x++) {
    const point = worldAt({ x, y });
    const d = Math.hypot(point.x - actor.x, point.z - actor.z);
    if (d < distance && safe(point.x, point.z)) { best = point; distance = d; }
  }
  if (!best) throw new Error("Zone contains no safe position for a restored actor");
  Object.assign(actor, best);
}

/** Only durable fields belong on data. Paths, attacks and effects live in the world. */
export function prepareZone(data, floor, multiplier, rng, seed) {
  if (data.floorNumber !== floor.floor) {
    data.floorNumber = floor.floor;
    data.zone = null;
    Object.assign(data.player, worldAt(floor.entrance));
  }
  const legacy = !data.zone && Boolean(data.rooms);
  if (!data.zone) {
    data.zone = newZoneState(data, floor, multiplier, rng);
    if (legacy) migrateLegacyZone(data, data.zone, floor, generateLegacyFloor({ seed, floor: floor.floor }));
    delete data.rooms;
    delete data.current;
  }
  const zone = data.zone;
  zone.layoutVersion ??= 1;
  refitBossHealth(zone.boss, BOSSES[floor.floor - 1].health * multiplier);
  for (const enemy of [...zone.enemies, zone.boss]) {
    enemy.kind ??= enemyKind(enemy);
    delete enemy.waypoint;
    restorePosition(enemy, floor, zone.arenaLocked);
  }
  restorePosition(data.player, floor, zone.arenaLocked);
  return legacy;
}

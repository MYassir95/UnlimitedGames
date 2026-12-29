import { BOSSES } from "../data.mjs";
import { enemyKind } from "../attacks.mjs";
import { canStandInZone, refitBossHealth } from "../combat.mjs";
import { generateLegacyFloor } from "../rules.mjs";
import { blocked, migrateLegacyZone, worldAt } from "../zone.mjs";
import { AFFIXES, createEnemy, enemyPower, nameElite } from "./enemies.mjs";
import { formation } from "./packs.mjs";
import { prepareEvents } from "./events.mjs";
import { adoptOffers, openingOffers } from "./offers.mjs";

export function spawnPack(pack, level, rng, power) {
  const kinds = formation(pack, level, rng);
  return pack.cells.map((cell, index) => createEnemy({ id: `${pack.id}-${index}`, elite: pack.elite && index === 0,
    kind: kinds[index], point: worldAt(cell), level, power }));
}

/** Where an elite leads instead of an ordinary enemy, besides the pack that always has one. Never where a run begins. */
function raiseElites(floor, count, rng) {
  if (!count) return floor.encounters;
  const free = rng.shuffle(floor.encounters.filter(({ id, elite, role }) => role && !elite && !(floor.floor === 1 && id === "pack-0"))).slice(0, count);
  return floor.encounters.map((pack) => free.includes(pack) ? { ...pack, elite: true } : pack);
}

/** The cells around the treasure, the shop and the guardian, for a hero who already knows where they are. */
function scouted(floor) {
  const found = [];
  for (const { x, y } of [floor.treasure, floor.shop, floor.arena.center]) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    if (!blocked(floor, x + dx, y + dy)) found.push((y + dy) * floor.width + x + dx);
  }
  return found;
}

function newZoneState(data, floor, build, rng) {
  const power = enemyPower(build.stats), guardian = enemyPower(build.stats, true);
  const enemies = raiseElites(floor, build.stats.elites, rng.fork("elites")).flatMap((pack) => spawnPack(pack, floor.floor, rng.fork(pack.id), power));
  const definition = BOSSES[floor.floor - 1];
  const boss = { id: definition.id, kind: definition.id, ...worldAt(floor.arena.center), hp: definition.health * guardian.health,
    maxHp: definition.health * guardian.health, damage: definition.damage * guardian.damage,
    speed: definition.speed * guardian.speed, xp: definition.xp, timer: 1, boss: true };
  return { layoutVersion: floor.layoutVersion, enemies, boss, bossDefeated: false, arenaLocked: false,
    explored: build.stats.scout ? scouted(floor) : [], offers: openingOffers(data, floor, build, rng) };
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
export function prepareZone(data, floor, build, rng, seed) {
  if (data.floorNumber !== floor.floor) {
    data.floorNumber = floor.floor;
    data.zone = null;
    Object.assign(data.player, worldAt(floor.entrance));
  }
  const legacy = !data.zone && Boolean(data.rooms);
  if (!data.zone) {
    data.zone = newZoneState(data, floor, build, rng);
    if (legacy) migrateLegacyZone(data, data.zone, floor, generateLegacyFloor({ seed, floor: floor.floor }));
    delete data.rooms;
    delete data.current;
  }
  const zone = data.zone;
  zone.layoutVersion ??= 1;
  adoptOffers(zone, floor, data.player.items);
  if (!zone.eventStates) prepareEvents({ data, floor, build, rng });
  refitBossHealth(zone.boss, BOSSES[floor.floor - 1].health * enemyPower(build.stats, true).health);
  zone.boss.phase ??= zone.boss.hp <= zone.boss.maxHp / 2 ? 2 : 1;
  for (const enemy of [...zone.enemies, zone.boss]) {
    enemy.kind ??= enemyKind(enemy);
    if (enemy.elite) nameElite(enemy, floor.floor, rng.fork(enemy.id).pick(AFFIXES));
    delete enemy.waypoint;
    restorePosition(enemy, floor, zone.arenaLocked);
  }
  restorePosition(data.player, floor, zone.arenaLocked);
  return legacy;
}

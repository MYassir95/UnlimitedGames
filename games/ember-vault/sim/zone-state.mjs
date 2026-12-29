import { BOSSES } from "../data.mjs";
import { enemyKind } from "../attacks.mjs";
import { canStandInZone, refitBossHealth } from "../combat.mjs";
import { generateLegacyFloor } from "../rules.mjs";
import { blocked, migrateLegacyZone, worldAt } from "../zone.mjs";
import { AFFIXES, createEnemy, enemyPower, nameElite } from "./enemies.mjs";
import { formation } from "./packs.mjs";
import { prepareEvents } from "./events.mjs";
import { adoptOffers, openingOffers } from "./offers.mjs";

/** `pack.elite` is whether an elite leads it, or how many do. */
export function spawnPack(pack, level, rng, power) {
  const kinds = formation(pack, level, rng), leaders = Number(pack.elite ?? 0);
  return pack.cells.map((cell, index) => createEnemy({ id: `${pack.id}-${index}`, elite: index < leaders,
    kind: index > 0 && index < leaders ? "elite" : kinds[index], point: worldAt(cell), level, power }));
}

/**
 * Elites in place of ordinary enemies, besides the one that every zone has. Packs without a leader come first, and when all
 * have one, a second joins it, so a hardship always gives what it is paid for. Never where a run begins.
 */
function raiseElites(floor, count, rng) {
  const packs = floor.encounters.filter(({ id, role }) => role && !(floor.floor === 1 && id === "pack-0"));
  if (!count || !packs.length) return floor.encounters;
  const order = [...rng.shuffle(packs.filter(({ elite }) => !elite)), ...packs.filter(({ elite }) => elite)];
  const more = (pack) => order.includes(pack) ? Math.floor((count + order.length - 1 - order.indexOf(pack)) / order.length) : 0;
  return floor.encounters.map((pack) => more(pack) ? { ...pack, elite: Number(Boolean(pack.elite)) + more(pack) } : pack);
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

/** More uses than any limit. */
const USED_UP = 999;
/** How often each limited effect was used. Whatever is no count there means used up, or damage to a save would bring lives back. */
const soundUses = (spent) => spent && typeof spent === "object" ? Object.fromEntries(Object.entries(spent).map(([id, uses]) => [id, Number.isInteger(uses) && uses >= 0 ? uses : USED_UP])) : {};

/** Only durable fields belong on data. Paths live in the world, and a fight goes through sim/fight.mjs. */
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
  const zone = data.zone, { player } = data;
  // v0.8.0 wrote down the last ember with the hero.
  for (const holder of [data, zone]) if ("spent" in holder) holder.spent = soundUses(holder.spent);
  if (player.lastEmberSpent) data.spent = { ...data.spent, web: 1 };
  delete player.lastEmberSpent;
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

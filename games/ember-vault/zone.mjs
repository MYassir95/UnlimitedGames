import { createBspDungeon, createRng, TILE_IDS, validateConnectivity } from "../../template/src/procgen/index.js";
import { createFlowField } from "../../template/src/ai/index.js";
import { sampleSmoothGrid } from "../../template/src/graphics/contours.js";
import { brokenGate } from "./zone-gate.mjs";
import { raiseCover } from "./zone-cover.mjs";
import { hollowCourt } from "./zone-court.mjs";
import { vault } from "./zone-vault.mjs";

export const TILE_SIZE = 2;

export function cellAt(x, z) {
  return { x: Math.round(x / TILE_SIZE), y: Math.round(z / TILE_SIZE) };
}

export function worldAt(cell) {
  return { x: cell.x * TILE_SIZE, z: cell.y * TILE_SIZE };
}

/** How much room each solid thing takes. A champion stands in the middle of its event itself, and a ring is empty. */
const ROOM = { shrine: 1.6, ambush: 1.3, vigil: 0.8, bell: 1.3, treasure: 1.15, shop: 1.6 };
const standing = new WeakMap();
/** Everything in a zone that cannot be walked through: its chests, its shrine and the merchant's stall. */
function thingsIn(zone) {
  if (!standing.has(zone)) {
    const things = [...(zone.events ?? []), ...["treasure", "shop"].map((kind) => ({ kind, cell: zone[kind] }))];
    standing.set(zone, things.filter(({ kind, cell }) => ROOM[kind] && cell).map(({ kind, cell }) => ({ cell, ...worldAt(cell), room: ROOM[kind] })));
  }
  return standing.get(zone);
}
export const standsAt = (zone, x, y) => thingsIn(zone).some(({ cell }) => cell.x === x && cell.y === y);
export const standsInTheWay = (zone, x, z) => thingsIn(zone).some((thing) => Math.hypot(thing.x - x, thing.z - z) < thing.room);

export function blocked(zone, x, y) {
  return x < 0 || y < 0 || x >= zone.width || y >= zone.height
    || zone.layers[0].data[y * zone.width + x] !== TILE_IDS.floor;
}

export function generateClassicZone({ seed, floor }) {
  const zone = createBspDungeon({ seed, width: 43, height: 35, minRoomSize: 5, maxRoomSize: 9, minLeafSize: 9, maxLeafSize: 16, lootCount: 0, enemyCount: 0 });
  const rng = createRng(`${seed}:zone`);
  const rooms = zone.metadata.rooms;
  const start = rooms[0];
  const field = createFlowField(zone, start.center, { isBlocked: (x, y) => blocked(zone, x, y) });
  const sorted = rooms.slice(1).sort((a, b) => field.costAt(b.center.x, b.center.y) - field.costAt(a.center.x, a.center.y));
  const arena = sorted.shift();
  const choices = rng.shuffle(sorted);
  const treasure = choices.shift();
  const shop = choices.shift();
  zone.floor = floor;
  zone.layoutVersion = 1;
  zone.entrance = start.center;
  zone.arena = arena;
  zone.treasure = treasure.center;
  zone.shop = shop.center;
  zone.encounters = choices.map((room, index) => {
    const cells = [];
    for (let y = room.y; y < room.y + room.height; y++) {
      for (let x = room.x; x < room.x + room.width; x++) {
        if (!blocked(zone, x, y)) cells.push({ x, y });
      }
    }
    return { id: `pack-${index}`, cells: rng.shuffle(cells).slice(0, 2 + floor), elite: index === 0 };
  });
  for (const point of [zone.arena.center, zone.treasure, zone.shop]) {
    validateConnectivity(zone, { start: zone.entrance, exit: point });
  }
  return zone;
}

export function generateZone({ seed, floor, layoutVersion = 4 }) {
  if (layoutVersion === 1) return generateClassicZone({ seed, floor });
  if (layoutVersion === 2) return generateCaveZone({ seed, floor });
  if (layoutVersion === 3 || layoutVersion === 4 || (layoutVersion === 5 && floor === 1)) {
    const generate = [brokenGate, hollowCourt, vault][floor - 1];
    if (!generate) throw new RangeError(`Unknown floor ${floor}`);
    const zone = generate({ seed, floor, layoutVersion });
    return layoutVersion > 3 ? raiseCover(zone) : zone;
  }
  throw new RangeError(`Unknown zone layout ${layoutVersion}`);
}

/** Seconds on the simulation clock. Progress runs from zero to one within each phase. */
export function hazardPhase({ period, warn, active, offset }, time) {
  const t = ((time + offset) % period + period) % period;
  const strike = period - active, idle = strike - warn;
  if (t < idle) return { phase: "idle", progress: t / idle };
  if (t < strike) return { phase: "warn", progress: (t - idle) / warn };
  return { phase: "active", progress: (t - strike) / active };
}

function generateCaveZone(options) {
  const zone = generateClassicZone(options);
  const rng = createRng(`${options.seed}:cave`);
  const terrain = zone.layers[0].data;
  const original = terrain.slice();
  for (let y = 1; y < zone.height - 1; y++) for (let x = 1; x < zone.width - 1; x++) {
    const index = y * zone.width + x;
    if (original[index] === TILE_IDS.floor) continue;
    let neighbors = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (original[(y + dy) * zone.width + x + dx] === TILE_IDS.floor) neighbors++;
    }
    if (neighbors >= 4 || (neighbors >= 2 && rng.chance(0.35))) terrain[index] = TILE_IDS.floor;
  }
  const arena = zone.arena;
  arena.radius = 6;
  for (let y = 1; y < zone.height - 1; y++) for (let x = 1; x < zone.width - 1; x++) {
    if (Math.hypot(x - arena.center.x, y - arena.center.y) <= arena.radius) terrain[y * zone.width + x] = TILE_IDS.floor;
  }
  zone.encounters = zone.encounters.map((pack) => ({
    ...pack, cells: pack.cells.filter((cell) => Math.hypot(cell.x - arena.center.x, cell.y - arena.center.y) > arena.radius + 1),
  }));
  zone.layoutVersion = 2;
  for (const point of [zone.arena.center, zone.treasure, zone.shop]) {
    validateConnectivity(zone, { start: zone.entrance, exit: point });
  }
  return zone;
}

export function floorField(zone, x, z) {
  return sampleSmoothGrid(x / TILE_SIZE, z / TILE_SIZE, (cx, cy) => !blocked(zone, cx, cy));
}

export function insideArena(zone, position) {
  if (zone.arena.radius) {
    const center = worldAt(zone.arena.center);
    return Math.hypot(position.x - center.x, position.z - center.z) <= zone.arena.radius * TILE_SIZE;
  }
  const cell = cellAt(position.x, position.z);
  const a = zone.arena;
  return cell.x >= a.x && cell.x < a.x + a.width && cell.y >= a.y && cell.y < a.y + a.height;
}

export function canUsePortal(zoneState, player, zone) {
  return zoneState.bossDefeated && Math.hypot(player.x - zone.arena.center.x * TILE_SIZE, player.z - zone.arena.center.y * TILE_SIZE) < 3;
}

export function migrateLegacyZone(data, zoneState, zone, legacyFloor) {
  const old = Object.entries(data.rooms ?? {}).map(([id, state]) => ({
    ...state, kind: legacyFloor.rooms.find((room) => room.id === id)?.type,
  }));
  const boss = old.flatMap((room) => room.enemies ?? []).find((enemy) => enemy.id === zoneState.boss.id);
  if (boss && boss.hp <= 0) {
    zoneState.boss.hp = 0;
    zoneState.bossDefeated = true;
  } else if (boss) {
    // Bosses have more health than they did then, so the wound is carried over as a share.
    zoneState.boss.hp = zoneState.boss.maxHp * Math.min(1, boss.hp / (boss.maxHp || zoneState.boss.maxHp));
  }
  for (const kind of ["treasure", "shop"]) {
    const legacy = old.find((room) => room.kind === kind);
    if (legacy) zoneState[kind] = { item: legacy.item, claimed: legacy.claimed };
  }
  data.player.x = zone.entrance.x * TILE_SIZE;
  data.player.z = zone.entrance.y * TILE_SIZE;
  return zoneState;
}

import { createBspDungeon, createRng, TILE_IDS, validateConnectivity } from "../../template/src/procgen/index.js";
import { createFlowField } from "../../template/src/ai/index.js";

export const TILE_SIZE = 2;

export function cellAt(x, z) {
  return { x: Math.round(x / TILE_SIZE), y: Math.round(z / TILE_SIZE) };
}

export function worldAt(cell) {
  return { x: cell.x * TILE_SIZE, z: cell.y * TILE_SIZE };
}

export function blocked(zone, x, y) {
  return x < 0 || y < 0 || x >= zone.width || y >= zone.height
    || zone.layers[0].data[y * zone.width + x] !== TILE_IDS.floor;
}

export function generateZone({ seed, floor }) {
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

export function insideArena(zone, position) {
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
    zoneState.boss.hp = Math.min(zoneState.boss.maxHp, boss.hp);
  }
  for (const kind of ["treasure", "shop"]) {
    const legacy = old.find((room) => room.kind === kind);
    if (legacy) zoneState[kind] = { item: legacy.item, claimed: legacy.claimed };
  }
  data.player.x = zone.entrance.x * TILE_SIZE;
  data.player.z = zone.entrance.y * TILE_SIZE;
  return zoneState;
}

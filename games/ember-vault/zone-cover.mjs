import { createRng, TILE_IDS } from "../../template/src/procgen/index.js";

/** How far cover may stand from the nearest of a pack, in cells: close enough to be driven against, never in its lane. */
const NEAR = 1.4, FAR = 2.7;
const apart = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/** Distance from a cell to a line of cells. */
function off(point, line) {
  let nearest = Infinity;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i], dx = b.x - a.x, dy = b.y - a.y, long = dx * dx + dy * dy;
    const t = long ? Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / long)) : 0;
    nearest = Math.min(nearest, apart(point, { x: a.x + dx * t, y: a.y + dy * t }));
  }
  return nearest;
}

/**
 * Stands a broken pillar beside each pack that has room for one: something to break a line of fire, and to drive an
 * enemy against. It keeps out of the first ten metres of the pack's lane, the worn way, every trap and every other
 * place, and there is always open floor all the way round it.
 */
export function raiseCover(zone) {
  const rng = createRng(`${zone.metadata.seed}:cover`), { width, height, arena } = zone, ground = zone.layers[0].data;
  const floor = (x, y) => x >= 0 && y >= 0 && x < width && y < height && ground[y * width + x] === TILE_IDS.floor;
  const ways = zone.metadata.ways ?? [[zone.entrance, arena.center]], plates = zone.hazards.flatMap(({ cells }) => cells);
  const places = [zone.treasure, zone.shop, ...zone.events.filter(({ kind }) => kind !== "ring" && kind !== "vigil").map(({ cell }) => cell)];
  const wide = zone.events.filter(({ kind }) => kind === "ring" || kind === "vigil").map(({ cell }) => cell), foes = zone.encounters.flatMap(({ cells }) => cells);
  for (const { cells } of zone.encounters) {
    const [front, back] = cells, ahead = { x: (back.x - front.x) / 3, y: (back.y - front.y) / 3 }, spots = [];
    for (let y = front.y - 6; y <= front.y + 6; y++) for (let x = front.x - 6; x <= front.x + 6; x++) {
      const spot = { x, y }, nearest = Math.min(...cells.map((cell) => apart(cell, spot)));
      if (nearest < NEAR || nearest > FAR || !floor(x, y)) continue;
      const along = (x - front.x) * ahead.x + (y - front.y) * ahead.y, across = Math.abs((x - front.x) * ahead.y - (y - front.y) * ahead.x);
      if (along >= -2 && along <= 3 && across <= 2) continue;
      if ([-1, 0, 1].some((dx) => [-1, 0, 1].some((dy) => !floor(x + dx, y + dy)))) continue;
      if (ways.some((way) => off(spot, way) < 1.3) || plates.some((cell) => apart(cell, spot) < 1.5) || places.some((cell) => apart(cell, spot) < 2.9)) continue;
      if (wide.some((cell) => apart(cell, spot) < 4) || apart(spot, arena.center) < arena.radius + 3 || foes.some((cell) => apart(cell, spot) < NEAR)) continue;
      spots.push({ ...spot, nearest: nearest + rng.next() * 0.3 });
    }
    const [best] = spots.sort((a, b) => a.nearest - b.nearest);
    if (best) ground[best.y * width + best.x] = TILE_IDS.wall;
  }
  return zone;
}

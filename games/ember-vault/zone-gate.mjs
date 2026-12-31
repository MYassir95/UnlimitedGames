import { createRng, TILE_IDS } from "../../template/src/procgen/index.js";
import { cell, planZone } from "./zone-plan.mjs";

/**
 * The ravine doubles back at three broad shelves. Each outside bend hides a reward. Since layout 4 a goat path joins the
 * first and last of these behind the second shelf, by way of a trial.
 */
export function brokenGate(options) {
  const rng = createRng(`${options.seed}:ravine`), side = rng.pick([-1, 1]);
  const start = cell(22 + rng.int(-2, 2), 5), bends = [];
  for (let i = 0, y = 5; i < 3; i++) {
    const out = i === 1 ? -side : side;
    y += rng.int(10, 12);
    bends.push(cell(22 + out * rng.int(4, 7), y));
  }
  const last = bends[2], arena = cell(last.x + rng.int(-2, 2), last.y + 14);
  const { zone, tile, room, pack, hazard, reward } = planZone(options, "gate", 45, start, arena);
  // Keep the curve in cell coordinates for the worn way through each fork.
  const way = [start];
  zone.metadata.ways = [way];
  const shelf = (point, r) => {
    const radius = r + 0.35 + rng.next() * 0.5;
    room(point, r, (x, y) => Math.hypot(x, y) <= radius);
  };
  // A sweep of overlapping discs leaves no pinched diagonal corners, even on the steepest turn.
  const trail = (a, b, bow, edge = 0) => {
    const dx = b.x - a.x, dy = b.y - a.y, length = Math.hypot(dx, dy);
    const r = 1.65 + rng.next() * 0.35, lip = new Map();
    for (let i = 0; i <= 32; i++) {
      const t = i / 32, bend = bow * 4 * t * (1 - t) / length;
      const x = a.x + dx * t - dy * bend, y = a.y + dy * t + dx * bend;
      if (i && i % 4 === 0 && (b === arena || bends.includes(b))) way.push(cell(x, y));
      for (let j = Math.ceil(y - r); j <= y + r; j++) for (let k = Math.ceil(x - r); k <= x + r; k++) {
        if (Math.hypot(k - x, j - y) > r) continue;
        tile(k, j);
        if (edge && (j === a.y + 5 || j === a.y + 6) && (!lip.has(j) || k * edge > lip.get(j).x * edge)) lip.set(j, cell(k, j));
      }
    }
    // On sharp turns two consecutive rows can be far apart. Only contiguous stone falls together.
    if (edge) {
      const [first, next] = lip.values();
      hazard("ledge", first.x === next.x ? [first, next] : [first], 6, 1.5, 1, rng.int(0, 5));
    }
  };
  shelf(start, 3);
  const rewards = rng.shuffle(["shop", "treasure", "event"]), pockets = [];
  bends.forEach((point, i) => {
    const out = i === 1 ? -side : side;
    const pocket = cell(22 + out * 17, point.y + rng.int(-2, 2));
    trail(i ? bends[i - 1] : start, point, rng.pick([-1, 1]) * (1 + rng.next()), i === 2 ? -side : 0);
    shelf(point, 4);
    pack(point, i === 2 ? "guard" : "path", 0, 1, i === 2);
    trail(point, pocket, rng.pick([-1, 1]) * 1.5);
    shelf(pocket, 4);
    if (i !== 1) pockets.push(pocket);
    const kind = rewards[i];
    // What can be taken lies at the back, behind whoever guards it.
    reward(kind, kind === "event" ? pocket : cell(pocket.x, pocket.y + 3));
    if (kind !== "event") pack(pocket, "pocket", out, 0);
  });
  if (zone.layoutVersion > 3) {
    const [upper, lower] = pockets, yard = cell(22 + side * 14, Math.round((upper.y + lower.y) / 2));
    trail(upper, yard, side * 1.5);
    trail(yard, lower, side * 1.5);
    shelf(yard, 5);
    reward("trial", yard);
  }
  trail(last, arena, 0, side);
  // A disc grazing a cell centre on the outside of a curve can leave a one-tile spur.
  const { width, layers } = zone, ground = layers[0].data;
  for (let i = 0; i < ground.length; i++) {
    if (ground[i] !== TILE_IDS.floor) continue;
    const adjacent = [i - 1, i + 1, i - width, i + width].filter((n) => ground[n] === TILE_IDS.floor);
    if (adjacent.length < 2) ground[i] = TILE_IDS.wall;
  }
  return zone;
}

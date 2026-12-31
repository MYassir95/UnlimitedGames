import { createRng, FEATURE_IDS, TILE_IDS } from "../../template/src/procgen/index.js";

export const cell = (x, y) => ({ x, y });

// The run kit appends the floor number. Draw one order for the whole run, then take
// different pairs from it without needing any mutable state from the previous floor.
function eventOrder(seed, floor) {
  const run = String(seed).replace(/:floor:\d+$/, "");
  const [a, b, c] = createRng(`${run}:events`).shuffle(["shrine", "ambush", "champion"]);
  return [[a], [b, c], [c, a]][floor - 1];
}

/**
 * One trial a floor, and never the same one twice in a run. The Court has none that needs a pack further on, since its
 * trial lies beside the last.
 */
function trialFor(seed, floor) {
  const rng = createRng(`${String(seed).replace(/:floor:\d+$/, "")}:trials`), court = rng.pick(["ring", "vigil"]);
  const [gate, vault] = rng.shuffle(["ring", "vigil", "bell"].filter((kind) => kind !== court));
  return [gate, court, vault][floor - 1];
}

/** Tools shared by the three layouts. Positions and room sizes are in cells. */
export function planZone({ seed, floor, layoutVersion = 3 }, theme, width, entrance, center) {
  const height = center.y + 9, terrain = Array(width * height).fill(TILE_IDS.wall);
  const features = Array(width * height).fill(FEATURE_IDS.empty);
  const layers = [{ name: "terrain", data: terrain }, { name: "features", data: features }];
  const rooms = [], encounters = [], events = [], hazards = [], kinds = eventOrder(seed, floor);
  const metadata = { seed, generator: theme, start: entrance, exit: center, rooms };
  const arena = { center, radius: 6, x: center.x - 6, y: center.y - 6, width: 13, height: 13 };
  const zone = { width, height, tileSize: 16, tileset: "procgen-basic", layers, metadata,
    layoutVersion, theme, floor, entrance, arena, encounters, events, hazards };
  features[entrance.y * width + entrance.x] = FEATURE_IDS.start;
  features[center.y * width + center.x] = FEATURE_IDS.exit;
  const tile = (x, y, id = TILE_IDS.floor) => { terrain[y * width + x] = id; };
  const rect = (x, y, halfWidth, halfHeight) => {
    for (let j = y - halfHeight; j <= y + halfHeight; j++) for (let i = x - halfWidth; i <= x + halfWidth; i++) tile(i, j);
  };
  const room = (point, r, contains = () => true) => {
    rooms.push({ id: `room-${rooms.length}`, center: point, x: point.x - r, y: point.y - r, width: 2 * r + 1, height: 2 * r + 1 });
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (contains(i, j)) tile(point.x + i, point.y + j);
  };
  // Allow for the hero's footprint and rounded cell corners all the way around the lock.
  for (let j = -6; j <= 6; j++) for (let i = -6; i <= 6; i++) {
    if (Math.hypot(i, j) <= 6.8) tile(center.x + i, center.y + j);
  }

  // First cell holds the approach, second has a clear shot over it. Flanks
  // are offset from this line, leaving a lane around either end of the rank.
  const pack = (point, role, dx, dy, elite = false) => {
    const ranks = [[0, -1], [0, 2], [-2, 0], [2, 0], [1, 1]];
    const cells = ranks.slice(0, 2 + floor).map(([side, depth]) =>
      cell(point.x + dx * depth - dy * side, point.y + dy * depth + dx * side));
    encounters.push({ id: `pack-${encounters.length}`, role, cells, elite });
  };
  const reward = (kind, point) => {
    if (kind === "event") {
      const id = `event-${events.length}`;
      events.push({ id, kind: kinds[events.length], cell: point, radius: 3 }); // Activation distance in metres.
    } else if (kind === "trial") events.push({ id: "trial", kind: trialFor(seed, floor), cell: point, radius: 3 });
    else zone[kind] = point;
  };
  const hazard = (kind, cells, period, warn, active, offset) => {
    hazards.push({ id: `hazard-${hazards.length}`, kind, cells, period, warn, active, offset });
  };
  return { zone, tile, rect, room, pack, reward, hazard };
}

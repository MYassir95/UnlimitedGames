import { createRng, TILE_IDS } from "../../template/src/procgen/index.js";
import { cell, planZone } from "./zone-plan.mjs";

/** Paired transepts, four chapels and a raised choir on one sight line to the throne. */
export function hollowCourt(options) {
  const rng = createRng(`${options.seed}:court`), axis = 20;
  const first = rng.int(17, 18), second = first + rng.int(10, 12), choir = second + rng.int(10, 11);
  const start = cell(axis, 5), arena = cell(axis, choir + 13);
  const { zone, tile, rect, room, pack, hazard, reward } = planZone(options, "court", 41, start, arena);
  const aisle = rng.int(4, 5), pillars = [];
  zone.metadata.pillars = pillars;
  room(start, 3);
  for (let y = start.y; y < arena.y; y++) {
    const hall = y >= first - 4 && y <= second + 4;
    rect(axis, y, hall ? aisle + 2 : 1, 0);
  }
  // Alternate which side has the reward and which holds a special encounter.
  const sides = rng.shuffle([-1, 1]), late = zone.layoutVersion > 3, rewards = rng.shuffle([late ? "" : "shop", "treasure"]);
  for (const [i, y] of [first, second].entries()) {
    const r = rng.int(3, 4), reach = rng.int(13, 14);
    for (const side of sides) {
      const chapel = cell(axis + side * reach, y);
      rect(axis + side * 9, y, 4, 1);
      room(chapel, r, (x, z) => x * side < r || Math.abs(z) <= r - 2);
      const kind = side === sides[i] ? rewards[i] : "event";
      // What can be taken lies at the back, behind whoever guards it.
      if (kind) reward(kind, kind === "event" ? chapel : cell(chapel.x + side * (r - 2), y + r - 1));
      if (kind !== "event") pack(chapel, "pocket", side, 0);
      // The banks rise half a beat apart. Stagger the gaps across the aisle.
      const offset = side === sides[i] ? 0 : 2;
      for (const row of [-3, 3]) {
        const inner = side * sides[i] === Math.sign(row) ? 0 : 3;
        const cells = Array.from({ length: aisle - inner }, (_, k) => cell(axis + side * (k + inner), y + row));
        hazard("blades", cells, 4, 1, 0.75, row > 0 ? 2 - offset : offset);
      }
    }
    pack(cell(axis, y), i ? "path" : "guard", 0, 1);
  }
  for (const side of [-1, 1]) for (const y of [first - 3, first + 3, second - 3, second + 3]) {
    const x = axis + side * aisle;
    tile(x, y, TILE_IDS.wall);
    pillars.push(cell(x, y));
  }
  if (late) {
    // A side chapel off the choir, with a second door to the transept before it. Across from it the trader waits.
    const side = rng.pick([-1, 1]), crypt = cell(axis + side * 13, choir);
    rect(axis + side * 7, choir, 4, 1);
    rect(crypt.x, Math.round((second + choir) / 2), 1, Math.ceil((choir - second) / 2));
    room(crypt, 4, (x, y) => Math.abs(x) + Math.abs(y) <= 6);
    reward("trial", crypt);
    const niche = cell(axis - side * 7, choir);
    rect(niche.x, niche.y, 2, 2);
    reward("shop", cell(niche.x - side, niche.y));
  }
  const dais = cell(axis, choir);
  room(dais, 4, (x, y) => Math.abs(x) + Math.abs(y) <= 6);
  pack(dais, "guard", 0, 1, true);
  return zone;
}

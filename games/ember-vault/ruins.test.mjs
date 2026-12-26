import test from "node:test";
import assert from "node:assert/strict";
import { generateFloor } from "./rules.mjs";
import { TILE_SIZE, blocked } from "./zone.mjs";
import { lancet, pathToArena, planCliffs, planRuins, planGrass, ruinGeometries, wallGeometries } from "./render/ruins.mjs";
import { planAlcoves } from "./render/scenery.mjs";
import { buildTerrain } from "./render/terrain.mjs";

const SEEDS = ["s1a", "s1b", "s1c", "s1d", "k3"];
const zoneFor = (seed) => generateFloor({ seed: `${seed}:floor:1`, floor: 1 });
const terrainFor = (zone, seed) => buildTerrain(zone, { seed, niches: planAlcoves(zone, seed) });

/** How far a point reaches into the nearest cell an actor can stand in, or 0 outside all of them. */
function intrusion(zone, x, z) {
  const cx = Math.round(x / TILE_SIZE), cy = Math.round(z / TILE_SIZE);
  if (blocked(zone, cx, cy)) return 0;
  let depth = TILE_SIZE;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    if (!blocked(zone, cx + dx, cy + dy)) continue;
    const near = (centre, step, at) => Math.max(0, Math.abs(at - (centre + step) * TILE_SIZE) - TILE_SIZE / 2);
    depth = Math.min(depth, Math.hypot(near(cx, dx, x), near(cy, dy, z)));
  }
  return depth;
}

for (const seed of SEEDS) test(`no ruin or wall stone stands where an actor can walk (${seed})`, () => {
  const zone = zoneFor(seed), { near } = ruinGeometries(planRuins(zone, seed), seed);
  let worst = 0;
  for (const geometry of [...near, ...wallGeometries(zone, terrainFor(zone, seed), seed)]) {
    const { array } = geometry.attributes.position;
    // Higher stone may lean out over a path; an actor passes beneath it.
    for (let i = 0; i < array.length; i += 3) if (array[i + 1] > 0.12 && array[i + 1] < 2.6) worst = Math.max(worst, intrusion(zone, array[i], array[i + 2]));
  }
  // Rounded corners of the walkable area leave at most this much of a cell to the walls.
  assert.ok(worst < 0.6, `a stone reaches ${worst.toFixed(2)} m into a walkable cell`);
});

test("ruins depend only on the zone and its seed", () => {
  const zone = zoneFor("s1a");
  assert.deepEqual(planRuins(zone, "s1a"), planRuins(zoneFor("s1a"), "s1a"));
  assert.notDeepEqual(planRuins(zone, "s1a").bays, planRuins(zone, "other").bays);
});

test("the path runs from the entrance to the guardian over open ground", () => {
  const zone = zoneFor("s1a"), path = pathToArena(zone);
  assert.deepEqual(path.at(-1), zone.entrance);
  assert.deepEqual({ ...path[0] }, { ...zone.arena.center });
  for (const cell of path) assert.equal(blocked(zone, cell.x, cell.y), false);
});

test("cliff faces and grass keep to their own ground", () => {
  const zone = zoneFor("s1a");
  for (const { x, z } of planCliffs(terrainFor(zone, "s1a"), "s1a")) assert.equal(intrusion(zone, x, z), 0);
  for (const { x, z } of planGrass(zone, "s1a")) assert.equal(blocked(zone, Math.round(x / TILE_SIZE), Math.round(z / TILE_SIZE)), false);
});

test("a pointed opening closes at its tip", () => {
  assert.equal(lancet(1.2, 3, 2), 1.2);
  assert.ok(lancet(1.2, 3, 4) < 1.2 && lancet(1.2, 3, 4) > 0);
  assert.equal(lancet(1.2, 3, 3 + 1.2 * Math.sqrt(3) + 0.01), 0);
});

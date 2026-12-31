import test from "node:test";
import assert from "node:assert/strict";
import { generateFloor } from "./rules.mjs";
import { TILE_SIZE, blocked, worldAt } from "./zone.mjs";
import { lancet, pathToArena, planCliffs, planRuins, planGrass, ruinGeometries, wallGeometries } from "./render/ruins.mjs";
import { planAlcoves } from "./render/scenery.mjs";
import { createSight } from "./render/sight.mjs";
import { PLAY_VIEW } from "./ui/director.mjs";
import { createArpgCamera } from "../../template/src/genres/arpg/index.js";
import { buildTerrain } from "./render/terrain.mjs";

const SEEDS = ["s1a", "s1b", "s1c", "s1d", "k3", "m7"];
const FLOORS = [1, 2, 3];
const zoneFor = (seed, floor = 1) => generateFloor({ seed: `${seed}:floor:${floor}`, floor });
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

for (const floor of FLOORS) for (const seed of SEEDS) test(`no ruin or wall stone stands where an actor can walk (floor ${floor}, ${seed})`, () => {
  const zone = zoneFor(seed, floor), { near } = ruinGeometries(planRuins(zone, seed), seed);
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
  for (const floor of FLOORS) assert.deepEqual(planRuins(zoneFor("s1a", floor), "s1a"), planRuins(zoneFor("s1a", floor), "s1a"));
  assert.notDeepEqual(planRuins(zone, "s1a").bays, planRuins(zone, "other").bays);
});

test("every guardian's hall has its own landmark, clear of the fight", () => {
  for (const seed of SEEDS) {
    const [nave, throne, dome] = FLOORS.map((floor) => {
      const zone = zoneFor(seed, floor), plan = planRuins(zone, seed), center = worldAt(zone.arena.center), rim = zone.arena.radius * TILE_SIZE;
      const tall = [...plan.bays, ...plan.columns, ...plan.ribs, ...plan.shards, ...plan.statues, ...(plan.throne ? [plan.throne] : [])];
      for (const { x, z } of tall) assert.ok(Math.hypot(x - center.x, z - center.z) > rim, `${seed}, floor ${floor}: a landmark stands in the arena`);
      return { ...plan, atArena: (list) => list.filter(({ x, z }) => Math.hypot(x - center.x, z - center.z) < rim + 6).length };
    });
    assert.ok(nave.atArena(nave.bays) >= 3 && !nave.throne, `${seed}: the first hall has its walls`);
    assert.ok(throne.throne && throne.atArena(throne.columns) >= 4, `${seed}: the second has a throne and columns`);
    assert.ok(dome.atArena(dome.ribs) >= 4 && dome.shards.length >= 3 && !dome.throne, `${seed}: the third has ribs and shards`);
  }
});

test("the sight line runs towards the camera the game is played with", () => {
  const zone = zoneFor("s1a"), { hides } = createSight(zone), { x, z } = worldAt(zone.arena.center), camera = createArpgCamera({ ...PLAY_VIEW });
  camera.followImmediately({ x, y: 0, z });
  const view = camera.getViewProjection(1.6), rim = zone.arena.radius * TILE_SIZE + 3;
  const onScreen = (point) => [0, 1].map((row) => (view[row] * point[0] + view[4 + row] * point[1] + view[8 + row] * point[2] + view[12 + row]) / (view[3] * point[0] + view[7] * point[1] + view[11] * point[2] + view[15]));
  // Six metres up, where the eye looks straight at the middle of the arena.
  const back = 6 / Math.tan(PLAY_VIEW.pitch), covering = [-1, 1].filter((side) => Math.hypot(...onScreen([x, 6, z + side * back])) < 1e-3);
  assert.equal(covering.length, 1);
  const near = z + covering[0] * (rim + 1), far = z - covering[0] * (rim + 1);
  assert.ok(hides(x, 6, near), "stone on the camera's side covers the arena");
  assert.ok(!hides(x, 6, far), "stone on the far side covers none of it");
});

test("no ruin or wall stands between the camera and the ground a guardian is fought on", () => {
  for (const floor of FLOORS) for (const seed of SEEDS) {
    const zone = zoneFor(seed, floor), { hides } = createSight(zone), stone = [...ruinGeometries(planRuins(zone, seed), seed).near, ...wallGeometries(zone, terrainFor(zone, seed), seed)];
    let hidden = 0;
    for (const { attributes: { position: { array } } } of stone) for (let i = 0; i < array.length; i += 3) if (array[i + 1] > 1.6 && hides(array[i], array[i + 1] - 0.5, array[i + 2])) hidden++;
    // A chip on a broken top at the very edge may remain.
    assert.ok(hidden < 10, `floor ${floor}, ${seed}: ${hidden} corners of stone cover the arena`);
  }
});

test("scenery in the drop stays below the floor", () => {
  for (const floor of FLOORS) {
    const { stacks, towers } = planRuins(zoneFor("s1a", floor), "s1a");
    assert.ok(stacks.length > 40);
    // The scanned rock reaches one unit either way from its middle, before scaling.
    for (const { y, scale } of stacks) assert.ok(y + scale < -1);
    for (const { height } of towers) assert.ok(height < 0);
  }
});

test("the path runs from the entrance to the guardian over open ground", () => {
  const zone = zoneFor("s1a"), path = pathToArena(zone);
  assert.deepEqual(path.at(-1), zone.entrance);
  assert.deepEqual({ ...path[0] }, { ...zone.arena.center });
  for (const cell of path) assert.equal(blocked(zone, cell.x, cell.y), false);
});

test("the way to each guardian avoids every trap", () => {
  for (const floor of FLOORS) for (const seed of SEEDS) {
    const zone = zoneFor(seed, floor), path = pathToArena(zone);
    assert.ok(path.length > 0);
    for (const hazard of zone.hazards) {
      for (const cell of hazard.cells) assert.ok(!path.some((p) => p.x === cell.x && p.y === cell.y));
    }
  }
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

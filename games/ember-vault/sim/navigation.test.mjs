import test from "node:test";
import assert from "node:assert/strict";
import { worldAt } from "../zone.mjs";
import { revealMap } from "./navigation.mjs";

const at = (x, y) => worldAt({ x, y });

test("moving through known cells keeps the explored array and its saved order", () => {
  const size = 120, explored = Array.from({ length: size * size }, (_, i) => size * size - i - 1);
  const world = { floor: { width: size, height: size }, zone: { explored }, hero: at(15, 15), stats: { sight: 0 } };
  revealMap(world);
  world.hero = at(16, 15);
  revealMap(world);
  assert.equal(world.zone.explored, explored);
  assert.equal(JSON.stringify(world.zone), JSON.stringify({ explored }));
});

test("reveal preserves discovery order across sight changes, resets and legacy saves", () => {
  const world = { floor: { width: 10, height: 10 }, zone: { explored: [99, 99] }, hero: at(0, 0), stats: { sight: -3 } };
  revealMap(world);
  assert.deepEqual(world.zone.explored, [99, 0, 1, 10]);
  const before = world.zone.explored;
  world.stats.sight = -2;
  revealMap(world);
  assert.deepEqual(before, [99, 0, 1, 10]);
  assert.deepEqual(world.zone.explored, [99, 0, 1, 10, 2, 11, 20]);

  world.zone.explored = [98, 97, 96, 95, 94, 93, 92];
  revealMap(world);
  assert.deepEqual(world.zone.explored, [98, 97, 96, 95, 94, 93, 92, 0, 1, 2, 10, 11, 20]);

  delete world.zone.explored;
  revealMap(world);
  assert.deepEqual(world.zone.explored, [0, 1, 2, 10, 11, 20]);

  const retry = { ...world, zone: JSON.parse(JSON.stringify(world.zone)), hero: at(1, 0) };
  revealMap(retry);
  assert.deepEqual(retry.zone.explored, [0, 1, 2, 10, 11, 20, 3, 12, 21]);
  assert.deepEqual(world.zone.explored, [0, 1, 2, 10, 11, 20]);
});

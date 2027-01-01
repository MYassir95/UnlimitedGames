import test from "node:test";
import assert from "node:assert/strict";
import { TILE_IDS } from "../../template/src/procgen/index.js";
import { canStandInZone } from "./combat.mjs";
import { blocked, generateZone, worldAt } from "./zone.mjs";

const campaign = { seed: "campaign-v1:floor:1", floor: 1 };
const directions = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

test("Broken Gate expansion requires explicit layout 5 on floor one", () => {
  assert.deepEqual(generateZone(campaign), generateZone({ ...campaign, layoutVersion: 4 }));
  for (const floor of [2, 3]) {
    assert.throws(() => generateZone({ ...campaign, floor, layoutVersion: 5 }), RangeError);
  }
  const expanded = generateZone({ ...campaign, layoutVersion: 5 });
  assert.equal(expanded.layoutVersion, 5);
  assert.deepEqual(expanded, generateZone({ ...campaign, layoutVersion: 5 }));
  assert.deepEqual(expanded.events.map(({ id, kind }) => [id, kind]), [
    ["event-0", "shrine"], ["trial", "ring"], ["event-1", "ambush"],
  ]);
});

test("the outer route has a separate event, a guard with cover, and two walkable connections", () => {
  const cases = [campaign, ...Array.from({ length: 300 }, (_, i) => ({ seed: `outer-${i}:floor:1`, floor: 1 }))];
  for (const options of cases) {
    const { seed } = options;
    const original = generateZone(options), zone = generateZone({ ...options, layoutVersion: 5 });
    const { entrance, arena, encounters, events, hazards, width } = zone;
    const [main, loop] = zone.metadata.ways;
    const guard = encounters.at(-1), [front] = guard.cells, extra = events.at(-1);
    assert.equal(encounters.length, original.encounters.length + 1, seed);
    assert.equal(guard.role, "guard", seed);
    assert.equal(guard.elite, true, seed);
    assert.equal(events.length, original.events.length + 1, seed);
    assert.ok(!original.events.some(({ kind }) => kind === extra.kind), seed);
    assert.ok(distance(loop[0], loop.at(-1)) >= 15, seed);
    const floorArea = zone.layers[0].data.filter((tile) => tile === TILE_IDS.floor).length;
    const originalArea = original.layers[0].data.filter((tile) => tile === TILE_IDS.floor).length;
    assert.ok(floorArea > originalArea + 250, seed);

    const ground = (x, y) => !blocked(zone, x, y);
    const danger = new Set(hazards.flatMap(({ cells }) => cells.map(({ x, y }) => y * width + x)));
    const points = [entrance, arena.center, zone.shop, zone.treasure, ...events.map(({ cell }) => cell), ...encounters.flatMap(({ cells }) => cells)];
    assert.equal(new Set(points.map(({ x, y }) => y * width + x)).size, points.length, seed);
    assert.ok(points.every(({ x, y }) => ground(x, y) && !danger.has(y * width + x)), seed);
    for (const way of [main, loop]) {
      for (let i = 1; i < way.length; i++) {
        const a = way[i - 1], b = way[i], samples = Math.ceil(distance(a, b) * 4);
        for (let step = 0; step <= samples; step++) {
          const x = a.x + (b.x - a.x) * step / samples, y = a.y + (b.y - a.y) * step / samples;
          const point = worldAt({ x, y });
          assert.ok(canStandInZone(zone, point.x, point.z) && !danger.has(Math.round(y) * width + Math.round(x)), `${seed}: ${x},${y}`);
        }
      }
    }

    // All safe floor is connected, and the guardian is reachable even with the outside strip closed.
    for (const leaveLoop of [false, true]) {
      const start = entrance.y * width + entrance.x, queue = [start], visited = new Set(queue);
      for (const at of queue) {
        const x = at % width, y = Math.floor(at / width);
        for (const [dx, dy] of directions) {
          const nx = x + dx, ny = y + dy, next = ny * width + nx;
          if (!ground(nx, ny) || visited.has(next) || danger.has(next) || (leaveLoop && Math.abs(nx - (width - 1) / 2) > 22)) continue;
          visited.add(next);
          queue.push(next);
        }
      }
      assert.ok(visited.has(arena.center.y * width + arena.center.x), seed);
      if (!leaveLoop) assert.equal(visited.size + danger.size, floorArea, seed);
    }

    const around = [-1, 0, 1];
    let cover = false;
    for (let y = front.y - 4; y <= front.y + 4; y++) for (let x = front.x - 4; x <= front.x + 4; x++) {
      if (ground(x, y) || !guard.cells.some((point) => distance(point, { x, y }) < 2.7)) continue;
      cover ||= around.every((dx) => around.every((dy) => (!dx && !dy) || ground(x + dx, y + dy)));
    }
    assert.ok(cover, seed);
  }
});

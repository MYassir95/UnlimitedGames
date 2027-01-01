import test from "node:test";
import assert from "node:assert/strict";
import { TILE_IDS } from "../../template/src/procgen/index.js";
import { canStandInZone } from "./combat.mjs";
import { blocked, generateZone, worldAt } from "./zone.mjs";

const steps = [[1, 0], [0, 1], [-1, 0], [0, -1]];

for (const [floor, name] of [[2, "Court"], [3, "Vault"]]) {
  test(`${name} layout 5 adds a guarded optional reward without blocking the old routes`, () => {
    for (const run of ["campaign-v1", ...Array.from({ length: 150 }, (_, i) => `deeper-${i}`)]) {
      const options = { seed: `${run}:floor:${floor}`, floor };
      const old = generateZone(options);
      const zone = generateZone({ ...options, layoutVersion: 5 });
      assert.equal(old.layoutVersion, 4);
      assert.equal(zone.layoutVersion, 5);
      assert.deepEqual(zone, generateZone({ ...options, layoutVersion: 5 }));
      const { width, entrance, arena, events, encounters, hazards } = zone;
      const key = ({ x, y }) => y * width + x;
      const extra = events.at(-1), guard = encounters.at(-1);
      assert.equal(events.length, old.events.length + 1);
      assert.equal(encounters.length, old.encounters.length + 1);
      assert.equal(extra.id, "event-2");
      assert.ok(!old.events.some(({ kind }) => kind === extra.kind));
      assert.equal(guard.role, "guard");
      assert.equal(guard.elite, true);
      assert.equal(guard.cells.length, 2 + floor);

      const danger = new Set(hazards.flatMap(({ cells }) => cells.map(key)));
      const points = [entrance, arena.center, zone.treasure, zone.shop, ...events.map(({ cell }) => cell), ...encounters.flatMap(({ cells }) => cells)];
      assert.equal(new Set(points.map(key)).size, points.length, options.seed);
      assert.ok(points.every((p) => !blocked(zone, p.x, p.y) && !danger.has(key(p))), options.seed);
      for (const p of guard.cells) {
        const { x, z } = worldAt(p);
        assert.ok(canStandInZone(zone, x, z), options.seed);
      }

      const shift = (width - old.width) / 2;
      for (const optionalOpen of [false, true]) {
        const queue = [entrance], reached = new Set([key(entrance)]);
        for (const { x, y } of queue) for (const [dx, dy] of steps) {
          const next = { x: x + dx, y: y + dy }, index = key(next);
          if (blocked(zone, next.x, next.y) || danger.has(index) || reached.has(index)) continue;
          if (!optionalOpen && blocked(old, next.x - shift, next.y)) continue;
          reached.add(index);
          queue.push(next);
        }
        assert.ok(reached.has(key(arena.center)), options.seed);
        assert.equal(reached.has(key(extra.cell)), optionalOpen, options.seed);
        if (optionalOpen) {
          assert.equal(reached.size + danger.size, zone.layers[0].data.filter((id) => id === TILE_IDS.floor).length, options.seed);
        }
      }
    }
  });
}

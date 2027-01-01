import assert from "node:assert/strict";
import test from "node:test";
import { findPath } from "../../../template/src/ai/index.js";
import { canStandInZone } from "../combat.mjs";
import { blocked, cellAt, generateZone, insideArena, worldAt } from "../zone.mjs";
import { applyRecovery, captureRecovery } from "./recovery.mjs";

function checkpointWorld(floor = generateZone({ seed: "recovery", floor: 1 })) {
  return {
    floor,
    runtime: { progression: { level: 4, xp: 7 } },
    data: {
      player: { ...worldAt(floor.arena.center), hp: 3, level: 3, xp: 19, gold: 12, nodes: ["node"], items: ["item"] },
      zone: {
        boss: { id: "guardian", kind: "guardian", x: 2, z: 2, boss: true, hp: 6, maxHp: 120, damage: 8, speed: 2, xp: 9, phase: 2, timer: 9 },
        bossDefeated: false, arenaLocked: true, blowsAtSeal: 4,
        enemies: [{ id: "pack-0", hp: 0 }, { id: "return", returned: true }, { id: "summon", summoned: true },
          { id: "wave", event: "ring" }, { id: "champion", event: "champion", champion: true }],
        offers: [{ id: "shop", choices: [{ taken: true }] }],
      },
      fight: { time: 23, projectiles: [{}] },
    },
  };
}

test("floor recovery captures entry and restores checkpoint progress with independent copies", () => {
  const { floor, data, runtime } = checkpointWorld();
  data.zone.arenaLocked = false;
  data.recovery = captureRecovery({ floor, data, runtime }, false);
  assert.equal(data.recovery.guardian, false);
  assert.deepEqual(cellAt(data.recovery.player.x, data.recovery.player.z), floor.entrance);
  assert.deepEqual([data.recovery.player.level, data.recovery.player.xp], [4, 7]);
  assert.deepEqual(JSON.parse(JSON.stringify(data.recovery)), data.recovery);
  assert.equal("fight" in data.recovery, false);

  data.player.nodes.push("later");
  data.zone.offers[0].choices[0].taken = false;
  applyRecovery(data, 85);
  assert.deepEqual(data.player, { ...data.recovery.player, hp: 85 });
  assert.equal(data.zone.offers[0].choices[0].taken, true);
  assert.equal("fight" in data, false);
  data.player.items.push("later");
  data.zone.offers[0].choices[0].taken = false;
  applyRecovery(data, 85);
  assert.deepEqual(data.player.items, ["item"]);
  assert.equal(data.zone.offers[0].choices[0].taken, true);
});

test("guardian recovery resets the arena and places the hero on an accessible approach across layouts", () => {
  for (const layoutVersion of [1, 2, 3, 4]) for (const number of [1, 2, 3]) {
    const floor = generateZone({ seed: "recovery", floor: number, layoutVersion });
    const world = checkpointWorld(floor);
    const recovery = captureRecovery(world, true);
    const { player, zone } = recovery;
    assert.equal(recovery.guardian, true);
    assert.deepEqual(zone.boss, { id: "guardian", kind: "guardian", ...worldAt(floor.arena.center), boss: true,
      hp: 120, maxHp: 120, damage: 8, speed: 2, xp: 9, phase: 1, timer: 1 });
    assert.equal(zone.arenaLocked, false);
    assert.equal("blowsAtSeal" in zone, false);
    assert.deepEqual(zone.enemies.map(({ id }) => id), ["pack-0", "champion"]);
    assert.equal(world.data.zone.boss.hp, 6);
    assert.equal(world.data.zone.enemies.length, 5);
    assert.equal(insideArena(floor, player), false);
    assert.equal(canStandInZone(floor, player.x, player.z), true);
    const cell = cellAt(player.x, player.z);
    const open = (x, y) => {
      const point = worldAt({ x, y });
      return !blocked(floor, x, y) && canStandInZone(floor, point.x, point.z);
    };
    assert.ok(findPath(floor, floor.entrance, cell, { isBlocked: (x, y) =>
      !open(x, y) || insideArena(floor, worldAt({ x, y })) }));
    const path = findPath(floor, cell, floor.arena.center, { isBlocked: (x, y) => !open(x, y), smooth: false });
    assert.ok(path.slice(1, 4).some((step) => insideArena(floor, worldAt(step))));
    assert.ok((floor.hazards ?? []).every(({ cells }) => cells.every(({ x, y }) => x !== cell.x || y !== cell.y)));
  }
});

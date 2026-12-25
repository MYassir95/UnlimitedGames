import test from "node:test";
import assert from "node:assert/strict";
import { BOSSES, CLASSES, ITEMS, META_TREE, RELICS, RUN_TREE, UNLOCK_RULES } from "./data.mjs";
import { applyEffects, canBuyNode, generateFloor, unlocksFor } from "./rules.mjs";

test("content identifiers, prerequisites and unlock targets are valid", () => {
  for (const list of [BOSSES, CLASSES, ITEMS, META_TREE, RELICS, RUN_TREE]) {
    assert.equal(new Set(list.map((entry) => entry.id)).size, list.length);
    for (const entry of list) assert.ok(entry.id && entry.name);
  }
  for (const tree of [RUN_TREE, META_TREE]) {
    for (const node of tree) {
      for (const id of node.requires) assert.ok(tree.some((entry) => entry.id === id));
      assert.ok(Object.values(node.effects).every(Number.isFinite));
    }
  }
  for (const rule of UNLOCK_RULES) {
    if (rule.boss) assert.ok(BOSSES.some((boss) => boss.id === rule.boss));
    if (rule.chance !== undefined) assert.ok(rule.chance >= 0 && rule.chance <= 1);
  }
  assert.ok(ITEMS.filter((item) => item.unlock).every((item) => UNLOCK_RULES.some((rule) => rule.unlock === item.unlock)));
});

test("seeded floors are deterministic, connected and have each special room", () => {
  const first = generateFloor({ seed: "vault:floor:1", floor: 1 });
  assert.deepEqual(first, generateFloor({ seed: "vault:floor:1", floor: 1 }));
  assert.notDeepEqual(first, generateFloor({ seed: "different", floor: 1 }));
  for (let n = 0; n < 100; n += 1) {
    const floor = generateFloor({ seed: String(n), floor: 1 });
    const visited = new Set(["0,0"]);
    for (const id of visited) {
      const room = floor.rooms.find((entry) => entry.id === id);
      for (const neighbor of room.neighbors) {
        assert.ok(floor.rooms.find((entry) => entry.id === neighbor).neighbors.includes(id));
        visited.add(neighbor);
      }
    }
    assert.equal(visited.size, 7);
    for (const type of ["start", "treasure", "shop", "boss"]) {
      assert.equal(floor.rooms.filter((room) => room.type === type).length, 1);
    }
  }
});

test("tree purchases require prerequisites and effects stack without changing the base", () => {
  assert.equal(canBuyNode(RUN_TREE, [], "vigor"), false);
  assert.equal(canBuyNode(RUN_TREE, [], "force"), true);
  assert.equal(canBuyNode(RUN_TREE, ["force"], "vigor"), true);
  assert.equal(canBuyNode(RUN_TREE, ["force"], "force"), false);
  const base = { damage: 10, health: 50, enemyMultiplier: 1, rewardMultiplier: 1 };
  const result = applyEffects(base, [RUN_TREE[0], RUN_TREE[1], META_TREE[2]]);
  assert.deepEqual(result, { damage: 15, health: 75, enemyMultiplier: 1.35, rewardMultiplier: 1.5 });
  assert.equal(base.damage, 10);
});

test("milestones, class-specific subclass and probabilistic victory rewards", () => {
  assert.deepEqual(unlocksFor("boss", { boss: "gatekeeper" }), ["item:fang"]);
  assert.deepEqual(unlocksFor("boss", { boss: "hollow-king" }), []);
  assert.deepEqual(unlocksFor("floor", { floor: 1, classId: "ranger" }), ["subclass:ranger"]);
  assert.deepEqual(unlocksFor("floor", { floor: 2, classId: "ranger" }), []);
  assert.deepEqual(unlocksFor("victory", {}, () => 0.49), ["relic:ember", "floor:3"]);
  assert.deepEqual(unlocksFor("victory", {}, () => 0.5), ["floor:3"]);
});

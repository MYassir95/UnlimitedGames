import test from "node:test";
import assert from "node:assert/strict";
import { BOSSES, CLASSES, ITEMS, META_TREE, RELICS, RUN_TREE, UNLOCK_RULES } from "./data.mjs";
import { applyEffects, canBuyNode, generateFloor, itemEffects, pickItem, runTreeFor, unlocksFor } from "./rules.mjs";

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
  assert.deepEqual(unlocksFor("boss", { boss: "hollow-king" }), ["item:ward"]);
  assert.deepEqual(unlocksFor("floor", { floor: 1, classId: "ranger" }), ["subclass:ranger"]);
  assert.deepEqual(unlocksFor("floor", { floor: 2, classId: "ranger" }), []);
  assert.deepEqual(unlocksFor("completion", {}, () => 0.49), ["relic:ember"]);
  assert.deepEqual(unlocksFor("completion", {}, () => 0.5), []);
  assert.deepEqual(unlocksFor("victory", {}), ["floor:3"]);
});

test("class and meta trees are reachable, bounded and have no orphan prerequisites", () => {
  for (const tree of [META_TREE, ...CLASSES.flatMap((hero) => [runTreeFor(hero.id, false), runTreeFor(hero.id, true)])]) {
    const ids = new Set(tree.map((node) => node.id));
    assert.equal(ids.size, tree.length);
    const reached = new Set();
    let changed = true;
    while (changed) {
      changed = false;
      for (const node of tree) {
        assert.ok((node.cost ?? 1) >= 1 && (node.cost ?? 1) <= 10);
        assert.ok(node.requires.every((id) => ids.has(id)));
        assert.ok(node.requires.every((id) => (tree.find((entry) => entry.id === id).cost ?? 1) <= (node.cost ?? 1)));
        if (!reached.has(node.id) && node.requires.every((id) => reached.has(id))) {
          reached.add(node.id);
          changed = true;
        }
      }
    }
    assert.equal(reached.size, tree.length, "cycles and disconnected prerequisites are invalid");
    assert.equal(tree.filter((node) => node.requires.length === 0).length, 1);
  }
  for (const hero of CLASSES) {
    const normal = runTreeFor(hero.id, false);
    const subclass = runTreeFor(hero.id, true);
    assert.ok(normal.length >= 15);
    assert.ok(subclass.some((node) => node.classId === hero.id && node.subclass));
    assert.ok(!normal.some((node) => node.subclass));
    assert.ok(subclass.every((node) => !node.classId || node.classId === hero.id));
  }
});

test("item rarity weighting and pair synergies are deterministic", () => {
  const common = ITEMS.find((item) => item.id === "heart");
  const charm = ITEMS.find((item) => item.id === "coal");
  assert.deepEqual(applyEffects({ damage: 0 }, itemEffects([charm])), { damage: 3 });
  assert.deepEqual(applyEffects({ damage: 0 }, itemEffects([charm, common])), { damage: 8, health: 30 });
  const choices = [{ id: "common", rarity: "common" }, { id: "rare", rarity: "rare" }];
  assert.equal(pickItem(choices, { next: () => 0.8 }).id, "common");
  assert.equal(pickItem(choices, { next: () => 0.9 }).id, "rare");
  assert.equal(pickItem([], { next: () => 0 }), undefined);
});

import test from "node:test";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { BOSSES, CLASSES, ITEMS, LEGACY_META_TREE, META_TREE, RELICS, RUN_TREE, UNLOCK_RULES } from "./data.mjs";
import { applyEffects, canBuyNode, dropWeight, generateFloor, itemEffects, pickItem, runTreeFor, unlocksFor } from "./rules.mjs";
import { findPath } from "../../template/src/ai/index.js";
import { blocked, canUsePortal, cellAt, floorField, generateClassicZone, insideArena, migrateLegacyZone, worldAt } from "./zone.mjs";
import { generateLegacyFloor } from "./rules.mjs";
import { ARPG_INPUT_BINDINGS, createArpgCamera, createPointerRay, getPlayerMovement, pickGround } from "../../template/src/genres/arpg/index.js";
import { aimDirection, selectAimedTarget } from "./aim.mjs";
import { getMinimapTransform, outlineOf } from "./minimap.mjs";

test("minimap follows all four screen-relative movement directions at rotated yaws", () => {
  const floor = { width: 43, height: 35 };
  const directions = [["moveUp", 0, -1], ["moveDown", 0, 1], ["moveLeft", -1, 0], ["moveRight", 1, 0]];
  for (const yaw of [0, Math.PI / 4, Math.PI / 2, Math.PI, -Math.PI / 3, Math.PI * 2]) {
    const [a, b, c, d] = getMinimapTransform(floor, yaw, 172, 140);
    for (const [action, x, y] of directions) {
      const input = { getBindings: () => ARPG_INPUT_BINDINGS, isActionDown: (key) => key === action };
      const movement = getPlayerMovement(input, yaw);
      const dx = a * movement.x + c * movement.z;
      const dy = b * movement.x + d * movement.z;
      const length = Math.hypot(dx, dy);
      assert.ok(Math.abs(dx / length - x) < 1e-10, `${action} horizontal at yaw ${yaw}`);
      assert.ok(Math.abs(dy / length - y) < 1e-10, `${action} vertical at yaw ${yaw}`);
    }
  }
});

test("rotated minimap fits floor corners and markers at desktop and small-screen sizes", () => {
  const floor = { width: 43, height: 35 };
  for (const [width, height] of [[172, 140], [129, 105]]) {
    for (let yaw = 0; yaw < Math.PI * 2; yaw += Math.PI / 32) {
      const [a, b, c, d, e, f] = getMinimapTransform(floor, yaw, width, height);
      for (const x of [-1.5, floor.width + 0.5]) for (const y of [-1.5, floor.height + 0.5]) {
        const px = a * x + c * y + e, py = b * x + d * y + f;
        assert.ok(px >= 0 && px <= width && py >= 0 && py <= height, `corner clipped at yaw ${yaw}`);
      }
    }
  }
});

test("the entrance is centred and legible before the rest of the map is discovered", () => {
  for (const floor of [1, 2, 3]) {
    const zone = generateFloor({ seed: "entrance", floor }), { x, y } = zone.entrance;
    for (const yaw of [0, Math.PI / 4, -Math.PI / 2]) {
      const bounds = { width: 17, height: 17, cx: x, cy: y };
      const [a, b, c, d, e, f] = getMinimapTransform(zone, yaw, 172, 140, bounds);
      assert.ok(Math.abs(a * x + c * y + e - 86) < 1e-8);
      assert.ok(Math.abs(b * x + d * y + f - 70) < 1e-8);
      assert.ok(Math.hypot(a, b) * 3 > 14); // a bridge stays wider than the player arrow
    }
  }
});

test("content identifiers, prerequisites and unlock targets are valid", () => {
  for (const list of [BOSSES, CLASSES, ITEMS, META_TREE, RELICS, RUN_TREE]) {
    assert.equal(new Set(list.map((entry) => entry.id)).size, list.length);
    for (const entry of list) assert.ok(entry.id && entry.name);
  }
  for (const node of RUN_TREE) for (const id of node.requires) assert.ok(RUN_TREE.some((entry) => entry.id === id));
  for (const { id, effects = {} } of [...RUN_TREE, ...META_TREE]) assert.ok(Object.values(effects).every((value) => value === true || Number.isFinite(value)), id);
  for (const rule of UNLOCK_RULES) {
    if (rule.boss) assert.ok(BOSSES.some((boss) => boss.id === rule.boss));
    if (rule.chance !== undefined) assert.ok(rule.chance >= 0 && rule.chance <= 1);
  }
  const earned = (id) => UNLOCK_RULES.some((rule) => rule.unlock === id) || META_TREE.some((node) => `meta:${node.id}` === id);
  assert.ok(ITEMS.filter((item) => item.unlock).every((item) => earned(item.unlock)));
  assert.ok(RELICS.every((relic) => earned(relic.id)));
});

test("saved layouts reproduce every tile, room, objective and pack in the original order", () => {
  // SHA-256 of the entire JSON from generateClassicZone and generateZone before layout 3.
  const expected = [
    ["98cd8011a8e6c6e5de235135f8dd0831943849c138541115f8a488c23a654e22", "6d9fd30abd24853a5fabcb48876ebf6851bd2f95dff0bc3bae8a9f06a6c124f5"],
    ["9c36c75507691f0dc62a87d7381b548084051a42605f0e40025d10b6c90cf647", "62efc8e9e24ef554c64097e78ed736e699fc55086d174c8396ebd95c10254854"],
    ["fabd4d62d1c046431513bd29a06e958d7d08a9eec22868eca00abcfd05db5b81", "48592eaf0952c98d58465242c0718d414c80f5cb51b5013132d3dce604a39b5e"],
  ];
  for (const floor of [1, 2, 3]) for (const layoutVersion of [1, 2]) {
    const zone = generateFloor({ seed: `old-zone:floor:${floor}`, floor, layoutVersion });
    assert.equal(createHash("sha256").update(JSON.stringify(zone)).digest("hex"), expected[floor - 1][layoutVersion - 1]);
  }
});

test("saved caves are deterministic and all objectives and spawns are reachable", () => {
  const cave = (seed) => generateFloor({ seed, floor: 1, layoutVersion: 2 });
  const first = cave("vault:floor:1");
  assert.deepEqual(first, cave("vault:floor:1"));
  assert.notDeepEqual(first, cave("different"));
  for (let n = 0; n < 100; n += 1) {
    const floor = cave(String(n));
    assert.equal(floor.layoutVersion, 2);
    assert.ok(floor.arena.radius * 2 + 1 > Math.max(...floor.metadata.rooms.map((room) => Math.max(room.width, room.height))));
    for (const pack of floor.encounters) for (const spawn of pack.cells) assert.equal(insideArena(floor, worldAt(spawn)), false);
    const destinations = [floor.arena.center, floor.treasure, floor.shop, ...floor.encounters.flatMap((pack) => pack.cells)];
    for (const point of destinations) {
      assert.equal(blocked(floor, point.x, point.y), false);
      const path = findPath(floor, floor.entrance, point, { isBlocked: (x, y) => blocked(floor, x, y), smooth: false });
      assert.ok(path);
      for (let i = 1; i < path.length; i++) {
        const x = path[i].x + path[i - 1].x, z = path[i].y + path[i - 1].y;
        for (const [dx, dz] of [[-.3, -.3], [.3, -.3], [-.3, .3], [.3, .3]]) assert.ok(floorField(floor, x + dx, z + dz) >= 0.5);
      }
      assert.deepEqual(cellAt(...Object.values(worldAt(point))), point);
    }
  }
});

test("cursor-directed attacks follow picking after rotation and do not hit through walls", () => {
  const floor = { width: 9, height: 9, layers: [{ data: Array(81).fill(1) }] };
  const player = { x: 8, z: 8 };
  for (const yaw of [0, Math.PI / 3, Math.PI, -Math.PI / 2]) {
    const camera = createArpgCamera({ yaw });
    camera.followImmediately({ x: player.x, y: 0, z: player.z });
    const target = pickGround(createPointerRay({ x: 500, y: 300, width: 800, height: 600, camera }));
    const aim = aimDirection(player, target);
    const front = { x: player.x + aim.x * 2, z: player.z + aim.z * 2, hp: 1 };
    const behind = { x: player.x - aim.x, z: player.z - aim.z, hp: 1 };
    assert.equal(selectAimedTarget(floor, player, aim, [behind, front], 4, true), front);
    const beside = { x: player.x + aim.x + aim.z * 0.8, z: player.z + aim.z - aim.x * 0.8, hp: 1 };
    assert.equal(selectAimedTarget(floor, player, aim, [beside, front], 4, true), front, "the one pointed at, not the nearer one");
  }
  floor.layers[0].data[4 * 9 + 5] = 2;
  assert.equal(selectAimedTarget(floor, player, { x: 1, z: 0 }, [{ x: 12, z: 8, hp: 1 }], 5, true), undefined);
});

test("old zone generation remains deterministic for saved runs", () => {
  const old = generateClassicZone({ seed: "old-zone", floor: 1 });
  assert.equal(old.layoutVersion, 1);
  assert.deepEqual(old, generateClassicZone({ seed: "old-zone", floor: 1 }));
  assert.notDeepEqual(old.layers, generateFloor({ seed: "old-zone", floor: 1, layoutVersion: 2 }).layers);
});

test("portal requires a defeated boss and proximity", () => {
  const floor = generateFloor({ seed: "portal", floor: 1 });
  const player = worldAt(floor.arena.center);
  assert.equal(canUsePortal({ bossDefeated: false }, player, floor), false);
  assert.equal(canUsePortal({ bossDefeated: true }, { x: player.x + 4, z: player.z }, floor), false);
  assert.equal(canUsePortal({ bossDefeated: true }, player, floor), true);
});

test("rotated camera movement agrees with ground picking", () => {
  const camera = createArpgCamera({ yaw: 0 });
  camera.followImmediately({ x: 20, y: 0, z: 30 });
  camera.orbit(1.2, 0.1);
  const input = { getBindings: () => ARPG_INPUT_BINDINGS, isActionDown: (action) => action === "moveUp" };
  const direction = getPlayerMovement(input, camera.yaw);
  const pick = (x, y) => pickGround(createPointerRay({ x, y, width: 800, height: 600, camera }));
  const center = pick(400, 300), up = pick(400, 200);
  const x = up.x - center.x, z = up.z - center.z;
  assert.ok((x * direction.x + z * direction.z) / Math.hypot(x, z) > 0.999);
});

test("legacy run migration preserves inventory, claimed rewards and guardian progress", () => {
  const seed = "old:floor:1";
  const legacy = generateLegacyFloor({ seed, floor: 1 });
  const treasure = legacy.rooms.find((room) => room.type === "treasure");
  const boss = legacy.rooms.find((room) => room.type === "boss");
  const data = { player: { x: 2, z: 3, items: ["heart"], gold: 9 }, rooms: {
    [treasure.id]: { item: "heart", claimed: true, enemies: [] },
    [boss.id]: { enemies: [{ id: "gatekeeper", hp: 0 }] },
  } };
  const zone = generateFloor({ seed, floor: 1 });
  const state = { boss: { id: "gatekeeper", hp: 100, maxHp: 100 }, bossDefeated: false, treasure: {}, shop: {} };
  migrateLegacyZone(data, state, zone, legacy);
  assert.equal(state.bossDefeated, true);
  assert.equal(state.treasure.claimed, true);
  assert.deepEqual(data.player.items, ["heart"]);
  assert.equal(data.player.gold, 9);
  assert.deepEqual(cellAt(data.player.x, data.player.z), zone.entrance);
  data.rooms[boss.id].enemies[0].hp = 37;
  const alive = { boss: { id: "gatekeeper", hp: 100, maxHp: 100 }, bossDefeated: false, treasure: {}, shop: {} };
  migrateLegacyZone(data, alive, zone, legacy);
  assert.equal(alive.boss.hp, 37);
  assert.equal(alive.bossDefeated, false);
  data.rooms[boss.id].enemies[0].maxHp = 74;
  const tougher = { boss: { id: "gatekeeper", hp: 850, maxHp: 850 }, bossDefeated: false, treasure: {}, shop: {} };
  migrateLegacyZone(data, tougher, zone, legacy);
  assert.equal(tougher.boss.hp, 425);
});

test("tree purchases require prerequisites and effects stack without changing the base", () => {
  assert.equal(canBuyNode(RUN_TREE, [], "vigor"), false);
  assert.equal(canBuyNode(RUN_TREE, [], "force"), true);
  assert.equal(canBuyNode(RUN_TREE, ["force"], "vigor"), true);
  assert.equal(canBuyNode(RUN_TREE, ["force"], "force"), false);
  const base = { range: 2, speed: 4, enemyMultiplier: 1, rewardMultiplier: 1 };
  const node = (tree, id) => tree.find((entry) => entry.id === id);
  const result = applyEffects(base, [node(RUN_TREE, "reach"), node(LEGACY_META_TREE, "wayfarer"), node(LEGACY_META_TREE, "ordeal")]);
  assert.deepEqual(result, { range: 2.5, speed: 4.35, enemyMultiplier: 1.35, rewardMultiplier: 1.5 });
  assert.equal(base.speed, 4);
});

test("only one node of an exclusive group can be owned, and giving it up frees the choice", () => {
  assert.equal(canBuyNode(RUN_TREE, ["force", "fury"], "kindling"), true);
  assert.equal(canBuyNode(RUN_TREE, ["force", "fury", "splinters"], "kindling"), false);
  assert.equal(canBuyNode(RUN_TREE, ["force", "fury", "splinters"], "onslaught"), true);
  for (const classId of CLASSES.map(({ id }) => id)) {
    const tree = runTreeFor(classId, true), names = new Set(tree.flatMap(({ exclusive }) => exclusive ?? []));
    const groups = [...names].map((name) => [name, tree.filter(({ exclusive }) => exclusive === name)]);
    assert.ok(groups.length >= 2);
    // Nothing may lie behind two nodes that exclude each other.
    const above = (id) => { const { requires } = tree.find((node) => node.id === id); return [id, ...requires.flatMap(above)]; };
    for (const node of tree) for (const [group, members] of groups) {
      assert.ok(members.filter(({ id }) => above(node.id).includes(id)).length <= 1, `${node.id} needs two of ${group}`);
    }
  }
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

test("class trees are reachable, bounded and have no orphan prerequisites", () => {
  for (const tree of CLASSES.flatMap((hero) => [runTreeFor(hero.id, false), runTreeFor(hero.id, true)])) {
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
  const heart = ITEMS.find((item) => item.id === "heart");
  const charm = ITEMS.find((item) => item.id === "coal");
  assert.deepEqual(itemEffects([charm]), [charm]);
  assert.deepEqual(itemEffects([charm, heart]), [charm, heart, charm.synergies.find((synergy) => synergy.with === "heart")]);
  const choices = [{ id: "common", rarity: "common" }, { id: "rare", rarity: "rare" }];
  assert.equal(pickItem(choices, { next: () => 0.8 }).id, "common");
  assert.equal(pickItem(choices, { next: () => 0.9 }).id, "rare");
  assert.equal(pickItem([], { next: () => 0 }), undefined);
  assert.equal(pickItem(choices, { next: () => 0.8 }, { floor: 3 }).id, "rare", "rarer items come up more often further down");
  assert.ok(dropWeight(heart, { families: ["blood"] }) > dropWeight(heart, { families: ["fire"] }));
});

test("the map draws walls only where the found ground ends, and keeps shapes apart", () => {
  const rows = ["......", ".####.", ".####.", "....#.", "......"];
  const floor = { width: 6, height: 5, layers: [{ data: [...rows.join("")].map((tile) => tile === "#" ? 1 : 0) }] };
  const all = new Set(floor.layers[0].data.flatMap((tile, index) => tile ? [index] : []));
  const whole = outlineOf(floor, all);
  assert.equal(whole.length, 1);
  assert.ok(whole[0].walls.every(Boolean));
  // Half of the room is still dark, so its far side has no wall yet.
  const [half, ...rest] = outlineOf(floor, new Set([7, 8, 13, 14]));
  assert.equal(rest.length, 0);
  assert.ok(half.walls.includes(true) && half.walls.includes(false));
  half.points.forEach(([x], i) => { if (!half.walls[i]) assert.ok(x > 2); });
  assert.equal(outlineOf(floor, new Set([8, 13])).length, 2);
});

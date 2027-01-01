import test from "node:test";
import assert from "node:assert/strict";
import { createSaveStore } from "../../template/src/core/save-store.js";
import { createSession } from "./session.mjs";
import { worldAt } from "./zone.mjs";
import { secondPhase } from "./attacks.mjs";
import { STEP } from "./sim/world.mjs";

function win(session) {
  for (let floor = 1; floor <= 3; floor++) {
    const { world } = session;
    Object.assign(world.hero, worldAt(world.floor.arena.center));
    session.update(STEP);
    world.hit({ attackerId: "hero", targetId: world.zone.boss.id, amount: 1e6 });
    session.nextFloor();
  }
  assert.equal(session.state.status, "victory");
}

test("campaign victory opens only the first depth and each expedition pays and advances once", () => {
  const store = createSaveStore({ storage: null });
  const session = createSession({ store });
  assert.equal(session.maxDepth, 0);
  assert.equal(session.selectDepth(1), false);
  session.start();
  win(session);
  assert.equal(session.maxDepth, 1);
  assert.ok(session.selectMode("expedition"));
  const clears = [];
  session.bus.on("rpg:meta:unlocked", ({ id }) => { if (id.startsWith("depth-cleared:")) clears.push(id); });
  for (const [index, depth] of [1, 2, 3, 4, 5, 2].entries()) {
    const before = session.meta.getCurrency("embers");
    assert.ok(session.selectDepth(depth));
    session.start({ seed: "level-" + before });
    assert.equal(session.selectDepth(1), false);
    assert.equal(session.state.data.depth, depth);
    assert.equal(session.world.stats.elites, [0, 1, 1, 2, 2][depth - 1]);
    if (depth === 5) {
      assert.equal(session.world.zone.boss.maxHp, 1180 * 1.25);
      assert.equal(session.world.zone.boss.damage, 14);
    }
    win(session);
    assert.equal(session.meta.getCurrency("embers") - before, 18 + (depth - 1) * 3);
    assert.equal(clears.length, Math.min(5, index + 1));
    assert.equal(session.maxDepth, Math.min(5, index + 2));
  }
  session.dispose();
  const again = createSession({ store });
  again.restore();
  assert.equal(again.depth, 2);
  assert.equal(again.maxDepth, 5);
  assert.equal(again.meta.getCurrency("embers"), 159);
  again.dispose();
});

test("depth is pinned on reload, never leaks into campaign, and losses cannot unlock tiers", () => {
  const store = createSaveStore({ storage: null });
  const session = createSession({ store });
  session.meta.unlock("floor:3");
  session.selectMode("expedition");
  for (const bad of [0, 2, 1.5, "1", 6]) assert.equal(session.selectDepth(bad), false);
  session.preferences.depth = 5;
  session.start();
  assert.equal(session.world.data.depth, 1);
  session.abandon();
  assert.equal(session.maxDepth, 1);
  for (let i = 1; i < 4; i++) session.meta.unlock(`depth-cleared:${i}`);
  session.selectDepth(4);
  session.start({ floor: 2 });
  session.preferences.depth = 1;
  session.saveMeta();
  session.restore();
  const { world } = session;
  assert.equal(world.data.depth, 4);
  assert.equal(world.stats.enemySpeed, 0.12);
  assert.equal(secondPhase(world, { ...world.zone.boss, phase: 2 }).attacks[0].id, "flanking-cuts");
  world.hit({ attackerId: world.zone.boss.id, targetId: "hero", amount: 9999 });
  for (let i = 0; i < 120 && session.active; i++) session.update(STEP, {});
  assert.equal(session.active, false);
  assert.equal(session.maxDepth, 4);
  session.selectDepth(4);
  session.selectMode("campaign");
  session.start();
  assert.equal(session.world.stats.rewardMultiplier, 1);
  assert.equal(session.world.stats.elites, 0);
  session.dispose();
});

test("an older expedition without a depth resumes at the original difficulty", () => {
  const store = createSaveStore({ storage: null });
  const session = createSession({ store });
  session.meta.unlock("floor:3");
  session.selectMode("expedition");
  session.start();
  const saved = store.load("roguelike:run");
  delete saved.data.depth;
  store.save("roguelike:run", saved);
  session.restore();
  assert.equal(session.world.stats.elites, 0);
  assert.equal(session.world.stats.rewardMultiplier, 1);
  win(session);
  assert.equal(session.maxDepth, 2);
  session.dispose();
});

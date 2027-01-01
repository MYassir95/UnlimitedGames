import test from "node:test";
import assert from "node:assert/strict";
import { createSaveStore } from "../../template/src/core/save-store.js";
import { createSession } from "./session.mjs";
import { STEP } from "./sim/world.mjs";
import { worldAt } from "./zone.mjs";

function setup(seed = "campaign-retry") {
  const store = createSaveStore({ storage: null });
  const session = createSession({ store });
  session.start({ seed, classId: "warden" });
  return { session, store };
}

function defeat(session) {
  session.world.hit({ targetId: "hero", attackerId: session.world.enemies[0].id, amount: 9999 });
  for (let i = 0; i < 60 && !session.awaitingRetry; i++) session.update(STEP, {});
}

test("campaign defeat waits for retry, preserves the run, and retry is idempotent", () => {
  const { session, store } = setup();
  const { world } = session;
  world.hero.gold = 23;
  world.hero.xp = 10;
  session.checkpoint();
  const embers = session.meta.getCurrency("embers");

  defeat(session);

  assert.equal(session.active, true);
  assert.equal(session.awaitingRetry, true);
  assert.equal(session.state.status, "active");
  assert.equal(session.meta.getCurrency("embers"), embers, "a fall pays no embers");
  assert.equal(session.abandon(), true, "the player can still abandon the run");
  assert.equal(session.active, false);
  session.dispose();

  const retryRun = setup("campaign-retry-once");
  retryRun.session.world.hero.gold = 23;
  retryRun.session.world.runtime.progression.gain(10, "test");
  retryRun.session.checkpoint();
  defeat(retryRun.session);
  const oldWorld = retryRun.session.world;
  assert.equal(retryRun.session.retry(), true);
  assert.notEqual(retryRun.session.world, oldWorld);
  assert.equal(retryRun.session.awaitingRetry, false);
  assert.equal(retryRun.session.world.hero.hp, retryRun.session.world.stats.health);
  assert.equal(retryRun.session.world.hero.gold, 0, "autosaves do not move the recovery point");
  assert.equal(retryRun.session.world.hero.xp, 0);
  assert.equal(retryRun.session.retry(), false, "retrying twice does not apply the checkpoint twice");
  retryRun.session.dispose();
});

test("reload while awaiting retry keeps the campaign active and restores the floor checkpoint", () => {
  const { session, store } = setup("campaign-reload-retry");
  const { floor, hero } = session.world;
  const entrance = worldAt(floor.entrance);
  hero.gold = 17;
  session.world.runtime.progression.gain(28, "test");
  session.checkpoint();
  defeat(session);
  assert.equal(session.awaitingRetry, true);
  session.dispose();

  const restored = createSession({ store });
  restored.restore();
  assert.equal(restored.active, true);
  assert.equal(restored.awaitingRetry, true);
  assert.equal(restored.retry(), true);
  assert.equal(restored.world.hero.hp, restored.world.stats.health);
  assert.equal(restored.world.hero.gold, 0);
  assert.equal(restored.world.hero.level, 1);
  assert.equal(restored.world.hero.x, entrance.x);
  restored.dispose();
});

test("guardian seal retry restores seal progress and a fresh guardian; legacy runs remain permadeath", () => {
  const { session, store } = setup("campaign-guardian-retry");
  const { world } = session;
  world.hero.gold = 31;
  world.runtime.progression.gain(8, "test");
  world.hero.items.push("heart");
  Object.assign(world.hero, worldAt(world.floor.arena.center));
  session.update(STEP);
  assert.ok(world.zone.arenaLocked);
  session.checkpoint();
  world.zone.boss.hp = Math.max(1, world.zone.boss.maxHp * 0.2);
  defeat(session);
  assert.equal(session.awaitingRetry, true);
  assert.equal(session.retry(), true);
  assert.deepEqual([session.world.hero.gold, session.world.hero.xp, session.world.hero.items], [31, 8, ["heart"]]);
  assert.equal(session.world.zone.boss.hp, session.world.zone.boss.maxHp);
  session.dispose();

  const legacy = createSession({ store: createSaveStore({ storage: null }) });
  legacy.start({ seed: "legacy-death", classId: "warden" });
  legacy.world.data.mode = "legacy";
  legacy.checkpoint();
  defeat(legacy);
  assert.equal(legacy.active, false);
  assert.equal(legacy.awaitingRetry, false);
  legacy.dispose();
});

for (const floor of [2, 3]) for (const layoutVersion of [4, 5]) {
  test(`campaign floor ${floor} keeps layout ${layoutVersion} through guardian defeat, reload and retry`, () => {
    const store = createSaveStore({ storage: null });
    const session = createSession({ store });
    session.start({ seed: "campaign-v1", fixedRoute: layoutVersion === 5, floor });
    const original = session.world.floor;
    assert.equal(original.layoutVersion, layoutVersion);
    // Seeded layout 4 reproduces a campaign checkpoint from before the expansion.
    session.state.data.route = "campaign-v1";
    Object.assign(session.world.hero, worldAt(original.arena.center));
    session.update(STEP, {});
    assert.ok(session.world.zone.arenaLocked);
    defeat(session);
    session.dispose();
    const restored = createSession({ store });
    restored.restore();
    assert.ok(restored.retry());
    assert.equal(restored.world.floor.layoutVersion, layoutVersion);
    assert.deepEqual(restored.world.floor.layers, original.layers);
    assert.deepEqual(restored.world.floor.events, original.events);
    assert.equal(restored.world.zone.boss.hp, restored.world.zone.boss.maxHp);
    restored.dispose();
  });
}

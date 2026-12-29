import test from "node:test";
import assert from "node:assert/strict";
import { createSession } from "../session.mjs";
import { installTestHook } from "./test-hook.mjs";

test("a cold floor start through the browser hook waits for its figures before replacing the run", async () => {
  const session = createSession(), target = { location: { search: "?test" } };
  const requested = [];
  let release;
  const loading = new Promise((resolve) => { release = resolve; });
  installTestHook(target, { session, prepareFloor(floor) { requested.push(floor); return floor === 3 ? loading : undefined; } });
  const options = { classId: "warden", seed: "preload" };
  target.vaultTest.start(options);
  const entering = target.vaultTest.start({ ...options, floor: 3 });
  assert.equal(session.state.floor, 1);
  release();
  await entering;
  assert.equal(session.state.floor, 3);
  assert.deepEqual(requested, [1, 3]);
});

test("the test hook exists only for a test query key and drives real, fixed session steps", () => {
  const session = createSession();
  const screens = { screen: "loading" };
  const services = { session, screens, update: session.update };
  for (const search of ["", "?testing", "?a=test"]) {
    const target = { location: { search } };
    installTestHook(target, services);
    assert.ok(!("vaultTest" in target));
  }
  const target = { location: { search: "?sound=off&test" } };
  const markReady = installTestHook(target, services);
  const api = target.vaultTest;
  assert.deepEqual(Object.keys(api), ["ready", "start", "snapshot", "advance"]);
  assert.equal(api.ready, false);
  screens.screen = "title";
  markReady();
  assert.equal(api.ready, true);
  assert.equal(api.snapshot().screen, "title");
  assert.equal(api.snapshot().hero, null);
  api.start({ classId: "warden", seed: "before" });
  assert.equal(api.snapshot().floor, 1);
  api.start({ classId: "ranger", seed: "hook", floor: 3 });
  screens.screen = "play";
  api.advance(0.2, { attack: true, move: { x: 1, z: 0 } });
  const result = api.snapshot();
  assert.deepEqual(result.run, { seed: "hook", status: "active", floor: 3, maxFloors: 3 });
  assert.equal(result.screen, "play");
  assert.ok(Math.abs(result.time - 0.2) < 1e-10);
  assert.equal(result.hero.classId, "ranger");
  assert.ok(result.enemies.some((actor) => actor.kind === "vault-heart"));
  assert.ok(result.hero.attack.charge > 0);
  assert.deepEqual(result.projectiles, []);
  api.advance(1 / 60, {});
  assert.equal(api.snapshot().projectiles[0].team, "hero");
  assert.deepEqual(result.areas, []);
  assert.deepEqual(JSON.parse(JSON.stringify(result)), result);
  result.hero.items.push("bad");
  assert.deepEqual(api.snapshot().hero.items, []);
});

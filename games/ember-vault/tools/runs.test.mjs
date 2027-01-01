import test from "node:test";
import assert from "node:assert/strict";
import { playRun } from "./runs.mjs";

test("the simulator keeps expedition as its default and campaign uses the fixed route", () => {
  const expedition = playRun({ classId: "warden", seed: "mode-check", care: 1, maxRetries: 0 });
  const campaign = playRun({ classId: "warden", seed: "mode-check", care: 1, mode: "campaign", maxRetries: 0 });
  assert.equal(expedition.mode, "expedition");
  assert.equal(expedition.route, null);
  assert.equal(campaign.mode, "campaign");
  assert.equal(campaign.route, "campaign-v1");
  assert.ok(campaign.floors.length > 0);
});

test("campaign player decisions are reproducible for a seed", () => {
  const options = { classId: "arcanist", seed: "repeatable", care: 1, mode: "campaign", maxRetries: 0 };
  const first = playRun(options), second = playRun(options);
  assert.deepEqual(
    { route: first.route, won: first.won, floor: first.floor, by: first.by, level: first.level, gold: first.gold, left: first.left, floors: first.floors },
    { route: second.route, won: second.won, floor: second.floor, by: second.by, level: second.level, gold: second.gold, left: second.left, floors: second.floors },
  );
});

test("simulation options reject unknown modes and unbounded retry settings", () => {
  assert.throws(() => playRun({ classId: "warden", seed: "invalid", care: 1, mode: "legacy" }), /Unknown simulation mode/);
  assert.throws(() => playRun({ classId: "warden", seed: "invalid", care: 1, mode: "campaign", maxRetries: Infinity }), /maxRetries/);
});

test("using the last retry does not invent a floor or report a navigation timeout", () => {
  const run = playRun({ classId: "arcanist", seed: "run-0", care: 0.75, mode: "campaign", maxRetries: 1 });
  assert.equal(run.retries, 1);
  assert.equal(run.floors.reduce((sum, floor) => sum + floor.retries, 0), run.retries);
  assert.ok(run.floors.every(floor => floor.arenaRetries >= 0 && floor.arenaRetries <= floor.retries));
  assert.equal(run.floor, run.floors.length);
  assert.ok(run.floor <= 3);
  assert.equal(run.stuck, false);
});

test("the simulator rejects unsupported depths and campaign depth bonuses", () => {
  for (const options of [{ depth: 6 }, { depth: 1.5 }, { mode: "campaign", depth: 2 }]) {
    assert.throws(() => playRun(options), /Invalid expedition depth/);
  }
});

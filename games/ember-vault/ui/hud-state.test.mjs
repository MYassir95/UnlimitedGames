import assert from "node:assert/strict";
import test from "node:test";
import { createReadiness, guardianState, refusalWords, skillState } from "./hud-state.mjs";

const skill = { cost: 40, cooldown: 8 };

test("a skill is casting, cooling, short of Focus or ready, in that order", () => {
  assert.equal(skillState(skill, { focus: 100, cooldown: 3, casting: true }).state, "casting");
  assert.equal(skillState(skill, { focus: 10, cooldown: 3 }).state, "cooling");
  assert.equal(skillState(skill, { focus: 39.9 }).state, "short");
  assert.equal(skillState(skill, { focus: 40 }).state, "ready");
});

test("the sweep, the seconds and the paid part follow the numbers", () => {
  assert.deepEqual(skillState(skill, { focus: 10, cooldown: 2 }), { state: "cooling", short: 30, seconds: 2, cooling: 0.25, funded: 0.25 });
  assert.equal(skillState(skill, { focus: 40, cooldown: 0.05 }).seconds, 1);
  assert.equal(skillState({ cost: 0 }, { focus: 0 }).state, "ready");
});

test("a refusal says why", () => {
  assert.equal(refusalWords({ reason: "focus", cost: 40, focus: 27.2 }), "13 more Focus");
  assert.equal(refusalWords({ reason: "cooldown", cooldown: 1.2 }), "Ready in 2 s");
  assert.equal(refusalWords({ reason: "root" }), "Rooted");
  assert.equal(refusalWords({ reason: "something new" }), "Not yet");
});

test("a ready ultimate is announced when it becomes ready, not when a run is taken up again with it", () => {
  const ready = createReadiness();
  assert.deepEqual([true, true, false, true, true].map(ready), [false, false, false, true, false]);
});

test("a guardian turns at half health unless the game says which phase it is in", () => {
  assert.equal(guardianState({ hp: 51, maxHp: 100 }).second, false);
  assert.equal(guardianState({ hp: 50, maxHp: 100 }).second, true);
  assert.equal(guardianState({ hp: 90, maxHp: 100, phase: 2 }).second, true);
  assert.equal(guardianState({ hp: -5, maxHp: 100 }).share, 0);
  assert.equal(guardianState({ hp: 5, maxHp: 100 }, 250, 100).stagger, 1);
});

import assert from "node:assert/strict";
import test from "node:test";
import { createSession } from "../session.mjs";
import { createReadiness, guardianState, guardState, refusalWords, skillState, standingState, trialState } from "./hud-state.mjs";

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

test("the shield tells its guard, that it runs low and that it is broken", () => {
  const { world } = (() => { const session = createSession(); session.start({ classId: "warden", seed: "guard" }); return session; })(), { shield, stats } = world;
  assert.deepEqual(guardState(shield, stats), { state: "ready", left: 1, low: false, cooling: 0, words: "Shield: 100% guard" });
  Object.assign(shield, { raised: true, points: stats.guardPoints * 0.2 });
  assert.deepEqual([guardState(shield, stats).state, guardState(shield, stats).low], ["casting", true]);
  Object.assign(shield, { raised: false, points: 0, broken: 0.8 });
  assert.deepEqual([guardState(shield, stats).state, guardState(shield, stats).low, guardState(shield, stats).cooling], ["cooling", false, 0.5]);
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

test("a ward, a shell and a strengthened hit are shown while they last, with what is left of them", () => {
  const session = createSession();
  session.start({ classId: "warden", seed: "standing" });
  const { world } = session, { bonuses, hero } = world, now = () => standingState(world, 4);
  assert.deepEqual(now(), { ward: 0, next: 0, nextLeft: 0, shell: 0, shellHolds: false, silent: false, silentLeft: 0 });
  bonuses.raiseWard(7.2, 1);
  bonuses.prepare(0.9, 4, "dagger");
  bonuses.raiseShell(15, "aegis");
  assert.deepEqual([now().ward, now().next, now().nextLeft, now().shell, now().shellHolds], [8, 90, 1, 15, false]);
  hero.gold = 15;
  assert.equal(now().shellHolds, true);
  for (let n = 0; n < 120; n++) session.update(1 / 60);
  assert.equal(now().ward, 0);
  assert.ok(Math.abs(now().nextLeft - 0.5) < 0.06);
  session.dispose();
});

test("the silence after a blow is shown only to a build with extra damage to lose", () => {
  const session = createSession();
  session.start({ classId: "warden", seed: "standing" });
  const strike = () => session.world.hit({ targetId: "hero", attackerId: "one", attack: "test", amount: 5 });
  strike();
  assert.equal(session.world.bonuses.shaken, true);
  assert.equal(standingState(session.world, 1).silent, false);
  session.world.hero.items = ["gallows"];
  session.world.hero.equipment.weapon = "gallows";
  session.checkpoint();
  session.restore();
  assert.equal(standingState(session.world, 1).silent, true, "leaving does not end it");
  strike();
  assert.deepEqual([standingState(session.world, 1).silent, standingState(session.world, 1).silentLeft], [true, 1]);
  for (let n = 0; n < 130; n++) session.update(1 / 60);
  assert.equal(standingState(session.world, 1).silent, false);
  session.dispose();
});

test("the vigil shows both clocks and keeps the hold bar steady outside the light", () => {
  const vigil = { kind: "vigil", share: 0.25, seconds: 15, flame: 0.27 };
  assert.deepEqual(trialState(vigil), { name: "The last vigil", trait: "Hold · 15s left · Flame 27%", left: 0.75 });
  assert.deepEqual(trialState({ ...vigil, failing: true, flame: 0.08 }), {
    name: "The last vigil", trait: "Return to light · 15s left · Flame 8%", left: 0.75,
  });
});

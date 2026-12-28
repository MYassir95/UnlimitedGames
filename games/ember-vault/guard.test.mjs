import test from "node:test";
import assert from "node:assert/strict";
import { ENEMY_ATTACKS } from "./attacks.mjs";
import { advanceDodge, createDodge, createEnemyAttack, isInvulnerable, requestDodge, startDodge, updateEnemyAttack } from "./combat.mjs";
import { BOSSES } from "./data.mjs";
import { counterTargets, createGuard, GUARD, guardBlow, guardState, inTimedWindow, isBlockable, isOpen, lowerGuard, mayStrike, openEnemy, SHIELD, takeCounter, updateGuard } from "./guard.mjs";
import { guardLook } from "./hud.mjs";
import { applyEffects } from "./rules.mjs";

const dt = 1 / 60, hero = { x: 0, z: 0 }, facing = { x: 0, z: 1 }, front = { x: 0, z: 2 };
const cone = { type: "cone" }, circle = { type: "circle" };
const step = (guard, seconds, keys = {}, tuning) => { for (let i = 0; i < Math.round(seconds / dt); i += 1) updateGuard(guard, dt, keys, tuning); };
const blow = (guard, extra = {}, tuning) => guardBlow(guard, { damage: 20, from: front, hero, facing, shape: cone, ...extra }, tuning);
const pressed = (tuning) => { const guard = createGuard(); updateGuard(guard, dt, { pressed: true, held: true }, tuning); return guard; };
const held = () => { const guard = pressed(); step(guard, 0.4, { held: true }); return guard; };

test("one press at the same moment dodges an attack or blocks it in time, whichever attack it is", () => {
  for (const [kind, { attacks, rest }] of Object.entries(ENEMY_ATTACKS)) for (const attack of attacks) {
    for (const [lead, works] of [[0.05, true], [0.12, true], [0.2, true], [0.3, false]]) {
      const guard = createGuard(), dodge = createDodge(), state = createEnemyAttack(), enemy = { x: 0, z: 2 };
      let event = null, sent = false;
      while (event !== "impact") {
        const press = !sent && state.windup > 0 && state.windup <= lead + 1e-9;
        sent ||= press;
        if (press) requestDodge(dodge);
        startDodge(dodge, facing);
        advanceDodge(dodge, dt);
        updateGuard(guard, dt, { pressed: press, held: sent });
        event = updateEnemyAttack(state, dt, { attacks: [{ ...attack, from: 0, reach: 9 }], rest, enemy, target: hero, canStart: true });
      }
      const label = `${kind} ${attack.id}, ${lead} s before`;
      assert.equal(isInvulnerable(dodge), works, `${label}: dodge`);
      const { result } = blow(guard, { shape: attack.shape });
      assert.equal(result, !isBlockable(attack.shape) ? null : works ? "timed" : "block", `${label}: shield`);
    }
  }
});

test("round attacks and blows from behind get past the shield, and a shot does not", () => {
  assert.deepEqual(blow(pressed(), { shape: circle }), { result: null, damage: 20, reason: "round" });
  assert.deepEqual(blow(pressed(), { from: { x: 0, z: -2 } }), { result: null, damage: 20, reason: "behind" });
  assert.equal(blow(pressed(), { from: { x: 2, z: 0.1 } }).result, "timed");
  assert.equal(blow(pressed(), { shape: undefined }).result, "timed");
  assert.deepEqual(blow(createGuard()), { result: null, damage: 20 });
});

test("an attacker that charges past the hero is blocked facing where it came from or where it ended up", () => {
  const behind = { x: 0, z: -1 };
  assert.equal(blow(pressed(), { from: [front, behind] }).result, "timed");
  assert.equal(blow(pressed(), { from: [behind, front] }).result, "timed");
  assert.equal(blow(pressed(), { from: [behind, { x: 0, z: -2 }] }).reason, "behind");
});

test("a held shield pays for each blow, breaks when it runs out and comes back later", () => {
  const guard = held();
  assert.deepEqual(blow(guard), { result: "block", damage: 8 });
  step(guard, 3, { held: true });
  assert.equal(guard.points, 30, "no refill behind the shield");
  blow(guard);
  assert.deepEqual(blow(guard, { damage: 30 }), { result: "break", damage: 24 });
  assert.deepEqual([guard.raised, guard.points, guardState(guard).broken], [false, 0, true]);
  step(guard, SHIELD.broken - 0.1, { held: true });
  assert.equal(guard.raised, false);
  step(guard, 0.2, { held: true });
  assert.equal(guard.raised, true);
  assert.equal(inTimedWindow(guard), false, "a returning shield is not a timed one");
  step(guard, 6);
  assert.equal(guard.points, GUARD.guardPoints);
});

test("tapping quickly is not timed, except after a timed block", () => {
  const tap = (guard) => { updateGuard(guard, dt, { pressed: true }); return inTimedWindow(guard); };
  const guard = createGuard();
  assert.equal(tap(guard), true);
  step(guard, 0.4);
  assert.equal(guard.raised, false, "a tap comes down by itself");
  assert.equal(tap(guard), false);
  step(guard, 0.4 + SHIELD.rearm);
  assert.equal(tap(guard), true);
  blow(guard);
  step(guard, 0.05);
  assert.equal(tap(guard), true, "the next blow of a pair can be met too");
});

test("every blow within one window is timed", () => {
  const guard = pressed();
  for (const x of [-1, 0, 1]) assert.equal(blow(guard, { from: { x, z: 1 } }).result, "timed");
});

test("a timed block ends the attack and its chain, and one hit counters", () => {
  const { attacks, rest } = ENEMY_ATTACKS["vault-heart"], chained = attacks.find((attack) => attack.chain);
  const state = createEnemyAttack(), options = { attacks: [{ ...chained, from: 0, reach: 9 }], rest, enemy: front, target: hero, canStart: true };
  while (updateEnemyAttack(state, dt, options) !== "impact");
  openEnemy(state, GUARD.openTime);
  let open = 0;
  while (isOpen(state)) { assert.equal(updateEnemyAttack(state, dt, options), null); open += dt; }
  assert.ok(open >= GUARD.openTime - 0.02);
  assert.equal(state.attack, null);
  assert.equal(takeCounter(state), false, "too late");
  openEnemy(state, 1);
  assert.deepEqual([takeCounter(state), takeCounter(state)], [true, false]);
  assert.equal(takeCounter(undefined), false);
});

test("the shield cuts in on a swing only when pressed, and gives way to a dodge and to a new attack", () => {
  const guard = createGuard();
  updateGuard(guard, dt, { held: true, swinging: true });
  assert.equal(guard.raised, false);
  updateGuard(guard, dt, { pressed: true, held: true, swinging: true });
  assert.equal(guard.raised, true);
  assert.equal(mayStrike(guard), false, "not while it waits for the blow");
  blow(guard);
  assert.equal(mayStrike(guard), true);
  assert.equal(mayStrike(held()), true);
  updateGuard(guard, dt, { held: true, busy: true });
  assert.equal(guard.raised, false);
  const early = createGuard();
  updateGuard(early, dt, { pressed: true, busy: true });
  step(early, 0.1, { busy: true });
  assert.equal(updateGuard(early, dt, {}), true, "a press late in a dodge waits for its end");
  lowerGuard(early);
  assert.equal(guardState(early).ready, false);
});

test("effects with the names in the table change the shield", () => {
  const tuning = applyEffects({ ...GUARD }, [{ effects: { timedWindow: 0.1, counterArea: 3, guardPoints: 20, blockLeak: -0.5 } }]);
  const guard = pressed(tuning);
  step(guard, 0.25, { held: true }, tuning);
  assert.equal(blow(guard, {}, tuning).result, "timed");
  step(guard, 0.3, { held: true }, tuning);
  assert.equal(blow(guard, {}, tuning).damage, 0, "a leak below nothing does not heal");
  step(guard, 10, {}, tuning);
  assert.equal(guard.points, 70);
  const [a, b, far, dead] = [{ x: 0, z: 0, hp: 1 }, { x: 2, z: 0, hp: 1 }, { x: 4, z: 0, hp: 1 }, { x: 1, z: 0, hp: 0 }];
  assert.deepEqual(counterTargets(a, [a, b, far, dead], tuning.counterArea), [a, b]);
  assert.deepEqual(counterTargets(a, [a, b], GUARD.counterArea), [a]);
});

test("standing behind the shield loses to every boss, and answering each cue does not", () => {
  for (const { id, damage } of BOSSES) {
    const { attacks, rest } = ENEMY_ATTACKS[id];
    const lost = (answer) => {
      const guard = createGuard(), dodge = createDodge(), state = createEnemyAttack(), enemy = { x: 0, z: 1.5 };
      let total = 0, answered = null;
      for (let time = 0; time < 40; time += dt) {
        const due = state.windup > 0 && state.windup <= 0.15 && answered !== state.last, round = due && !isBlockable(state.attack.shape);
        if (due) answered = state.last;
        if (state.windup <= 0) answered = null;
        if (answer && round) requestDodge(dodge);
        startDodge(dodge, facing);
        advanceDodge(dodge, dt);
        updateGuard(guard, dt, { pressed: answer && due && !round, held: !answer, busy: isInvulnerable(dodge) });
        if (updateEnemyAttack(state, dt, { attacks, rest, enemy, target: hero, canStart: true }) !== "impact" || isInvulnerable(dodge)) continue;
        const taken = blow(guard, { damage: damage * state.attack.damage, from: enemy, shape: state.attack.shape });
        total += taken.damage;
        if (taken.result === "timed") openEnemy(state, GUARD.openTime);
      }
      return total;
    };
    assert.ok(lost(false) > 120, `${id}: holding loses ${lost(false)}`);
    assert.equal(lost(true), 0, id);
  }
});

test("the block meter shows a break before anything else, and a low guard even behind a raised shield", () => {
  const state = (guard) => guardLook({ share: 1, raised: false, broken: false, ...guard }).state;
  assert.equal(state({}), "");
  assert.equal(state({ raised: true }), "raised");
  assert.equal(state({ share: .2, raised: true }), "low");
  assert.equal(state({ share: 0, broken: true }), "broken");
});

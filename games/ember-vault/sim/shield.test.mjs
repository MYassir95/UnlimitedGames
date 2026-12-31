import test from "node:test";
import assert from "node:assert/strict";
import { ITEMS } from "../data.mjs";
import { ENEMY_ATTACKS } from "../attacks.mjs";
import { advanceDodge, createDodge, createEnemyAttack, isInvulnerable, requestDodge, startDodge, updateEnemyAttack } from "../combat.mjs";
import { BOSSES } from "../data.mjs";
import { applyEffects } from "../rules.mjs";
import { arena, plain } from "../tools/builds.mjs";
import { FOCUS } from "./focus.mjs";
import { play, record, room } from "./fixtures.mjs";
import { createShield, GUARD, inTimedWindow, isBlockable, isOpen, lowerShield, mayStrike, meetBlow, openEnemy, SHIELD, shieldState, takeCounter, updateShield } from "./shield.mjs";
import { STEP } from "./world.mjs";

const dt = STEP, hero = { x: 0, z: 0 }, facing = { x: 0, z: 1 }, front = { x: 0, z: 2 };
const cone = { type: "cone" }, circle = { type: "circle" };
const step = (shield, seconds, keys = {}, tuning) => { for (let i = 0; i < Math.round(seconds / dt); i += 1) updateShield(shield, dt, keys, tuning); };
const blow = (shield, extra = {}, tuning) => meetBlow(shield, { damage: 20, from: front, hero, facing, shape: cone, ...extra }, tuning);
const pressed = (tuning) => { const shield = createShield(); updateShield(shield, dt, { pressed: true, held: true }, tuning); return shield; };
const held = () => { const shield = pressed(); step(shield, 0.4, { held: true }); return shield; };

test("one press at the same moment dodges an attack or blocks it in time, whichever attack it is", () => {
  for (const [kind, { attacks, rest }] of Object.entries(ENEMY_ATTACKS)) for (const attack of attacks) {
    for (const [lead, works] of [[0.05, true], [0.12, true], [0.2, true], [0.3, false]]) {
      const shield = createShield(), dodge = createDodge(), state = createEnemyAttack(), enemy = { x: 0, z: 2 };
      let event = null, sent = false;
      while (event !== "impact") {
        const press = !sent && state.windup > 0 && state.windup <= lead + 1e-9;
        sent ||= press;
        if (press) requestDodge(dodge);
        startDodge(dodge, facing);
        advanceDodge(dodge, dt);
        updateShield(shield, dt, { pressed: press, held: sent });
        event = updateEnemyAttack(state, dt, { attacks: [{ ...attack, from: 0, reach: 9 }], rest, enemy, target: hero, canStart: true });
      }
      const label = `${kind} ${attack.id}, ${lead} s before`;
      assert.equal(isInvulnerable(dodge), works, `${label}: dodge`);
      const { result } = blow(shield, { shape: attack.shape });
      assert.equal(result, !isBlockable(attack.shape) ? null : works ? "timed" : "block", `${label}: shield`);
    }
  }
});

test("round attacks and blows from behind get past the shield, and a shot does not", () => {
  assert.deepEqual(blow(pressed(), { shape: circle }), { result: null, damage: 20, reason: "round" });
  assert.deepEqual(blow(pressed(), { from: { x: 0, z: -2 } }), { result: null, damage: 20, reason: "behind" });
  assert.equal(blow(pressed(), { from: { x: 2, z: 0.1 } }).result, "timed");
  assert.equal(blow(pressed(), { shape: undefined }).result, "timed");
  assert.deepEqual(blow(createShield()), { result: null, damage: 20 });
  // Whoever charges past can be met facing where it came from or where it ended up.
  const behind = { x: 0, z: -1 };
  for (const from of [[front, behind], [behind, front]]) assert.equal(blow(pressed(), { from }).result, "timed");
});

test("a held shield pays for each blow, breaks when it runs out and comes back later", () => {
  const shield = held();
  assert.deepEqual(blow(shield), { result: "block", damage: 8 });
  step(shield, 3, { held: true });
  assert.equal(shield.points, 30, "no refill behind the shield");
  blow(shield);
  assert.deepEqual(blow(shield, { damage: 30 }), { result: "break", damage: 24 });
  assert.deepEqual([shield.raised, shield.points, shieldState(shield).broken], [false, 0, true]);
  step(shield, SHIELD.broken - 0.1, { held: true });
  assert.equal(shield.raised, false);
  step(shield, 0.2, { held: true });
  assert.equal(shield.raised, true);
  assert.equal(inTimedWindow(shield), false, "a returning shield is not a timed one");
  step(shield, 6);
  assert.equal(shield.points, GUARD.guardPoints);
});

test("tapping quickly is not timed, except after a timed block", () => {
  const tap = (shield) => { updateShield(shield, dt, { pressed: true }); return inTimedWindow(shield); };
  const shield = createShield();
  assert.equal(tap(shield), true);
  step(shield, 0.4);
  assert.equal(shield.raised, false, "a tap comes down by itself");
  assert.equal(tap(shield), false);
  step(shield, 0.4 + SHIELD.rearm);
  assert.equal(tap(shield), true);
  for (const x of [-1, 0, 1]) assert.equal(blow(shield, { from: { x, z: 1 } }).result, "timed", "every blow within one window");
  step(shield, 0.05);
  assert.equal(tap(shield), true, "the next blow of a pair can be met too");
});

test("a timed block ends the attack and its chain, and one strike counters", () => {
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
  assert.deepEqual([takeCounter(state), takeCounter(state), takeCounter(undefined)], [true, false, false]);
});

test("the shield cuts in on a swing only when pressed, and gives way to a dodge and to a new attack", () => {
  const shield = createShield();
  updateShield(shield, dt, { held: true, swinging: true });
  assert.equal(shield.raised, false);
  updateShield(shield, dt, { pressed: true, held: true, swinging: true });
  assert.equal(shield.raised, true);
  assert.equal(mayStrike(shield), false, "not while it waits for the blow");
  blow(shield);
  assert.equal(mayStrike(shield), true);
  assert.equal(mayStrike(held()), true);
  updateShield(shield, dt, { held: true, busy: true });
  assert.equal(shield.raised, false);
  const early = createShield();
  updateShield(early, dt, { pressed: true, busy: true });
  step(early, 0.1, { busy: true });
  assert.equal(updateShield(early, dt, {}), true, "a press late in a dodge waits for its end");
  lowerShield(early);
  assert.equal(shieldState(early).ready, false);
});

test("effects with the names in the table change the shield", () => {
  const tuning = applyEffects({ ...GUARD }, [{ effects: { timedWindow: 0.1, guardPoints: 20, blockLeak: -0.5 } }]);
  const shield = pressed(tuning);
  step(shield, 0.25, { held: true }, tuning);
  assert.equal(blow(shield, {}, tuning).result, "timed");
  step(shield, 0.3, { held: true }, tuning);
  assert.equal(blow(shield, {}, tuning).damage, 0, "a leak below nothing does not heal");
  step(shield, 10, {}, tuning);
  assert.equal(shield.points, 70);
});

/** A husk within reach that is about to strike, and a hero facing it. */
function facingBlow({ kind = "husk", away = 1.4, ...options } = {}) {
  const world = room({ behaviours: { chase() {}, advance() {}, skirmish() {} }, ...options });
  Object.assign(world.enemies[0], { kind, z: 8 + away });
  Object.assign(world.aim, { x: 0, z: 1 });
  return world;
}
/** Plays until the blow is `lead` seconds away. */
function until(world, lead, intent = {}) {
  const near = () => { const { windup = 0 } = world.enemyAttacks.get("one") ?? {}; return windup > 0 && windup <= lead + 1e-9; };
  for (let i = 0; i < 400 && !near(); i++) world.update(STEP, { cursor: { x: 8, z: 12 }, ...intent });
  assert.ok(near());
}
const cursor = { x: 8, z: 12 };

test("only the Warden carries a shield, and for the others the key does nothing", () => {
  assert.ok(room().shield);
  for (const classId of ["ranger", "arcanist"]) {
    const world = facingBlow({ classId }), log = record(world, "shield:raise");
    until(world, 0.1);
    play(world, 20, { cursor, blockPressed: true, block: true });
    assert.equal(world.shield, null);
    assert.ok(world.hero.hp < 80);
    assert.equal(log.length, 0);
  }
});

test("a timed block costs nothing, earns Focus once and opens the attacker to one threefold strike", () => {
  const world = facingBlow(), log = record(world, "shield:timed", "enemy:open", "evaded", "shield:counter");
  until(world, 0.15);
  world.update(STEP, { cursor, blockPressed: true, block: true });
  assert.equal(world.shield.raised, true);
  play(world, 20, { cursor });
  assert.deepEqual(log.map(({ event }) => event), ["shield:timed", "enemy:open", "evaded"]);
  assert.equal(world.hero.hp, 80);
  assert.equal(world.hero.focus, FOCUS.evade);
  const [foe] = world.enemies;
  play(world, 24, { cursor, attack: true, attackPressed: true });
  assert.equal(log.at(-1).event, "shield:counter");
  assert.ok(Math.abs(100 - foe.hp - world.stats.damage * 0.8 * GUARD.counterDamage) < 1e-6, `${100 - foe.hp}`);
  const after = foe.hp;
  play(world, 40, { cursor, attack: true });
  assert.ok(after - foe.hp <= world.stats.damage * 0.8 * 2 + 1e-6, "only the first strike counts");
});

test("a counter calls what waits for it, and a Spiked Gauntlet shortens the wait for skills", () => {
  const world = facingBlow();
  world.build.entries.push(ITEMS.find(({ id }) => id === "gauntlet"));
  until(world, 0.15);
  world.skills.cooldowns.skill1 = 10;
  world.update(STEP, { cursor, blockPressed: true, block: true });
  const start = world.time;
  play(world, 44, { cursor, attack: true, attackPressed: true });
  assert.ok(Math.abs(10 - 2 - (world.time - start) - world.skills.cooldowns.skill1) < 0.05, String(world.skills.cooldowns.skill1));
});

test("with a counter area, the counter also strikes whoever stands near its target", () => {
  const near = (counterArea) => {
    const world = facingBlow(), [foe] = world.enemies, wound = (away) => {
      const other = { ...foe, id: `at-${away}`, x: foe.x + away, timer: 9 };
      world.join(other);
      return other;
    };
    const others = [wound(2), wound(3)];
    world.setBuild({ ...world.build, stats: { ...world.stats, counterArea } });
    until(world, 0.15);
    world.update(STEP, { cursor, blockPressed: true, block: true });
    play(world, 44, { cursor, attack: true, attackPressed: true });
    return others.map(({ hp }) => 100 - hp);
  };
  const swing = near(0), swept = near(2.5);
  assert.equal(swept[0] > swing[0] + 20, true, `${swept[0]} after ${swing[0]}`);
  assert.equal(swept[1], swing[1], "not beyond it");
});

test("a held block leaks a share of the blow, silences bonuses and holds off a shove", () => {
  const world = facingBlow({ kind: "bulwark", away: 1.8 }), log = record(world, "shield:block", "impact");
  until(world, 0.3);
  const { z } = world.hero, amount = 5 * 1.25;
  play(world, 40, { cursor, block: true });
  assert.equal(log[0].event, "shield:block");
  assert.equal(log[1].blocked, "block");
  assert.ok(Math.abs(80 - world.hero.hp - amount * GUARD.blockLeak) < 1e-6);
  assert.equal(world.shield.points, GUARD.guardPoints - amount);
  assert.equal(world.hero.z, z, "not shoved");
  assert.equal(world.bonuses.shaken, true);
});

test("added health does not make holding the shield cheaper", () => {
  const share = (healthShare) => {
    const world = facingBlow();
    world.hero.hp = world.stats.health;
    world.setBuild({ ...world.build, stats: { ...world.stats, health: world.stats.health * (1 + healthShare) } });
    until(world, 0.3);
    play(world, 40, { cursor, block: true });
    return 1 - world.hero.hp / world.stats.health;
  };
  assert.ok(share(0) > 0);
  assert.ok(Math.abs(share(0) - share(0.8)) < 1e-9);
});

test("an arrow met in time flies back to the archer", () => {
  const world = facingBlow({ kind: "archer", away: 7 }), log = record(world, "shield:timed", "projectile:spawn");
  until(world, 0.15);
  world.update(STEP, { cursor, blockPressed: true, block: true });
  play(world, 60, { cursor });
  assert.deepEqual(log.map(({ event, team }) => team ?? event), ["enemy", "shield:timed", "hero"]);
  assert.equal(world.hero.hp, 80);
  assert.ok(world.enemies[0].hp < 100);
});

test("behind the shield the Warden walks slowly, faces the cursor and strikes only when asked", () => {
  const world = facingBlow();
  world.enemies[0].timer = 99;
  play(world, 60, { cursor, block: true, move: { x: 1, z: 0 } });
  const slow = world.velocity.x;
  assert.ok(Math.abs(slow - world.stats.speed * GUARD.blockSpeed) < 0.01);
  assert.ok(world.aim.x < -0.3 && world.aim.z > 0.9, "facing the cursor while walking away from it");
  const starts = record(world, "attack:start");
  Object.assign(world.hero, { x: 8, z: 8 });
  world.controls.targetId = "one";
  play(world, 30, { cursor, block: true });
  assert.equal(starts.length, 0, "not at whoever was clicked before the shield went up");
  world.update(STEP, { cursor, block: true, attackPressed: true });
  assert.equal(starts.length, 1);
  assert.equal(world.shield.raised, false);
  play(world, 15, { cursor, block: true });
  assert.equal(world.shield.raised, false, "a swing takes its time");
  play(world, 15, { cursor, block: true });
  assert.equal(world.shield.raised, true, "it comes back up after the swing");
  world.update(STEP, { cursor, block: true, targetId: "one" });
  play(world, 60, { cursor, block: true });
  assert.equal(starts.length, 2, "a click on an enemy asks for one strike");
  assert.equal(world.shield.raised, true);
  play(world, 60, { cursor, block: true, attack: true });
  assert.equal(world.shield.raised, false, "who keeps striking has no shield");
  play(world, 30, { cursor, block: true });
  world.update(STEP, { cursor, block: true, dodge: true });
  assert.equal(world.shield.raised, false, "a dodge always works from behind it");
});

test("a click on an enemy that stands close asks for one strike and no more while the shield is held", () => {
  const world = room(), starts = record(world, "attack:start");
  Object.assign(world.enemies[0], { x: 8, z: 8.4, timer: 99, hp: 9999, maxHp: 9999 });
  world.runtime.health.register({ id: "one", maxHealth: 9999, health: 9999 });
  play(world, 20, { block: true });
  world.update(STEP, { block: true, targetId: "one" });
  play(world, 65, { block: true });
  assert.equal(starts.length, 1);
  assert.equal(world.shield.raised, true);
  play(world, 65, {});
  assert.ok(starts.length > 1, "without the shield the hero goes on striking");
});

test("a cleave gives the counter to whoever stands open, in whatever order it reaches them", () => {
  for (const order of [["one", "two"], ["two", "one"]]) {
    const world = facingBlow();
    world.join({ ...world.enemies[0], id: "two", x: 8.6, z: 9.2 });
    Object.assign(world.enemies[0], { x: 8, z: 9.2 });
    world.enemies.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
    for (const enemy of world.enemies) Object.assign(enemy, { timer: 99, hp: 400, maxHp: 400 });
    openEnemy(world.enemyAttacks.set("one", createEnemyAttack()).get("one"), 1.5);
    const log = record(world, "impact"), focus = world.hero.focus;
    world.area({ team: "hero", attackerId: "hero", kind: "cleave", x: 8, z: 8, shape: { type: "circle", radius: 3 }, duration: 0, damage: 10, basic: true });
    play(world, 2, { cursor });
    assert.deepEqual(log.map(({ targetId, counter = false }) => [targetId, counter]).sort(), [["one", true], ["two", false]], order.join());
    assert.equal(world.hero.focus - focus, 6, "one swing earns Focus once");
  }
});

test("a staggered enemy that stands open still takes its counter", () => {
  const world = facingBlow(), log = record(world, "shield:counter");
  until(world, 0.15);
  world.update(STEP, { cursor, blockPressed: true, block: true });
  play(world, 14, { cursor });
  world.statuses.apply("one", { kind: "stagger", power: 99, duration: 0.8 });
  play(world, 24, { cursor, attack: true });
  assert.equal(log.length, 1);
});

/** Stands before a guardian for a while. `answer` meets each pointed warning in time and rolls through the round ones. */
function stand(floor, answer) {
  const world = arena(plain("warden"), floor), { hero: warden, zone: { boss } } = world;
  let answered = null;
  for (let i = 0; i < 90 / STEP && warden.hp > 0 && boss.hp > 0; i++) {
    // The game keeps a press made while a hit holds the picture, so nothing is pressed then.
    if (world.hitStop.active) { world.update(STEP); continue; }
    const state = world.enemyAttacks.get(boss.id), due = state?.windup > 0 && state.windup <= 0.15 && answered !== state.attack;
    if (due) answered = state.attack;
    if (!(state?.windup > 0)) answered = null;
    const round = due && !isBlockable(state.attack.shape), near = Math.hypot(boss.x - warden.x, boss.z - warden.z) < world.stats.range * 0.85;
    world.update(STEP, { cursor: boss, attack: true, holdGround: near, walkTo: near ? null : { x: boss.x, z: boss.z },
      ...(answer ? { dodge: round, blockPressed: due && !round, block: false } : { block: true }) });
  }
  return { hp: warden.hp / world.stats.health, boss: boss.hp / boss.maxHp };
}

test("hiding behind the shield loses to every guardian, and answering each cue beats them", () => {
  for (const [index, { id }] of BOSSES.entries()) {
    const hiding = stand(index + 1, false), answering = stand(index + 1, true);
    assert.ok(hiding.hp <= 0 && hiding.boss > 0.4, `${id}: hiding leaves it ${hiding.boss}`);
    assert.ok(answering.boss <= 0 && answering.hp > 0.9, `${id}: answering leaves it ${answering.boss}, the hero ${answering.hp}`);
  }
});

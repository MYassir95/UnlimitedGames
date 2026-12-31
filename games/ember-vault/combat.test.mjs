import test from "node:test";
import assert from "node:assert/strict";
import { ENEMY_ATTACKS, insideArea } from "./attacks.mjs";
import { advanceDodge, advancePlayerAttack, advanceProjectile, areaHits, cancelPlayerAttack, canStandInZone, createDodge, createEnemyAttack,
  createHitStop, DODGE, DODGE_CUE, isAttacking, isCommitted, isDodging, isInvulnerable, knockback, leapStep, moveFar, PLAYER_IMPACT_DELAY,
  refitBossHealth, requestDodge, startDodge, startPlayerAttack, updateEnemyAttack } from "./combat.mjs";
import { CLASSES } from "./data.mjs";

function zoneWithWall() {
  const width = 12, height = 10;
  const data = Array(width * height).fill(1);
  for (let y = 0; y < height; y++) data[y * width + 6] = 0;
  return { width, height, layers: [{ data }], arena: { center: { x: 4, y: 4 }, radius: 2 } };
}

test("player attacks wait for the swing impact and retain their cadence", () => {
  const state = { cooldown: 0, pending: 0 };
  assert.equal(startPlayerAttack(state), true);
  assert.equal(startPlayerAttack(state), false);
  assert.equal(advancePlayerAttack(state, PLAYER_IMPACT_DELAY - 0.01), false);
  assert.equal(advancePlayerAttack(state, 0.011), true);
  assert.equal(advancePlayerAttack(state, 0.1), false);
  assert.equal(startPlayerAttack(state), false);
  advancePlayerAttack(state, 0.2);
  assert.equal(startPlayerAttack(state), true);
});

test("projectiles travel, hit only living enemies, respect range and cannot pass walls", () => {
  const zone = zoneWithWall();
  const make = () => ({ x: 4, z: 8, dx: 1, dz: 0, speed: 18, remaining: 16 });
  const shot = make();
  const living = { x: 8, z: 8, hp: 10 };
  assert.equal(advanceProjectile(shot, 0.05, zone, [living], true), null);
  assert.ok(shot.x > 4 && shot.x < living.x);
  assert.equal(advanceProjectile(shot, 0.2, zone, [living], true).target, living);
  assert.equal(advanceProjectile(make(), 1, zone, [{ x: 8, z: 8, hp: 0 }, { x: 16, z: 8, hp: 10 }], true).type, "wall");
  assert.equal(advanceProjectile({ ...make(), remaining: 1 }, 1, zone, [], true).type, "expired");
  const boss = { x: 8, z: 8, hp: 100, boss: true };
  assert.equal(advanceProjectile(make(), 1, zone, [boss], false).type, "wall");
  assert.equal(advanceProjectile(make(), 1, zone, [boss], true).target, boss);
});

/** Runs an enemy against a target that may move, and records what happened when. */
function fight({ attacks, rest = 0.5, enemy = { x: 0, z: 0 }, target, seconds, step = () => {} }) {
  const state = createEnemyAttack(), log = [], dt = 1 / 60;
  for (let time = dt; time < seconds; time += dt) {
    step(time, target, state);
    const event = updateEnemyAttack(state, dt, { attacks, rest, enemy, target, canStart: true });
    const leap = leapStep(state, dt);
    if (leap) moveFar(enemy, { x: state.area.dx, z: state.area.dz }, leap, (actor, x, z) => { actor.x += x; actor.z += z; });
    if (event) log.push({ event, time, attack: state.attack.id, area: { ...state.area }, hit: insideArea(state.area, target) });
  }
  return { log, state, enemy };
}

test("an enemy attack follows the player, then commits, strikes once and leaves an opening", () => {
  const [lunge] = ENEMY_ATTACKS.cultist.attacks;
  const sidestep = (after) => fight({ attacks: [lunge], target: { x: 0, z: 2 }, seconds: lunge.windup + lunge.recovery,
    step: (time, target) => { if (time > after && target.x < 2) target.x += 0.1; } });
  const early = sidestep(0.05), late = sidestep(lunge.track + 0.05);
  assert.deepEqual(early.log.map(({ event }) => event), ["start", "swing", "impact"]);
  assert.ok(early.log[2].area.dx > 0.5, "it turns while still following");
  assert.ok(late.log[2].area.dx < 0.01 && !late.log[2].hit, "it cannot turn once committed");
  assert.ok(Math.abs(late.enemy.z - lunge.leap) < 0.01);
  assert.equal(isAttacking(late.state), true, "it stays put after the blow");
  assert.equal(isCommitted(late.state), true);
});

test("attacks come round in order, suit the distance, and chained ones follow at once", () => {
  const { attacks, rest } = ENEMY_ATTACKS["hollow-king"];
  const starts = (z, seconds) => fight({ attacks, rest, target: { x: 0, z }, seconds }).log.filter(({ event }) => event === "start");
  const near = starts(2, 9);
  assert.deepEqual(near.slice(0, 5).map(({ attack }) => attack), ["cleave", "stomp", "fan", "ring", "cleave"]);
  const [cleave, stomp] = attacks;
  assert.ok(Math.abs(near[1].time - near[0].time - cleave.windup - cleave.recovery) < 0.05);
  assert.ok(near[2].time - near[1].time > stomp.windup + stomp.recovery + rest - 0.05);
  assert.deepEqual(starts(8, 5).slice(0, 3).map(({ attack }) => attack), ["fan", "leap", "cleave"], "a leap brings it back into reach");
});

test("every attack names an existing chain, leaves an opening and can be reached", () => {
  for (const [kind, { attacks }] of Object.entries(ENEMY_ATTACKS)) {
    for (const attack of attacks) {
      const names = ({ chain }) => (chain?.within ? [chain.near, chain.far] : chain ? [chain] : []);
      const chained = attacks.some((other) => names(other).includes(attack.id));
      if (attack.chain) for (const name of names(attack)) assert.ok(attacks.some(({ id }) => id === name), `${kind} ${attack.id}`);
      else assert.ok(attack.recovery >= 0.6, `${kind} ${attack.id}`);
      assert.ok(attack.windup - attack.track > DODGE.invulnerable, `${kind} ${attack.id} commits too late to react`);
      assert.ok(chained || attack.reach > (attack.from ?? 0), `${kind} ${attack.id}`);
    }
  }
});

test("the Gatekeeper's slam cannot be walked out of, but a dodge avoids it", () => {
  const slam = ENEMY_ATTACKS.gatekeeper.attacks.find(({ id }) => id === "slam");
  // Backwards, sideways and in between: from the moment he locks on, or already moving when he starts.
  const angles = [-90, -60, -30, 0, 30, 60, 90].map((degrees) => degrees * Math.PI / 180);
  const slammed = (distance, step) => {
    const { log } = fight({ attacks: [slam], target: { x: 0, z: distance }, seconds: slam.windup + 0.1, step });
    return log.find(({ event }) => event === "impact").hit;
  };
  for (const { name, speed } of CLASSES) {
    for (const distance of [1, 3, 4.5]) {
      for (const angle of angles) {
        const move = (target, length) => { target.x += Math.sin(angle) * length; target.z += Math.cos(angle) * length; };
        for (const from of angle % (Math.PI / 2) ? [slam.track] : [0, slam.track]) {
          if (from === 0 && angle === 0) continue;
          assert.ok(slammed(distance, (time, target) => { if (time > from) move(target, speed / 60); }), `${name} walks out from ${distance}`);
        }
      }
      for (const after of [0.02, 0.1, 0.2]) {
        const dodge = createDodge();
        let safe = false;
        const hit = slammed(distance, (time, target) => {
          if (time > slam.track + after && dodge.cooldown === 0) { requestDodge(dodge); startDodge(dodge, { x: 1, z: 0 }); }
          target.x += advanceDodge(dodge, 1 / 60);
          safe = isInvulnerable(dodge);
        });
        assert.ok(!hit || safe, `${name} dodges ${after} s after the lock from ${distance}`);
      }
    }
  }
});

test("a dodge a quarter of a second after the cue protects from every attack, and one at the start of the warning does not", () => {
  const protectedAtBlow = (attack, isTime) => {
    const dodge = createDodge();
    let safe = false;
    fight({ attacks: [{ ...attack, from: 0, reach: 9 }], target: { x: 0, z: 1 }, seconds: attack.windup + 2 / 60, step: (_, target, { windup }) => {
      if (windup <= 0) return;
      if (dodge.elapsed === Infinity && isTime(windup)) { requestDodge(dodge); startDodge(dodge, { x: 1, z: 0 }); }
      advanceDodge(dodge, 1 / 60);
      safe = isInvulnerable(dodge);
    } });
    return safe;
  };
  for (const { attacks } of Object.values(ENEMY_ATTACKS)) for (const attack of attacks) {
    assert.ok(attack.windup > DODGE_CUE, `${attack.id} warns before its cue`);
    for (const reaction of [0.2, 0.25, 0.3, 0.35]) assert.ok(protectedAtBlow(attack, (left) => left <= DODGE_CUE - reaction), `${attack.id} after ${reaction} s`);
    assert.ok(!protectedAtBlow(attack, () => true), `${attack.id} at the start`);
  }
});

test("strikes stop at walls", () => {
  const zone = zoneWithWall(), shape = { type: "circle", radius: 8 };
  assert.equal(areaHits(zone, { x: 8, z: 8, dx: 0, dz: 1, shape }, { x: 10, z: 8 }), true);
  assert.equal(areaHits(zone, { x: 8, z: 8, dx: 0, dz: 1, shape }, { x: 15, z: 8 }), false);
});

test("a dodge covers its distance at any frame rate, protects its first part and then cools down", () => {
  for (const dt of [1 / 144, 1 / 60, 1 / 20]) {
    const state = createDodge();
    assert.equal(startDodge(state, { x: 1, z: 0 }), false, "only on request");
    requestDodge(state);
    assert.equal(startDodge(state, { x: 1, z: 0 }), true);
    let travelled = 0, protectedFor = 0, time = 0;
    while (isDodging(state)) {
      travelled += advanceDodge(state, dt);
      time += dt;
      if (isInvulnerable(state)) protectedFor = time;
    }
    assert.ok(Math.abs(travelled - DODGE.distance) < 1e-9);
    assert.ok(protectedFor <= DODGE.invulnerable + 1e-9 && protectedFor > DODGE.invulnerable - dt);
    requestDodge(state);
    assert.equal(startDodge(state, { x: 1, z: 0 }), false);
  }
});

test("a dodge pressed slightly early waits for the cooldown, one pressed far too early is forgotten", () => {
  const press = (early) => {
    const state = createDodge();
    requestDodge(state);
    startDodge(state, { x: 1, z: 0 });
    advanceDodge(state, DODGE.cooldown - early);
    requestDodge(state);
    advanceDodge(state, early + 0.001);
    return startDodge(state, { x: 0, z: 1 });
  };
  assert.equal(press(0.15), true);
  assert.equal(press(0.4), false);
});

test("dodges stop at walls and at the edge of the locked arena", () => {
  const zone = zoneWithWall();
  const move = (actor, dx, dz, bound) => { if (canStandInZone(zone, actor.x + dx, actor.z + dz, bound)) { actor.x += dx; actor.z += dz; } };
  const free = { x: 10, z: 8 }, bound = { x: 8, z: 8 };
  moveFar(free, { x: 1, z: 0 }, 8, move, false);
  assert.ok(free.x < 12 && free.x > 10.3);
  moveFar(bound, { x: 0, z: 1 }, 8, move, true);
  assert.ok(canStandInZone(zone, bound.x, bound.z, true) && bound.z > 8.5);
});

test("a dodge gives up an unlanded blow and its cooldown, but not a landed one", () => {
  const state = { cooldown: 0, pending: 0 };
  startPlayerAttack(state);
  assert.equal(cancelPlayerAttack(state), true);
  assert.equal(advancePlayerAttack(state, 1), false);
  startPlayerAttack(state);
  advancePlayerAttack(state, PLAYER_IMPACT_DELAY);
  assert.equal(cancelPlayerAttack(state), false);
  assert.ok(state.cooldown > 0);
});

test("a boss from an older save keeps its share of health", () => {
  const boss = { hp: 25, maxHp: 100 }, dead = { hp: 0, maxHp: 100 }, current = { hp: 300, maxHp: 850 };
  refitBossHealth(boss, 850);
  refitBossHealth(dead, 850);
  refitBossHealth(current, 850);
  assert.deepEqual([boss, dead, current], [{ hp: 212.5, maxHp: 850 }, { hp: 0, maxHp: 850 }, { hp: 300, maxHp: 850 }]);
});

test("knockback respects walls and arena bounds while bosses resist it", () => {
  const zone = zoneWithWall();
  const move = (actor, dx, dz, bound) => {
    if (canStandInZone(zone, actor.x + dx, actor.z, bound)) actor.x += dx;
    if (canStandInZone(zone, actor.x, actor.z + dz, bound)) actor.z += dz;
  };
  const regular = { x: 8, z: 8 };
  const boss = { x: 8, z: 8, boss: true };
  knockback(regular, { x: 1, z: 0 }, move);
  knockback(boss, { x: 1, z: 0 }, move);
  assert.ok(regular.x - 8 > boss.x - 8);
  const atWall = { x: 10, z: 8 };
  knockback(atWall, { x: 1, z: 0 }, move);
  assert.ok(canStandInZone(zone, atWall.x, atWall.z));
  assert.ok(atWall.x < 11.5);
  const atArenaEdge = { x: 8, z: 11.9, boss: true };
  knockback(atArenaEdge, { x: 0, z: 1 }, move);
  assert.ok(canStandInZone(zone, atArenaEdge.x, atArenaEdge.z, true));
});

test("simultaneous hit stops use the strongest duration without accumulating", () => {
  const stop = createHitStop();
  for (let i = 0; i < 1000; i++) stop.impact({ killing: true });
  assert.equal(stop.consume(0.08), true);
  assert.equal(stop.consume(0.01), true);
  assert.equal(stop.consume(0.01), false);
  stop.impact({});
  assert.equal(stop.consume(0.04), true);
  assert.equal(stop.consume(0.01), false);
});

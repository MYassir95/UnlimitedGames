import assert from "node:assert/strict";
import test from "node:test";
import { createEnemyAttack, DODGE, DODGE_CUE, canStandInZone, updateEnemyAttack } from "../combat.mjs";
import { chainedAttack, ENEMY_ATTACKS, insideArea, SECOND_PHASE } from "../attacks.mjs";
import { arena, plain } from "../tools/builds.mjs";
import { windupState } from "../visuals.mjs";
import { createEnemy } from "./enemies.mjs";
import { play, record, room } from "./fixtures.mjs";
import { EXPOSED } from "./shield.mjs";
import { saveFight } from "./fight.mjs";
import { createWorld, STEP } from "./world.mjs";
import { createEventBus } from "../../../template/src/core/event-bus.js";
import { createRng } from "../../../template/src/procgen/index.js";

const distances = { archer: 8, acolyte: 7, bulwark: 2, stalker: 6, bearer: 2.5 };

test("an enemy whose turn has come loses it if a shove carries the hero out of its reach in the same step", () => {
  const world = room(), { hero, enemies: [bearer] } = world;
  Object.assign(hero, { hp: 80 });
  Object.assign(bearer, { kind: "bearer", x: hero.x, z: hero.z - 2.6, timer: 0 });
  const bulwark = createEnemy({ id: "wall", kind: "bulwark", point: { x: hero.x, z: hero.z - 1.8 }, level: 2 }), state = createEnemyAttack(0);
  world.join(bulwark);
  updateEnemyAttack(state, 0, { ...ENEMY_ATTACKS.bulwark, enemy: bulwark, target: hero, canStart: true });
  state.windup = STEP / 2;
  world.enemyAttacks.set(bulwark.id, state);
  const { z } = hero, events = record(world, "attack:start");
  play(world, 1);
  assert.ok(hero.z > z + 1, "the shove landed");
  assert.deepEqual(events, []);
  play(world, 120);
});

test("each guardian drops the unfinished blow at half health and starts its own new pattern once", () => {
  for (const floor of [1, 2, 3]) {
    const world = arena(plain("warden"), floor), { boss } = world.zone;
    const events = record(world, "guardian:phase", "attack:start", "attack:strike");
    play(world, 80);
    assert.ok(world.enemyAttacks.get(boss.id).windup > 0);
    const hit = (amount) => world.hit({ targetId: boss.id, attackerId: "hero", amount });
    world.statuses.apply(boss.id, { kind: "stagger", power: 60, duration: 1 });
    world.statuses.apply(boss.id, { kind: "slow", duration: 5, factor: 0.5 });
    hit(boss.maxHp / 2);
    assert.equal(boss.phase, 2);
    assert.ok(!world.statuses.get(boss.id, "slow") && !world.statuses.buildup.get(boss.id), "nothing keeps it from its new pattern");
    assert.ok(!world.enemyAttacks.has(boss.id));
    hit(1);
    play(world, 54);
    assert.equal(world.hero.hp, world.stats.health);
    assert.equal(events.at(-1).attack, ["split", "descent", "fracture"][floor - 1]);
    play(world, 60);
    assert.equal(events.filter((e) => e.event === "guardian:phase").length, 1);
    assert.equal(events.filter((e) => e.event === "attack:strike").length, 1);
    assert.ok(world.hero.hp < world.stats.health);
    for (const attack of SECOND_PHASE[boss.kind].attacks) {
      assert.ok(attack.windup > DODGE_CUE && attack.windup - attack.track > DODGE.invulnerable);
      for (const next of [0, Infinity].map((distance) => chainedAttack(attack, SECOND_PHASE[boss.kind].attacks, distance)).filter(Boolean)) {
        assert.ok(next.windup + attack.recovery > DODGE.cooldown);
      }
    }
  }
});

/** A guardian at (24, 24) or wherever `at` puts it, about to use the attack named. The hero is untouchable while `evading`. */
function bout(floor, id, { hero, at, phase } = {}) {
  const world = arena(plain("ranger"), floor), { boss } = world.zone;
  if (phase) boss.phase = phase;
  Object.assign(boss, at);
  Object.assign(world.hero, { x: boss.x, z: boss.z + 3, ...hero });
  const { attacks } = phase ? SECOND_PHASE[boss.kind] : ENEMY_ATTACKS[boss.kind], index = attacks.findIndex((attack) => attack.id === id);
  boss.timer = 0;
  world.enemyAttacks.set(boss.id, { ...createEnemyAttack(), last: index - 1 });
  const events = record(world, "attack:start", "attack:strike", "enemy:open", "pinned");
  const run = (seconds, evading = true) => {
    for (let i = 0; i < seconds / STEP; i++) {
      if (evading) Object.assign(world.dodge, { elapsed: 0, dx: 0, dz: 0 });
      world.update(STEP, {});
    }
  };
  return { world, boss, events, run, names: (event) => events.filter((entry) => entry.event === event).map(({ attack }) => attack), current: () => world.enemyAttacks.get(boss.id) };
}

test("a guardian whose blow touches nobody stands open to every class, and one that lands does not", () => {
  for (const evading of [true, false]) {
    const { world, boss, run, current } = bout(1, "slam");
    run(1, evading);
    assert.equal(Boolean(current().exposed), evading);
    assert.equal(world.hero.hp === world.stats.health, evading);
    if (!evading) continue;
    assert.ok(!current().counter, "the heavy counter stays the shield's");
    const before = boss.hp;
    world.hit({ targetId: boss.id, attackerId: "hero", amount: 10 });
    assert.ok(Math.abs(before - boss.hp - 10 * EXPOSED) < 1e-6);
    run(1.7);
    assert.ok(!current().exposed && !(current().opened > 0));
  }
  const first = bout(2, "cleave");
  first.run(0.8, false);
  first.run(0.8);
  assert.ok(!first.current().exposed, "a chain has to be answered from its first blow");
});

test("a charge that ends at the wall leaves the Gatekeeper reeling, and one with room does not", () => {
  const { x, z } = arena(plain("ranger"), 1).zone.boss;
  for (const wall of [true, false]) {
    const from = z + (wall ? 7 : -4), { run, current, events } = bout(1, "charge", { at: { x, z: from }, hero: { x, z: from + 4.3 } });
    run(1.05);
    assert.equal(events.some(({ event }) => event === "pinned"), wall);
    assert.equal(current().opened > 2, wall);
  }
  for (const away of [2, 5]) {
    const { run, names } = bout(1, "rush", { phase: 2, hero: { z: z + away } });
    run(2);
    assert.deepEqual(names("attack:start").slice(0, 2), ["rush", "return"], `from ${away} m`);
  }
});

test("the Hollow King answers where the hero stands, and his last blow echoes once in the same place", () => {
  for (const [away, answer] of [[2.5, "crush"], [4.5, "rebound"]]) {
    const { world, boss, events, run, names, current } = bout(2, "reap", { phase: 2 });
    Object.assign(world.hero, { x: boss.x, z: boss.z + away });
    run(1.75);
    assert.deepEqual(names("attack:strike"), ["reap", answer]);
    assert.ok(current().exposed);
    run(1);
    assert.deepEqual(names("attack:strike"), ["reap", answer, answer]);
    const [, blow, echo] = events.filter(({ event }) => event === "attack:strike");
    assert.deepEqual([echo.area.x, echo.area.z], [blow.area.x, blow.area.z]);
    assert.ok(current().opened > 0.8, "there is time left to strike after the echo");
    run(1.5);
    assert.equal(names("attack:strike").filter((name) => name === answer).length, 2);
  }
  const { world, boss, run, names } = bout(2, "descent", { phase: 2 });
  run(2);
  world.hit({ targetId: boss.id, attackerId: "hero", amount: 1e6 });
  const struck = names("attack:strike").length;
  run(1.5);
  assert.equal(names("attack:strike").length, struck, "his echoes die with him");
});

test("the Vault Heart gives the hero a roll between a reserved arrow and its follow-up", () => {
  const { world, boss, run } = bout(3, "fracture", { phase: 2 });
  const archer = join(world, "archer", boss.x + 6, boss.z + 3, 0.45);
  const impacts = [];
  world.bus.on("vault:attack:strike", ({ attackerId, attack }) => impacts.push({ attackerId, attack, time: world.time }));
  run(4);
  assert.deepEqual(impacts.slice(0, 3).map(({ attack }) => attack), ["fracture", "arrow", "rupture"]);
  assert.equal(impacts[1].attackerId, archer.id);
  assert.ok(impacts[2].time - impacts[1].time >= DODGE.cooldown);
});

test("near the Vault Heart one step to the side answers each beat of its second half", () => {
  const { attacks } = SECOND_PHASE["vault-heart"], shape = (id) => attacks.find((attack) => attack.id === id).shape;
  const at = (degrees, far) => ({ x: Math.sin(degrees * Math.PI / 180) * far, z: Math.cos(degrees * Math.PI / 180) * far });
  const hits = (id, point) => insideArea({ x: 0, z: 0, dx: 0, dz: 1, shape: shape(id) }, point);
  assert.ok(hits("fracture", at(0, 2.6)) && !hits("fracture", at(30, 2.6)));
  assert.ok(hits("rupture", at(30, 2.6)) && !hits("rupture", at(0, 2.6)));
  assert.ok(!hits("collapse", at(0, 2.6)) && hits("collapse", at(0, 4)));
});

for (const [floor, first, follow, move] of [
  [2, "flanking-cuts", "king-thrust", { x: 1, z: 0 }],
  [3, "shrink", "core-burst", { x: 0, z: 1 }],
]) test(`campaign floor ${floor}: a saved ${first} leads into an avoidable ${follow}`, () => {
  const original = arena(plain("ranger"), floor, 0);
  const { data, zone, build } = original, { boss } = zone;
  data.mode = "campaign";
  original.floor.layoutVersion = zone.layoutVersion = 5;
  original.hit({ targetId: boss.id, attackerId: "hero", amount: boss.maxHp / 2 });
  for (let frame = 0; frame < 180 && !original.enemyAttacks.get(boss.id)?.windup; frame++) play(original, 1);
  play(original, 24);
  const warning = original.enemyAttacks.get(boss.id);
  assert.equal(warning.attack.id, first);
  assert.ok(warning.windup > DODGE_CUE);
  const saved = JSON.stringify({ ...data, fight: saveFight(original) });
  original.dispose();

  for (const stepAside of [false, true]) {
    const world = createWorld({ data: JSON.parse(saved), floor: original.floor, build, bus: createEventBus(), rng: createRng("resume") });
    const state = world.enemyAttacks.get(boss.id);
    assert.deepEqual(state.area, warning.area);
    assert.equal(state.windup, warning.windup);
    const strikes = record(world, "attack:strike"), starts = record(world, "attack:start");
    for (let frame = 0; frame < 180 && strikes.length < 2; frame++) {
      play(world, 1, { move: stepAside && starts.length && (floor === 2 ? world.hero.x < boss.x + 1.4 : world.hero.z < boss.z + 5.3) ? move : undefined });
      if (strikes.length === 1) assert.equal(world.hero.hp, world.stats.health);
    }
    assert.deepEqual(strikes.map(({ attack }) => attack), [first, follow]);
    assert.equal(starts[0].attack, follow);
    assert.ok(starts[0].windup > DODGE_CUE);
    assert.equal(world.hero.hp === world.stats.health, stepAside);
    assert.equal(Boolean(state.exposed), stepAside);
    world.dispose();
  }
});

test("the campaign phase openers require layout 5 and their own floor", () => {
  for (const [floor, mode, layoutVersion, opener] of [
    [1, "campaign", 5, "split"],
    [2, "campaign", 4, "descent"],
    [3, "campaign", 4, "fracture"],
    [2, "expedition", 5, "descent"],
    [3, "expedition", 5, "fracture"],
  ]) {
    const world = arena(plain("ranger"), floor, 0);
    world.data.mode = mode;
    world.floor.layoutVersion = layoutVersion;
    world.zone.boss.phase = 2;
    play(world, 1);
    assert.equal(world.enemyAttacks.get(world.zone.boss.id).attack.id, opener);
    world.dispose();
  }
});

function duel(kind, distance = distances[kind]) {
  const world = room(), [enemy] = world.enemies;
  Object.assign(enemy, { kind, z: 8 + distance });
  world.aim.z = -1;
  return { world, enemy, current: () => world.enemyAttacks.get(enemy.id) };
}

function join(world, kind, x, z, timer = 0) {
  const enemy = createEnemy({ id: `test-${world.enemies.length}`, point: { x, z }, kind, level: 2 });
  world.join({ ...enemy, timer });
  return world.actors.get(enemy.id);
}

for (const kind of Object.keys(distances)) test(`${kind} gives a full dodge cue and a roll at the cue avoids the blow`, () => {
  for (const dodge of [false, true]) {
    const { world, current } = duel(kind);
    const events = record(world, "attack:strike", "impact", "dodge:evade");
    let cue = null;
    for (let frame = 0; frame < 360 && !events.length; frame++) {
      if (windupState(current()).cued) cue ??= world.time;
      world.update(STEP, { dodge: dodge && cue !== null && world.time - cue >= 0.24 });
    }
    assert.ok(cue && Math.abs(world.time - cue - DODGE_CUE) < 1e-8, `${world.time} from cue at ${cue}`);
    assert.equal(world.hero.hp === 80, dodge);
    assert.ok(events.some(({ event }) => event === "attack:strike"));
  }
});

test("archers loose from full draw, shoot down the locked lane past a sidestep, then relocate", () => {
  const { world, enemy, current } = duel("archer");
  const events = record(world, "attack:swing", "projectile:hostile");
  play(world, 63);
  play(world, 8, { move: { x: 1, z: 0 } });
  assert.deepEqual(events.map(({ event }) => event), ["attack:swing", "projectile:hostile"]);
  const [shot] = world.projectiles;
  assert.ok(shot.z < enemy.z && shot.z > world.hero.z && current().windup > 0);
  assert.equal(shot.dx, current().area.dx);
  const x = enemy.x;
  play(world, 16, { move: { x: 1, z: 0 } });
  assert.equal(world.hero.hp, 80);
  play(world, 90);
  assert.ok(Math.abs(enemy.x - x) > 0.8);
});

test("a loose arrow still warns and lands after the archer falls", () => {
  const { world } = duel("archer");
  play(world, 72);
  world.hit({ targetId: "one", attackerId: "hero", amount: 100 });
  assert.ok([...world.enemyAttacks.values()].some((state) => windupState(state).cued));
  play(world, 30);
  assert.ok(world.hero.hp < 80);
  assert.equal(world.enemyAttacks.size, 0);
});

test("the acolyte marks where the hero was and a walk clears it", () => {
  const { world, current } = duel("acolyte");
  play(world, 43);
  const { x, z } = current().area;
  play(world, 55, { move: { x: 1, z: 0 } });
  assert.deepEqual([x, z], [8, 8]);
  assert.equal(world.hero.hp, 80);
});

test("the bulwark shoves on contact, guards through recovery and exposes its back and its stagger", () => {
  const { world, enemy } = duel("bulwark");
  const blocks = record(world, "enemy:block");
  play(world, 60);
  assert.ok(world.hero.z < 6);
  const strike = (statuses) => world.hit({ targetId: enemy.id, attackerId: "hero", amount: 10, statuses });
  assert.equal(strike(), false);
  assert.equal(enemy.hp, 100);
  world.hero.z = enemy.z + 1;
  assert.equal(strike(), true);
  world.hero.z = enemy.z - 1;
  assert.equal(strike([{ kind: "stagger", duration: 1 }]), false);
  assert.equal(strike(), true);
  assert.equal(enemy.hp, 80);
  assert.equal(blocks.length, 2);
});

test("a bash into a shield wounds nobody but opens it, and nothing from above or behind meets it", () => {
  const { world, enemy } = duel("bulwark", 3);
  enemy.timer = 9;
  world.hero.focus = 100;
  const blocks = record(world, "enemy:block");
  world.update(STEP, { skill: "skill1", aim: { x: 0, z: 1 } });
  play(world, 40);
  assert.equal(blocks.length, 1);
  assert.equal(enemy.hp, 100);
  assert.ok(world.statuses.get(enemy.id, "stagger"));
  world.statuses.clear(enemy.id);
  Object.assign(world.hero, { x: 8, z: 8 });
  const strike = (area) => world.hit({ targetId: enemy.id, attackerId: "hero", amount: 10, ...area });
  const { x, z } = enemy;
  assert.equal(strike({ from: { x, z: z - 2 } }), false);
  assert.equal(strike({ from: { x, z } }), true);
  assert.equal(strike({ from: { x, z: z + 2 } }), true);
  assert.equal(strike({ overTime: true }), true);
  assert.equal(strike({ depth: 1 }), true);
  assert.equal(enemy.hp, 60);
});

test("whoever got into the arena with the hero fights on, and the seal holds the rest", () => {
  const world = room(), [enemy] = world.enemies;
  world.zone.arenaLocked = true;
  Object.assign(world.hero, { x: 24, z: 26 });
  Object.assign(enemy, { x: 24, z: 24.2 });
  const outside = join(world, "husk", 14, 26);
  play(world, 120);
  assert.ok(world.enemyAttacks.has(enemy.id) && !world.enemyAttacks.has(outside.id));
});

test("a stalker runs round to the back, lands on its committed mark and springs away", () => {
  const { world, enemy, current } = duel("stalker", 3);
  world.aim.z = 1;
  enemy.speed = 4;
  play(world, 32);
  assert.ok(Math.abs(enemy.x - 8) > 1 && !current().attack);
  for (let i = 0; i < 160 && !current().attack; i++) play(world, 1);
  assert.ok(enemy.z < world.hero.z);
  play(world, 64);
  assert.ok(Math.hypot(enemy.x - 8, enemy.z - 8) < 0.1);
  play(world, 116);
  assert.ok(Math.hypot(enemy.x - 8, enemy.z - 8) > 2.5);
});

test("one basket gives one warned blast on friend and foe, whether alive, killed early or killed at the cue", () => {
  for (const killAt of [null, 0, 68]) {
    const { world, enemy } = duel("bearer");
    const ally = join(world, "husk", 9, 10, 99);
    const events = record(world, "attack:start", "attack:strike");
    if (killAt !== null) {
      play(world, killAt);
      world.hit({ attackerId: "hero", targetId: enemy.id, amount: 100 });
      assert.equal(world.hero.hp, 80);
    }
    play(world, 160);
    assert.equal(enemy.hp, 0);
    assert.equal(ally.hp, ally.maxHp - enemy.damage * 1.9 * 2);
    assert.equal(world.hero.hp, 80 - enemy.damage * 1.9);
    assert.deepEqual(events.map(({ event }) => event), ["attack:start", "attack:strike"]);
  }
});

test("crowds make room, pass the turn around and leave a roll between impacts, including dead bearers", () => {
  for (const floor of [1, 2, 3]) {
    const world = room({ floorExtras: { floor } }), [first] = world.enemies;
    first.z = 9;
    const second = join(world, "husk", 9, 8);
    join(world, "acolyte", 14, 8);
    join(world, "archer", 8, 16);
    const times = [], turns = new Set();
    world.bus.on("vault:attack:strike", ({ attackerId }) => { times.push(world.time); turns.add(attackerId); });
    for (let i = 0; i < 750; i++) {
      if (i === 50) for (let j = 0; j < 3; j++) {
        const dead = join(world, "bearer", 13, 13);
        world.hit({ targetId: dead.id, amount: dead.hp, attackerId: "hero" });
      }
      world.update(STEP);
      if (i === 15) assert.ok(second.z !== 8, "waiting enemy moves");
      assert.ok([...world.enemyAttacks.values()].filter((a) => a.windup > 0).length <= (floor === 1 ? 2 : 3));
      world.runtime.health.heal("hero", 80);
    }
    assert.ok(times.length >= 10 && turns.size === 7, `${times} from ${[...turns]}`);
    for (let i = 1; i < times.length; i++) assert.ok(times[i] - times[i - 1] >= DODGE.cooldown);
  }
});

test("even a slowed melee hero catches a retreating back rank", () => {
  for (const kind of ["archer", "acolyte"]) {
    const { world, enemy } = duel(kind);
    world.statuses.apply("hero", { kind: "slow", duration: 15 });
    for (let i = 0; i < 900 && enemy.hp > 0; i++) world.update(STEP, { targetId: enemy.id });
    assert.equal(enemy.hp, 0, kind);
  }
});

test("every movement reaches a shot or a blow behind a pillar, a chest and a stall on walkable ground", () => {
  for (const obstacle of ["pillar", "treasure", "shop"]) for (const kind of ["husk", ...Object.keys(distances)]) {
    const { world, enemy } = duel(kind, 10);
    if (obstacle === "pillar") world.floor.layers[0].data[6 * 16 + 4] = 2;
    else world.floor[obstacle] = { x: 4, y: 6 };
    const events = record(world, "attack:strike");
    for (let i = 0; i < 700 && !events.length; i++) {
      world.update(STEP);
      assert.ok(canStandInZone(world.floor, enemy.x, enemy.z), kind);
    }
    assert.ok(events.length, `${kind} stuck at ${enemy.x},${enemy.z} by ${obstacle}`);
  }
});

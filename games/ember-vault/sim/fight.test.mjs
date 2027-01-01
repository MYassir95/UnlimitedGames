import test from "node:test";
import assert from "node:assert/strict";
import { worldAt } from "../zone.mjs";
import { createEventBus } from "../../../template/src/core/event-bus.js";
import { createSaveStore } from "../../../template/src/core/save-store.js";
import { createRng } from "../../../template/src/procgen/index.js";
import { createSession } from "../session.mjs";
import { hazardPhase } from "../zone.mjs";
import { saveFight } from "./fight.mjs";
import { play, record, room } from "./fixtures.mjs";
import { createWorld, STEP } from "./world.mjs";

function facingGuardian(floor, classId = "warden", seed = "review") {
  const store = createSaveStore({ storage: null }), session = createSession({ store });
  session.meta.unlock("floor:3");
  session.selectMode("expedition");
  session.start({ classId, seed, floor });
  const { world } = session, { boss } = world.zone, middle = worldAt(world.floor.arena.center);
  Object.assign(boss, { timer: 0.5 });
  Object.assign(world.hero, { x: middle.x, z: middle.z + 3 });
  return { session, store };
}
const reload = (session) => { session.checkpoint(); session.restore(); };
/** Runs the clock of the world on, however often a hit holds the picture. */
function run(session, seconds, intent, each = () => {}) {
  while (session.active && session.world.time < seconds) {
    session.update(STEP, intent(session.world));
    if (session.active) each(session.world);
  }
}
const near = (a, b, label) => assert.ok(Math.abs(a - b) < 1e-6, `${label}: ${a} and ${b}`);

test("a fight goes on exactly as it was, however often the game is left and continued", () => {
  for (const floor of [1, 2, 3]) {
    const ends = [0, 1].map((leaving) => {
      const { session } = facingGuardian(floor);
      let steps = 0;
      run(session, 12, () => ({}), () => { if (leaving && ++steps % 7 === 0) reload(session); });
      const { hero, zone: { boss }, time, bonuses } = session.world;
      return { active: session.active, time, hp: hero.hp, x: hero.x, z: hero.z, bossX: boss.x, bossZ: boss.z, shaken: bonuses.shaken, blows: session.world.zone.blows };
    });
    assert.ok(ends[0].blows >= 3, `floor ${floor} strikes`);
    for (const key of Object.keys(ends[0])) near(Number(ends[0][key]), Number(ends[1][key]), `floor ${floor}, ${key}`);
  }
});

test("leaving just before every blow wins nothing", () => {
  const { session } = facingGuardian(1);
  let left = 0;
  run(session, 90, ({ zone: { boss }, hero }) => ({ cursor: boss, attack: true, walkTo: Math.hypot(boss.x - hero.x, boss.z - hero.z) > 1.9 ? boss : null }), (world) => {
    if (world.enemyAttacks.get("gatekeeper")?.windup > 0 && world.enemyAttacks.get("gatekeeper").windup < 0.08 && ++left) reload(session);
  });
  assert.equal(session.active, false, "the hero falls");
  assert.ok(left > 5);
  assert.ok(session.world.zone.boss.hp > session.world.zone.boss.maxHp * 0.5);
});

test("arrows, burning ground, statuses, wards and the pauses of effects go on too", () => {
  const { session, store } = facingGuardian(1, "ranger"), { world } = session;
  run(session, 0.3, () => ({}));
  world.enemies.at(-1).timer = 50;
  world.shoot({ team: "enemy", attackerId: "gatekeeper", attack: "arrow", kind: "arrow", x: world.hero.x, z: world.hero.z - 4, dx: 0, dz: 1, speed: 2, range: 9, damage: 4 });
  world.area({ team: "enemy", attackerId: "gatekeeper", kind: "pulse", x: world.hero.x, z: world.hero.z, shape: { type: "circle", radius: 2 }, duration: 3, interval: 1, damage: 2 });
  world.statuses.apply("hero", { kind: "slow", duration: 2, factor: 0.5 });
  world.statuses.apply("gatekeeper", { kind: "stagger", power: 30, duration: 1 });
  world.bonuses.raiseWard(1, 5);
  world.bonuses.prepare(0.5, 4, "test");
  world.skills.cooldowns.skill1 = 3;
  world.dodge.cooldown = 0.5;
  const view = ({ projectiles, areas, statuses, bonuses, skills, dodge, time }) => JSON.stringify({ projectiles, areas, statuses: statuses.save(), ward: bonuses.ward, prepared: bonuses.prepared, cooldowns: skills.cooldowns, dodge: dodge.cooldown, time });
  const before = view(world);
  reload(session);
  assert.notEqual(session.world, world);
  assert.equal(view(session.world), before);
  const { hp } = session.world.hero;
  run(session, session.world.time + 2.2, () => ({}));
  assert.ok(hp - session.world.hero.hp > 6, "the arrow and two pulses still land");
  assert.equal(session.world.statuses.speed("hero"), 1);
  assert.equal(typeof store.load("roguelike:run").data.fight.time, "number");
});

test("a fight that makes no sense is left out, and the run opens all the same", () => {
  const { session, store } = facingGuardian(1);
  run(session, 1, () => ({}));
  session.checkpoint();
  const good = store.load("roguelike:run");
  const nonsense = [null, 7, "bad", {}, { cooldowns: null, guard: 3, dodge: "x" }, { time: -4, bonuses: { ward: { amount: "9" }, struckAt: 1e9, row: 4 } },
    { enemyAttacks: [null, ["gatekeeper"], ["gatekeeper", { attack: "dance", area: {}, windup: 1 }], ["gatekeeper", { attack: "sweep", area: null, windup: "soon" }], ["hero", { attack: "sweep" }], ["who", {}]] },
    { projectiles: [null, { team: "enemy" }, { team: "enemy", x: 1, z: 1, dx: 1, dz: 0, speed: 0, remaining: 5, damage: 3, lane: {} }], areas: [{ team: "enemy" }, null], fuses: [{ enemy: "who", x: 1, z: 1 }] },
    { statuses: { active: [null, { targetId: "hero", kind: "dance" }, { targetId: "hero", kind: "burn", remaining: 3 }], buildup: [{ id: "hero" }] }, triggers: { entries: [{ name: "x" }] } },
    { enemyAttacks: [["gatekeeper", {}], ["gatekeeper", { last: "x", cooldown: 0, waypoint: 3, waiting: "now", yaw: {} }]], rng: -1, hazards: [null, { id: "none", struck: 4 }] },
    { statuses: { active: [{ targetId: "hero", kind: "burn", damage: 1, remaining: 3, interval: -1, untilTick: 0 }, { targetId: "hero", kind: "burn", damage: 1, remaining: 3, interval: 1, untilTick: -1e12 }] } },
    { areas: [{ interval: -1, untilTick: 0 }, { interval: 1, untilTick: -1e12 }, { shape: { type: "circle", radius: 2, points: 3 } }, { shape: { type: "star" } }, { statuses: [{ kind: "dance", duration: 1 }] }, { statuses: 4 }, { finale: { statuses: [{ kind: "slow" }] } }, { destination: {} }]
      .map((wrong) => ({ team: "enemy", attackerId: "gatekeeper", kind: "pulse", x: 0, z: 0, dx: 0, dz: 1, remaining: 5, duration: 5, damage: 1, shape: { type: "circle", radius: 90 }, ...wrong })) },
    { projectiles: [{ lane: {} }, { statuses: [{ kind: "dance", duration: 1 }] }].map((wrong) => ({ team: "enemy", attackerId: "gatekeeper", kind: "ranger", x: 1, z: 1, dx: 1, dz: 0, speed: 3, flight: 0.1, remaining: 5, damage: 3, ...wrong })) },
    { triggers: { entries: [null, { name: "x", ready: 1e99, count: 1e9 }], evadedUntil: "never" }, bonuses: null },
    { guard: { points: 900, broken: 900, rearm: "x" }, cooldowns: { skill1: 900, dance: 4 }, playerAttack: { cooldown: 900 }, bonuses: { struckAt: 0.9 }, time: 1 }];
  for (const fight of nonsense) {
    store.save("roguelike:run", { ...good, data: { ...good.data, fight } });
    session.restore();
    assert.equal(session.setAside, false, JSON.stringify(fight));
    const { shield, skills, playerAttack, hero } = session.world;
    assert.ok(shield.points <= 50 && shield.broken <= 1.6 && playerAttack.cooldown <= 1 && (skills.cooldowns.skill1 ?? 0) <= skills.table.skill1.cooldown);
    run(session, session.world.time + 1.5, () => ({ attack: true, block: true }));
    assert.ok(Number.isFinite(hero.hp) && Number.isFinite(hero.x), JSON.stringify(fight));
  }
});

/** The same world, saved and opened again. */
const again = (world, build = world.build) => createWorld({ data: JSON.parse(JSON.stringify({ ...world.data, fight: saveFight(world) })), floor: world.floor, build, bus: createEventBus(), rng: createRng("other") });
/** A room whose build does nothing but this. */
function armed(...triggers) {
  const world = room();
  world.setBuild({ ...world.build, entries: [{ id: "one", triggers }] });
  return world;
}

test("whole packs, their waves and the luck of the zone go on as they would have, whenever the game is left", () => {
  const chestOf = ({ session }) => session.world.floor.events.find(({ kind }) => kind === "ambush");
  for (const [floor, classId] of [[1, "warden"], [2, "arcanist"], [3, "ranger"]]) {
    const seed = Array.from({ length: 30 }, (_, i) => `chest-${i}`).find((name) => chestOf(facingGuardian(floor, classId, name)));
    const ends = [0, 1].map((leaving) => {
      const { session } = facingGuardian(floor, classId, seed), rng = createRng(`leave-${floor}`);
      const chest = chestOf({ session }), at = worldAt(chest.cell);
      Object.assign(session.world.hero, { x: at.x + 2.2, z: at.z, hp: 1e6 });
      session.breakSeal(chest.id);
      let next = 9;
      run(session, 14, ({ time, zone, hero, runtime }) => {
        // Whoever comes up falls again a little later, so that the next wave comes.
        for (const enemy of zone.enemies) if (enemy.event && enemy.hp > 0 && !(enemy.rise > 0) && Math.floor(time) % 3 === 2) {
          enemy.hp = Math.min(enemy.hp, 0.001);
          runtime.health.register({ id: enemy.id, maxHealth: enemy.maxHp, health: enemy.hp });
        }
        hero.hp = 1e6;
        return { move: { x: Math.sin(time), z: Math.cos(time) } };
      }, () => { if (leaving && --next <= 0) { next = rng.int(1, 40); reload(session); } });
      return session.world.zone.enemies.map(({ id, kind, affix, x, z, hp, timer }) => ({ id, kind, affix, x, z, hp, timer }));
    });
    assert.ok(ends[0].some(({ id }) => /-1-\d$/.test(id)), "a second wave came");
    for (const [i, enemy] of ends[0].entries()) for (const [key, value] of Object.entries(enemy)) {
      if (typeof value === "number") near(value, ends[1][i][key], `floor ${floor}, ${enemy.id}, ${key}`);
      else assert.equal(ends[1][i][key], value, `floor ${floor}, ${enemy.id}, ${key}`);
    }
  }
});

test("a trap that is up stays up, and still strikes each foot only once", () => {
  const { session } = facingGuardian(1), [hazard] = session.world.floor.hazards, up = worldAt(hazard.cells[0]);
  const { hero } = session.world, start = { ...hero };
  run(session, 60, () => { Object.assign(session.world.hero, start, { hp: 80 }); return {}; }, (world) => { if (world.time > 1 && hazardPhase(hazard, world.time).phase === "active" && hazardPhase(hazard, world.time - STEP).phase !== "active") session.found = world.time; if (session.found) world.time = 1e3; });
  session.world.time = session.found;
  reload(session);
  Object.assign(session.world.hero, up);
  const hurt = () => { const { hp } = session.world.hero; run(session, session.world.time + 2 * STEP, () => ({})); return hp - session.world.hero.hp; };
  assert.ok(hurt() > 5, "stepping on it after coming back hurts");
  reload(session);
  assert.equal(hurt(), 0, "and only once in this beat");
});

test("a shield raised in time is still raised in time after coming back, and a tap ends when it would have", () => {
  const world = room();
  world.update(STEP, { block: true, blockPressed: true });
  const back = again(world);
  back.hit({ targetId: "hero", attackerId: "one", attack: "rake", amount: 10, blockable: { from: { x: back.hero.x + back.aim.x, z: back.hero.z + back.aim.z }, shape: { type: "cone" } } });
  assert.equal(back.shield.parried, true);
  assert.equal(back.hero.hp, world.hero.hp);
  const tapped = again(world);
  play(tapped, 5, {});
  assert.equal(tapped.shield.raised, true);
  play(tapped, 20, {});
  assert.equal(tapped.shield.raised, false, "nobody holds the key");
});

test("one dodge through two blows is one dodge, also when the game was left between them", () => {
  const world = armed({ on: "evade", do: "focus", amount: 10 }), evade = (w) => w.hit({ targetId: "hero", attackerId: "one", attack: "rake", amount: 5 });
  world.update(STEP, { dodge: true });
  evade(world);
  const { focus } = world.hero, back = again(world), told = record(back, "evaded");
  evade(back);
  assert.deepEqual([back.hero.focus, told.length], [focus, 0]);
});

test("the pause of an effect outlasts leaving, and also giving its passive back and taking it again", () => {
  const heals = { on: "kill", do: "focus", amount: 5, cooldown: 1 }, third = { on: "hit", do: "gold", amount: 1, every: 3 }, world = armed(heals);
  const kill = (w) => { w.enemies[0].hp = 1; w.runtime.health.register({ id: "one", maxHealth: 100, health: 1 }); w.bus.emit("vault:impact", { targetId: "one", attackerId: "hero", amount: 1, killing: true }); };
  const fires = (w) => { const { focus } = w.hero; kill(w); return w.hero.focus > focus; };
  assert.equal(fires(world), true);
  const full = world.build, bare = { ...full, entries: [] };
  assert.equal(fires(again(world)), false);
  world.setBuild(bare);
  const back = again(world);
  back.setBuild(full);
  assert.equal(fires(back), false, "it still waits");
  play(back, 61, {});
  assert.equal(fires(back), true, "and is ready when it would have been");
  assert.equal(armed(heals).triggers.save().entries.length, 0);
  // Two hits before leaving and one after are three.
  const counts = armed(third);
  for (let i = 0; i < 2; i++) kill(counts);
  const after = again(counts);
  kill(after);
  assert.equal(after.hero.gold, 1);
});

test("shells, fuses and burning ground are still there, and whoever draws them is told", () => {
  const world = room();
  world.hero.gold = 50;
  world.bonuses.raiseShell(10, "one");
  world.enemies[0].kind = "bearer";
  world.fuses.push({ enemy: world.enemies[0], attack: world.kinds.bearer.attacks[0], x: 8, z: 8 });
  const back = again(world);
  assert.deepEqual(back.bonuses.shell, { gold: 10, source: "one" });
  assert.deepEqual(back.fuses.map(({ enemy, attack, x }) => [enemy, attack.id, x]), [[back.enemies[0], "burst", 8]]);
  const { session } = facingGuardian(1), told = [];
  session.world.area({ team: "enemy", attackerId: "gatekeeper", kind: "burning-ground", x: 1, z: 2, shape: { type: "circle", radius: 1 }, duration: 5, interval: 1, damage: 1 });
  run(session, 2, () => ({}));
  session.bus.on("vault:area:created", (area) => told.push(area));
  reload(session);
  assert.equal(told.length, 1);
  assert.ok(told[0].remaining < 3.1 && told[0].kind === "burning-ground");
});

test("what is saved at a death is the whole step, and quick kills still count after coming back", () => {
  const { session, store } = facingGuardian(1, "ranger"), { world } = session, [first, second, third] = world.zone.enemies.filter(({ elite, event }) => !elite && !event);
  Object.assign(world.hero, { focus: 0 });
  const place = (enemy, z) => { Object.assign(enemy, { x: world.hero.x, z: world.hero.z + z, hp: 1, timer: 99 }); world.runtime.health.register({ id: enemy.id, maxHealth: enemy.maxHp, health: 1 }); };
  world.zone.boss.timer = 99;
  world.zone.arenaLocked = false;
  place(first, 2);
  place(second, 7);
  world.shoot({ team: "hero", attackerId: "hero", kind: "ranger", x: world.hero.x, z: world.hero.z + 1, dx: 0, dz: 1, speed: 20, range: 12, damage: 50, pierce: 3, basic: true });
  run(session, 0.1, () => ({}));
  assert.equal(first.hp, 0);
  assert.equal(store.load("roguelike:run").data.fight.projectiles.length, 1, "the arrow flies on");
  // As if the page had crashed just then.
  session.restore();
  run(session, session.world.time + 0.5, () => ({}));
  assert.equal(session.world.actors.get(second.id).hp, 0);
  reload(session);
  assert.equal(session.meta.isUnlocked("relic:jaw"), false);
  session.world.hit({ attackerId: "hero", targetId: third.id, amount: 1e4 });
  assert.equal(session.meta.isUnlocked("relic:jaw"), true, "three within two seconds");
});

test("an orb in the air can still be set off, and cooldowns stay with the skill that moved to another button", () => {
  const { session } = facingGuardian(1, "arcanist"), { world } = session, { x, z } = world.hero;
  world.zone.boss.timer = 50;
  world.addFocus(100);
  world.update(STEP, { skill: "skill1", cursor: { x, z: z - 2 } });
  play(world, 14);
  const [orb] = world.areas;
  world.skills.cooldowns.secondary = 2;
  reload(session);
  assert.deepEqual(session.world.areas[0].charged, orb.charged);
  assert.ok(session.world.skills.cooldowns.skill1 > 3);
  assert.equal(session.world.skills.cooldowns.secondary, 2);
  const saved = saveFight(world);
  assert.ok("unstable-orb" in saved.cooldowns);
  for (const [classId, moved] of [["arcanist", true], ["ranger", true], ["warden", false]]) {
    const { session: old } = facingGuardian(1, classId);
    const loaded = createWorld({ data: { ...old.world.data, fight: { ...saveFight(old.world), cooldowns: { skill1: 2.5 } } }, floor: old.world.floor, build: old.world.build, bus: createEventBus(), rng: createRng("other") });
    assert.equal(loaded.skills.cooldowns[moved ? "secondary" : "skill1"], 2.5, classId);
    assert.equal(loaded.skills.cooldowns[moved ? "skill1" : "secondary"], undefined, classId);
  }
});

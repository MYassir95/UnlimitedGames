import test from "node:test";
import assert from "node:assert/strict";
import { worldAt } from "../zone.mjs";
import { createSaveStore } from "../../../template/src/core/save-store.js";
import { createSession } from "../session.mjs";
import { STEP } from "./world.mjs";

function facingGuardian(floor, classId = "warden") {
  const store = createSaveStore({ storage: null }), session = createSession({ store });
  session.start({ classId, seed: "review", floor });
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

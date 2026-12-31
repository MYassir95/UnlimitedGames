import assert from "node:assert/strict";
import test from "node:test";
import { createEventBus } from "../../../template/src/core/event-bus.js";
import { openEnemy, takeCounter } from "../sim/shield.mjs";
import { createSession } from "../session.mjs";
import { BREAK, createLessonPlan, createObserver, LEARNT, LEAST, LESSONS } from "./lesson-plan.mjs";

const calm = { fighting: false, guardian: false, silent: false, health: 1, trap: null, stagger: 0, points: 0, skill: null, ultimate: false, evades: 0, cast: new Set(), struck: false, spent: false, walked: 0 };
const STEP = 1 / 60;

function setUp(seen = {}) {
  const learnt = [], plan = createLessonPlan({ seen: () => seen, learnt: (id) => learnt.push(id) });
  const run = (seconds, facts = {}) => { for (let i = 0; i < Math.round(seconds / STEP); i++) plan.update(STEP, { ...calm, ...facts }); return plan.current; };
  return { learnt, plan, run, seen };
}
const all = (except) => Object.fromEntries(LESSONS.filter(({ id }) => id !== except).map(({ id }) => [id, true]));

test("the keys come first and stay until the player has walked and struck", () => {
  const { run, learnt } = setUp();
  assert.equal(run(60), "basics");
  assert.equal(run(5, { walked: 9 }), "basics");
  assert.equal(run(1, { walked: 9, struck: true }), null);
  assert.deepEqual(learnt, ["basics"]);
});

test("the first enemy takes the place of the keys, and neither is ever told again", () => {
  const { run, seen } = setUp();
  run(1);
  assert.equal(run(STEP, { fighting: true }), "dodge");
  assert.equal(run(60, { fighting: true }), null);
  assert.deepEqual(seen, { basics: true, dodge: true });
  assert.equal(run(60, { fighting: true }), null);
});

test("a lesson that was followed says so for a moment and goes", () => {
  const { plan, run } = setUp(all("dodge"));
  run(LEAST + 1, { fighting: true });
  assert.equal(plan.followed, false);
  assert.equal(run(LEARNT / 2, { fighting: true, evades: 1 }), "dodge");
  assert.equal(plan.followed, true);
  assert.equal(run(LEARNT, { fighting: true, evades: 1 }), null);
  assert.equal(plan.followed, false);
});

test("nothing leaves before it can be read, and two never follow at once", () => {
  const { run } = setUp({ ...all(), dodge: false, hurt: false });
  assert.equal(run(STEP, { fighting: true }), "dodge");
  assert.equal(run(LEAST - 0.1, { evades: 1 }), "dodge");
  assert.equal(run(0.2, { evades: 1, health: 0.2 }), null);
  assert.equal(run(BREAK - 0.2, { evades: 1, health: 0.2 }), null);
  assert.equal(run(0.3, { evades: 1, health: 0.2 }), "hurt");
});

test("what the player already does by themselves is not explained", () => {
  assert.equal(setUp(all("skill")).run(1, { skill: "skill1", cast: new Set(["skill2"]) }), null);
  assert.equal(setUp(all("skill")).run(1, { skill: "skill1" }), "skill");
  assert.equal(setUp(all("ultimate")).run(1, { ultimate: true, cast: new Set(["ultimate"]) }), null);
});

test("words that are no longer true go at once and come again another time", () => {
  const { run, learnt } = setUp(all("ultimate"));
  assert.equal(run(1, { ultimate: true }), "ultimate");
  assert.equal(run(STEP, { ultimate: false }), null, "the Focus went into a smaller skill");
  assert.deepEqual(learnt, []);
  assert.equal(run(BREAK + 0.1, { ultimate: true }), "ultimate");
});

test("a guardian's first blow explains why it then shrugs off the hero's", () => {
  assert.equal(setUp(all("shaken")).run(1, { shaken: true, guardian: true }), "shaken");
});

test("a shield is explained to whoever has one, and an open enemy before anything else", () => {
  assert.equal(setUp(all("block")).run(1, { fighting: true }), null);
  assert.equal(setUp(all("block")).run(1, { fighting: true, warden: true }), "block");
  assert.equal(setUp().run(1, { fighting: true, warden: true, open: true }), "counter");
  assert.equal(setUp().run(1, { fighting: true, exposed: true }), "overreach");
  assert.equal(setUp(all("round")).run(1, { bypassed: "round" }), "round");
  assert.equal(setUp(all("behind")).run(1, { bypassed: "behind" }), "behind");
});

test("a timed block immediately replaces its lesson and a missed counter can return during the break", () => {
  const { run, seen } = setUp({ dodge: true });
  const fight = { fighting: true, warden: true, timed: 0, counters: 0 };
  assert.equal(run(0.5, fight), "block");
  const opening = { ...fight, timed: 1, open: true };
  assert.equal(run(STEP, opening), "counter");
  assert.equal(seen.block, true);
  assert.equal(run(STEP, { ...opening, open: false }), null);
  assert.equal(seen.counter, undefined);
  assert.equal(run(STEP, opening), "counter");
  assert.equal(run(STEP, { ...opening, counters: 1 }), null);
  assert.equal(seen.counter, true);
  assert.equal(run(STEP, opening), null);
});

test("interrupting a dodge lesson for a counter leaves the dodge lesson available", () => {
  const { run, seen } = setUp();
  assert.equal(run(1, { fighting: true }), "dodge");
  assert.equal(run(STEP, { fighting: true, open: true }), "counter");
  assert.equal(seen.dodge, undefined);
  assert.equal(run(BREAK + 0.1, { fighting: true }), "dodge");
});

test("points wait for quiet", () => {
  const { run } = setUp(all("points"));
  assert.equal(run(5, { points: 1, fighting: true }), null);
  assert.equal(run(5, { points: 1, guardian: true }), null);
  assert.equal(run(1, { points: 1 }), "points");
});

test("a lesson cut short by a fall is told again, one put away is not", () => {
  const { plan, run, seen } = setUp(all("hurt"));
  run(1, { health: 0.1 });
  plan.clear();
  assert.equal(seen.hurt, undefined);
  assert.equal(run(1, { health: 0.1 }), "hurt");
  plan.dismiss();
  assert.equal(run(20, { health: 0.1 }), null);
});

test("each floor's trap is explained when it first glows nearby", () => {
  const { run } = setUp({ ...all(), ledge: false, vent: false });
  assert.equal(run(1, { trap: "blades" }), null);
  assert.equal(run(1, { trap: "vent" }), "vent");
});

test("only a living enemy with an unspent shield counter prompts a basic attack", () => {
  const bus = createEventBus(), session = createSession({ bus }), observe = createObserver(bus);
  session.start({ classId: "warden", seed: "lessons" });
  const { world } = session, enemy = world.enemies.find(({ boss }) => !boss);
  const state = { recovery: 0 };
  world.enemyAttacks.set(enemy.id, state);
  openEnemy(state, 1.5);
  bus.emit("vault:enemy:open", { id: enemy.id });
  assert.equal(observe(world).open, true);
  takeCounter(state);
  assert.equal(observe(world).open, false);
  openEnemy(state, 1.5);
  enemy.hp = 0;
  assert.equal(observe(world).open, false);
});

test("the facts come from the run itself", () => {
  const bus = createEventBus(), session = createSession({ bus }), observe = createObserver(bus);
  session.start({ classId: "warden", seed: "lessons" });
  const { world } = session, { hero } = world;
  assert.deepEqual([observe(world).walked, observe(world).points, observe(world).silent], [0, 0, false]);
  hero.x += 3;
  hero.points = 1;
  assert.equal(observe(world).walked, 3);
  hero.points = 0;
  assert.equal(observe(world).spent, true);
  hero.hp = world.stats.health * 0.2;
  assert.ok(observe(world).health < 0.21);
  const [enemy] = world.enemies.filter(({ boss }) => !boss);
  const facts0 = observe(world);
  Object.assign(hero, { x: enemy.x + 1, z: enemy.z });
  assert.equal(observe(world).fighting, true);
  assert.equal(facts0.warden, true);
  bus.emit("vault:evaded", { blocked: true });
  assert.equal(observe(world).evades, 0, "blocking does not teach rolling");
  bus.emit("vault:evaded", {});
  bus.emit("vault:shield:bypass", { reason: "round" });
  bus.emit("vault:skill:land", { slot: "skill2" });
  bus.emit("vault:attack:start", { attackerId: enemy.id });
  assert.equal(observe(world).struck, false);
  bus.emit("vault:attack:start", { attackerId: "hero" });
  const facts = observe(world);
  assert.deepEqual([facts.evades, facts.struck, facts.cast.has("skill2"), facts.bypassed], [1, true, true, "round"]);
});

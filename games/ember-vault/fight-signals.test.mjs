import assert from "node:assert/strict";
import test from "node:test";
import { DODGE_CUE } from "./combat.mjs";
import { createFightSignals } from "./fight-signals.mjs";
import { createEnemy } from "./sim/enemies.mjs";
import { room } from "./sim/fixtures.mjs";
import { STEP } from "./sim/world.mjs";
import { arena, plain } from "./tools/builds.mjs";

/** Runs the rules and the signals side by side and lists what was heard, and when. */
function listen(world, seconds, { fighting = true, act = () => ({}), share = 1, signals, log = [] } = {}) {
  signals ??= createFightSignals((cue, options) => log.push({ ...options, cue, at: world.time }));
  for (let i = 0; i < seconds / STEP; i++) {
    signals.update(world, { time: world.time, health: typeof share === "function" ? share() : share, fighting });
    world.update(STEP, act(world));
  }
  return log;
}
const only = (log, cue) => log.filter((entry) => entry.cue === cue);

test("whoever stands still is told of every blow in time to dodge it, and of nothing else", () => {
  for (const [name, world] of [...[1, 2, 3].map((floor) => [`guardian ${floor}`, arena(plain("warden"), floor)]),
    ...["husk", "archer", "acolyte", "bulwark", "stalker"].map((kind) => {
      const world = room();
      world.enemies[0].hp = 0;
      world.join(createEnemy({ id: "foe", kind, point: { x: 8, z: 11 }, level: 1 }));
      return [kind, world];
    })]) {
    const blows = [];
    world.bus.on("vault:impact", ({ targetId, overTime }) => { if (targetId === "hero" && !overTime) blows.push(world.time); world.hero.hp = 80; });
    const told = only(listen(world, 20), "dodgenow").map(({ at }) => at);
    assert.ok(blows.length >= 3, `${name} strikes`);
    for (const blow of blows) assert.ok(told.some((at) => blow - at >= 0.18 && blow - at <= DODGE_CUE + 0.02), `${name} at ${blow}, told at ${told}`);
    assert.ok(told.length <= blows.length + 1, `${name}: ${told.length} warnings for ${blows.length} blows`);
  }
});

test("a blow that falls beside the hero is not worth a warning", () => {
  const world = room(), { hero, enemies: [husk] } = world;
  let told = 0, blows = 0;
  world.bus.on("vault:attack:strike", () => { blows += 1; });
  const signals = createFightSignals((cue) => { if (cue === "dodgenow") told += 1; });
  Object.assign(husk, { x: hero.x, z: hero.z + 1.5 });
  for (let i = 0; i < 4 / STEP && !blows; i++) {
    for (const { windup } of world.enemyAttacks.values()) if (windup > 0 && windup < DODGE_CUE + 2 * STEP) hero.z = husk.z - 7;
    signals.update(world, { time: world.time, health: 1, fighting: true });
    world.update(STEP, {});
  }
  assert.deepEqual([told, blows], [0, 1]);
});

test("a skill signals once each time it is back and can be paid for, in a fight only", () => {
  for (const fighting of [true, false]) {
    const world = room({ classId: "ranger" });
    world.enemies[0].hp = 0;
    world.hero.focus = 100;
    let asked = false;
    const log = listen(world, 8, { fighting, act: () => { const skill = asked ? null : "secondary"; asked = true; return { skill, aim: { x: 1, z: 0 } }; } });
    const back = only(log, "primed");
    assert.equal(back.length, fighting ? 1 : 0);
    const { cooldown, cast = 0 } = world.skills.table.secondary;
    if (fighting) assert.ok(Math.abs(back[0].at - cooldown - cast) < 0.1, "as the cooldown ends");
  }
});

test("running low is told once, and again only after recovering", () => {
  const world = room({ classId: "ranger" });
  let share = 1;
  const log = [], signals = createFightSignals((cue) => log.push({ cue }));
  const at = (health, focus) => { share = health; world.hero.focus = focus; signals.update(world, { time: world.time, health: share, fighting: true }); world.time += 10; };
  const heard = () => log.splice(0).map(({ cue }) => cue);
  at(1, 100);
  at(0.29, 100);
  at(0.1, 100);
  at(0.35, 100);
  at(0.29, 100);
  assert.deepEqual(heard(), ["faint"], "hovering around the mark");
  at(0.6, 100);
  at(0.2, 100);
  assert.deepEqual(heard(), ["faint"]);
  at(1, 2);
  at(1, 14);
  at(1, 2);
  assert.deepEqual(heard(), ["drained"]);
  at(1, 60);
  at(1, 2);
  assert.deepEqual(heard(), ["drained"]);
});

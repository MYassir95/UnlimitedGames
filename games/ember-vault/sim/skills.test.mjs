import test from "node:test";
import assert from "node:assert/strict";
import { STEP } from "./world.mjs";
import { play, record, room } from "./fixtures.mjs";
import { SKILLS } from "./skills.mjs";

const pulse = {
  id: "pulse", cost: 20, cooldown: 0.5, cast: 0.1,
  land(world, { aim }) {
    world.area({ team: "hero", attackerId: "hero", kind: "pulse", x: world.hero.x, z: world.hero.z,
      dx: aim.x, dz: aim.z, shape: { type: "line", width: 2, length: 5 }, duration: STEP, damage: 9 });
  },
};

function caster(overrides) {
  return room({ skills: { ...SKILLS.warden, skill1: { ...pulse, ...overrides } } });
}

test("class basics gain Focus on contact, misses and time grant none, kills and evades count once", () => {
  for (const classId of ["warden", "ranger", "arcanist"]) {
    const world = room({ classId });
    world.enemies[0].z = 9.5;
    world.update(STEP, { attackPressed: true, aim: { x: 0, z: -1 } });
    play(world, 25);
    assert.equal(world.hero.focus, 0);
    world.update(STEP, { attackPressed: true, aim: { x: 0, z: 1 } });
    // Include the Arcanist's longer recovery from the missed bolt and the enemy's hit stop.
    play(world, 26);
    assert.equal(world.hero.focus, 6);
    world.hit({ targetId: "one", attackerId: "hero", amount: 100 });
    assert.equal(world.hero.focus, 10);
    play(world, 12);
    world.update(STEP, { dodge: true });
    world.hit({ targetId: "hero", attackerId: "gatekeeper", attack: "blow", amount: 3 });
    assert.equal(world.hero.focus, 30);
    assert.equal(world.addFocus(200), 100);
    assert.equal(world.addFocus(-200), 0);
  }
});

test("a fixture class skill checks cost, holds its aim, lands once, then observes the whole cooldown", () => {
  const world = caster();
  const events = record(world, "skill:cast", "skill:land");
  world.update(STEP, { skill: "skill1" });
  assert.equal(events.length, 0);
  world.addFocus(40);
  world.update(STEP, { skill: "skill1" });
  assert.equal(world.skills.casting.skill, "pulse");
  assert.equal(world.skills.canCast("skill1"), false);
  play(world, 5, { aim: { x: 1, z: 0 }, attack: true });
  assert.equal(world.playerAttack.pending, 0);
  assert.equal(world.enemies[0].hp, 100);
  world.update(STEP);
  assert.equal(world.enemies[0].hp, 91);
  assert.equal(world.hero.focus, 20);
  assert.deepEqual(events.map((e) => e.event), ["skill:cast", "skill:land"]);
  assert.equal(world.skills.cooldowns.skill1, 0.5);
  play(world, 3); // light hit stop
  assert.equal(world.skills.cooldowns.skill1, 0.5);
  play(world, 29);
  assert.equal(world.skills.canCast("skill1"), false);
  world.update(STEP);
  assert.equal(world.skills.canCast("skill1"), true);
  assert.equal(world.skills.canCast("unknown"), false);
});

test("a dodge can cancel a wind-up for free, locked casts resist it and stagger interrupts either", () => {
  for (const cancelOnDodge of [true, false]) {
    const world = caster({ cancelOnDodge });
    const events = record(world, "skill:cancel", "skill:land");
    world.addFocus(20);
    world.update(STEP, { skill: "skill1" });
    world.update(STEP, { dodge: true });
    assert.equal(Boolean(world.skills.casting), !cancelOnDodge);
    assert.equal(world.dodge.cooldown > 0, cancelOnDodge);
    world.statuses.apply("hero", { kind: "stagger", duration: 1 });
    play(world, 10);
    assert.equal(events.length, 1);
    assert.equal(events[0].reason, cancelOnDodge ? "dodge" : "stagger");
    assert.equal(world.hero.focus, 20);
    assert.deepEqual(world.skills.cooldowns, {});
    assert.equal(world.enemies[0].hp, 100);
  }
});

test("only skills opting in can interrupt a pending basic, and instant skills land on the cast step", () => {
  for (const cancelBasic of [true, false]) {
    const world = caster({ cancelBasic, cast: 0 });
    world.addFocus(20);
    world.update(STEP, { attackPressed: true });
    world.update(STEP, { skill: "skill1" });
    assert.equal(world.playerAttack.pending === 0, cancelBasic);
    assert.equal(world.hero.focus, cancelBasic ? 0 : 20);
  }
});

import test from "node:test";
import assert from "node:assert/strict";
import { createSession } from "../session.mjs";
import { STEP } from "./world.mjs";
import { play, record, room } from "./fixtures.mjs";
import { SKILLS } from "./skills.mjs";
import { insideArena } from "../zone.mjs";
import { canStandInZone } from "../combat.mjs";

const ahead = { x: 8, z: 12 };

function practice(classId = "warden", z = 12) {
  const world = room({ classId, behaviours: { chase() {} } });
  Object.assign(world.enemies[0], { z, timer: 99 });
  world.addFocus(100);
  return world;
}

function another(world, x, z) {
  const enemy = { ...world.enemies[0], id: String(world.enemies.length), x, z };
  world.enemies.push(enemy);
  world.actors.set(enemy.id, enemy);
  world.runtime.health.register({ id: enemy.id, maxHealth: 100, health: 100 });
  return enemy;
}

function wall(world) {
  for (let x = 0; x < world.floor.width; x++) world.floor.layers[0].data[5 * world.floor.width + x] = 2;
}

function cast(world, skill, cursor = ahead) {
  world.update(STEP, { skill, cursor });
  assert.equal(world.skills.casting?.slot, skill);
  play(world, Math.ceil(world.skills.casting.duration / STEP));
}

for (const [classId, table] of Object.entries(SKILLS)) {
  for (const [slot, skill] of Object.entries(table)) {
    if (slot === "basic") continue;
    test(`${skill.name} pays once on release, refuses empty or cooling slots and rolls out for free`, () => {
      const world = practice(classId);
      const refused = record(world, "skill:refused");
      world.addFocus(-100);
      world.update(STEP, { skill: slot });
      assert.deepEqual(refused[0], { event: "skill:refused", slot, skill: skill.id,
        reason: "focus", cost: skill.cost, focus: 0, cooldown: 0 });
      world.addFocus(skill.cost);
      world.update(STEP, { skill: slot });
      world.update(STEP, { dodge: true });
      assert.equal(world.hero.focus, skill.cost);
      assert.equal(world.skills.casting, null);
      assert.deepEqual(world.skills.cooldowns, {});
      assert.deepEqual([world.areas.length, world.projectiles.length], [0, 0]);
      play(world, 55);
      cast(world, slot);
      assert.equal(world.hero.focus, 0);
      assert.equal(world.skills.cooldowns[slot], skill.cooldown);
      world.addFocus(100);
      assert.equal(world.skills.cast(slot), false);
      assert.equal(refused.at(-1).reason, "cooldown");
      play(world, 60 * skill.cooldown + 60);
      assert.equal(world.skills.canCast(slot), true);
    });

    test(`${skill.name} respects a wall and cannot harm a dormant guardian`, () => {
      for (const blocked of [true, false]) {
        const world = practice(classId);
        const target = blocked ? world.enemies[0] : world.zone.boss;
        if (blocked) wall(world);
        else Object.assign(target, { x: 8, z: 10 });
        cast(world, slot, target);
        if (slot === "ultimate" && classId === "warden") world.hit({ targetId: "hero", attackerId: "one", amount: 10 });
        play(world, 300);
        assert.equal(target.hp, 100);
        assert.equal(world.statuses.buildup.get(target.id), undefined);
        if (blocked) assert.ok(world.hero.z < 10);
      }
    });

    test(`${skill.name} replays identically inside the seal and cannot hit through it`, () => {
      function replay() {
        const world = practice(classId);
        const { boss } = world.zone;
        Object.assign(world.hero, { x: 26, z: 28 });
        Object.assign(boss, { timer: 99, x: 26, z: 29, speed: 0, hp: 1100, maxHp: 1100 });
        world.runtime.health.register({ id: boss.id, health: boss.hp, maxHealth: boss.maxHp });
        const beyond = world.enemies[0];
        Object.assign(beyond, { x: 26, z: 30.1, speed: 0 });
        const events = record(world, "arena:sealed", "skill:cast", "skill:land", "impact", "status:applied", "stagger");
        cast(world, slot, { x: 26, z: 32 });
        if (skill.id === "last-bastion") world.hit({ targetId: "hero", attackerId: boss.id, amount: 10 });
        play(world, 285);
        assert.ok(world.zone.arenaLocked);
        assert.ok(insideArena(world.floor, world.hero));
        assert.ok(boss.hp < boss.maxHp);
        assert.equal(beyond.hp, 100);
        assert.equal(world.statuses.active.has(beyond.id), false);
        return { events, hero: world.hero, boss, cooldowns: world.skills.cooldowns };
      }
      assert.deepEqual(replay(), replay());
    });

    test(`${skill.name} checkpoints give back what was not cast and keep what was`, () => {
      const session = createSession();
      session.start({ classId, seed: "restore-cast" });
      session.world.addFocus(skill.cost);
      session.update(STEP, { skill: slot });
      session.checkpoint();
      session.restore();
      assert.equal(session.world.hero.focus, skill.cost);
      assert.equal(session.world.skills.casting, null);
      cast(session.world, slot);
      const before = session.world, atWork = ({ statuses, projectiles, areas }) => [statuses.active.size, projectiles.length, areas.filter(({ contacts }) => !contacts).length];
      session.checkpoint();
      session.restore();
      assert.notEqual(session.world, before);
      const { hero, skills } = session.world;
      assert.equal(hero.focus, 0);
      assert.equal(skills.canCast(slot), false);
      assert.equal(skills.dash, null);
      assert.deepEqual(atWork(session.world), atWork(before));
      session.dispose();
    });
  }
}

test("a buffered skill uses the cursor from the tap, even while chasing a different enemy", () => {
  const world = practice();
  world.update(STEP, { attackPressed: true });
  world.update(STEP, { skill: "skill2", targetId: "one", cursor: { x: 12, z: 8 } });
  play(world, 11, { cursor: ahead });
  assert.ok(world.skills.casting.aim.x > 0.99);
  assert.equal(world.controls.bufferedSkill, null);
});

test("a press waits half a second for its turn, or for the last of a cooldown, and is then forgotten", () => {
  for (const [left, casts] of [[0.25, 1], [0.6, 0]]) {
    const world = practice(), refused = record(world, "skill:refused"), started = record(world, "skill:cast");
    world.skills.cooldowns.skill2 = left;
    world.update(STEP, { skill: "skill2", cursor: ahead });
    play(world, 40);
    assert.deepEqual([started.length, refused.length], [casts, 1 - casts], String(left));
  }
  for (const [length, casts] of [[0.4, 1], [0.8, 0]]) {
    const world = practice(), started = record(world, "skill:cast", "attack:start");
    world.statuses.apply("hero", { kind: "stagger", power: 1, duration: length });
    world.update(STEP, { skill: "skill2", attackPressed: true, cursor: ahead });
    play(world, 60);
    assert.equal(started.filter(({ event }) => event === "skill:cast").length, casts, String(length));
    if (!casts) assert.equal(started.length, 0);
  }
});

test("a variant can replace a skill and its price without changing a cast or another run", () => {
  const world = practice(), original = world.build;
  const variant = { cost: 5, cooldown: 3, land(w) { w.addFocus(1); } };
  world.setBuild({ ...original, entries: [{ skill: "skill1", variant }] });
  assert.equal(world.skills.table.skill1.cost, 5);
  world.update(STEP, { skill: "skill1" });
  world.setBuild(original);
  play(world, 12);
  assert.equal(world.hero.focus, 96);
  assert.equal(world.skills.table.skill1.cost, 20);
  assert.ok(world.skills.cooldowns.skill1 <= 3);
  assert.equal(practice().skills.table.skill1.cost, 20);
});

test("only the third Warden swing cleaves the whole front, and the chain expires", () => {
  const world = practice("warden", 9);
  const flank = another(world, 10, 8.5), back = another(world, 8, 7);
  world.addFocus(-100);
  play(world, 60, { attack: true });
  assert.equal(flank.hp, 100);
  play(world, 12);
  assert.ok(flank.hp < 100);
  assert.equal(back.hp, 100);
  assert.equal(world.hero.focus, 18);
  play(world, 64);
  world.update(STEP, { attackPressed: true });
  assert.equal(world.playerAttack.chain, 1);
});

test("the shield catches a wind-up and each contact once, stopping on the guardian", () => {
  const world = practice("warden", 9);
  world.enemies[0].timer = 0;
  const near = another(world, 8, 12), far = another(world, 8, 12.6);
  cast(world, "skill1");
  assert.ok(world.statuses.get("one", "stagger"));
  assert.equal(world.enemyAttacks.has("one"), false);
  play(world, 22);
  assert.equal(near.hp, 73);
  assert.equal(far.hp, 100);
  assert.equal(world.enemies[0].hp, 73);
  assert.ok(Math.abs(world.hero.z - 11.3) < 1e-8);
  const guarded = practice();
  Object.assign(guarded.hero, { x: 26, z: 23 });
  cast(guarded, "skill1", guarded.zone.boss);
  play(guarded, 25);
  assert.ok(guarded.hero.z < 26);
  assert.ok(guarded.enemyAttacks.get("gatekeeper").windup > 0);
  assert.equal(guarded.statuses.buildup.get("gatekeeper"), 30);
});

test("Earthsplitter throws both sides apart and leaves enemies outside its line alone", () => {
  const world = practice();
  const left = another(world, 7, 16), right = another(world, 9.3, 11);
  const wide = another(world, 9.5, 11), far = another(world, 8, 16.1);
  cast(world, "skill2");
  assert.ok(left.x < 6 && right.x > 10);
  assert.equal(left.hp, 55.9);
  assert.equal(wide.hp + far.hp, 200);
});

test("Last Bastion reduces damage for six seconds and answers each direct blow, never a tick", () => {
  const world = practice();
  const far = another(world, 8, 12.6);
  cast(world, "ultimate");
  const hit = (overTime) => world.hit({ attackerId: "one", targetId: "hero", amount: 10, overTime });
  hit(true);
  hit(false);
  hit(false);
  assert.equal(world.hero.hp, 65);
  assert.equal(world.areas.length, 2);
  play(world, 380);
  assert.equal(world.enemies[0].hp, 55);
  assert.equal(far.hp, 100);
  hit(false);
  assert.equal(world.hero.hp, 55);
  assert.equal(world.areas.length, 0);
});

test("Rift Step bursts at departure, not arrival, and stops short of pits", () => {
  const world = practice("arcanist", 9);
  const far = another(world, 8, 13);
  cast(world, "secondary", { x: 8, z: 24 });
  assert.equal(world.hero.z, 13);
  play(world, 29);
  assert.equal(world.enemies[0].hp, 100);
  play(world, 5);
  assert.equal(world.enemies[0].hp, 100 - world.stats.damage * 1.65);
  assert.equal(far.hp, 100);
  const pit = practice("arcanist");
  pit.floor.layers[0].data[5 * pit.floor.width + 4] = 0;
  cast(pit, "secondary");
  assert.ok(pit.hero.z < 10 && canStandInZone(pit.floor, pit.hero.x, pit.hero.z));
});

test("Rift Step cannot cut across the edge of an unsealed arena or leave a sealed one", () => {
  const world = practice("arcanist");
  const sealed = record(world, "arena:sealed");
  Object.assign(world.hero, { x: 23.5, z: 22.4 });
  world.zone.boss.timer = 20;
  const beyond = { x: 29, z: 22.4 };
  cast(world, "secondary", beyond);
  assert.ok(world.hero.x > 26 && insideArena(world.floor, world.hero));
  assert.equal(world.zone.arenaLocked, true);
  play(world, 245);
  cast(world, "secondary", beyond);
  assert.ok(insideArena(world.floor, world.hero));
  assert.equal(sealed.length, 1);
  world.statuses.apply("hero", { kind: "root", duration: 1 });
  const refused = record(world, "skill:refused");
  delete world.skills.cooldowns.secondary;
  world.update(STEP, { skill: "secondary" });
  assert.equal(refused[0].reason, "root");
});

test("an Unstable Orb goes up in full only for a basic bolt, once it has drifted clear of the hand", () => {
  for (const shot of [false, true]) {
    const world = practice("arcanist", 12.5), near = another(world, 9.5, 12.5), far = another(world, 11.5, 12.5);
    const bursts = record(world, "area:burst");
    cast(world, "skill1", { x: 8, z: 11.5 });
    play(world, 40);
    if (shot) world.update(STEP, { attackPressed: true, cursor: ahead });
    play(world, 60, { cursor: ahead });
    if (shot) {
      assert.equal(bursts.length, 1);
      assert.equal(world.projectiles.length, 0, "the bolt is spent on it");
      for (const foe of [world.enemies[0], near]) assert.equal(foe.hp, 100 - world.stats.damage * SKILLS.arcanist.skill1.charged);
      assert.ok(world.statuses.get(near.id, "stagger"));
      assert.equal(world.hero.focus, 90, "two caught in one blast give half its price back");
    } else assert.equal(bursts.length, 0);
    play(world, 100);
    assert.equal(bursts.length, 1);
    if (!shot) assert.equal(near.hp, 100 - world.stats.damage * 0.5);
    assert.equal(far.hp, 100);
  }
  const world = practice("arcanist", 16), at = (basic) => world.shoot({ team: "hero", attackerId: "hero", kind: "arcanist", x: 8, z: 8, dx: 0, dz: 1, speed: 20, range: 4, damage: 1, basic });
  cast(world, "skill1", { x: 8, z: 11 });
  at(true);
  play(world, 14);
  assert.equal(world.areas.length, 1, "too fresh");
  play(world, 40);
  at(false);
  play(world, 14);
  assert.equal(world.areas.length, 1, "only the staff's own bolts");
});

test("a bolt pointed at an orb goes to it, not to a nearer enemy beside it", () => {
  for (const [cursor, orbs] of [[{ x: 8, z: 11.5 }, 1], [{ x: 10, z: 10 }, 0]]) {
    const world = practice("arcanist", 14), near = another(world, 9.8, 10), bursts = record(world, "area:burst");
    cast(world, "skill1", { x: 8, z: 11.5 });
    play(world, 50);
    world.update(STEP, { attackPressed: true, cursor });
    play(world, 30, { cursor });
    assert.equal(bursts.length, orbs);
    assert.equal(near.hp < 100, true, orbs ? "caught in the burst" : "shot instead");
  }
});

test("a guardian on the very edge of its arena can still be shot from there", () => {
  const world = practice("arcanist"), { boss } = world.zone, edge = { x: 26, z: 26 };
  while (insideArena(world.floor, { x: 26, z: edge.z + 0.01 })) edge.z += 0.01;
  Object.assign(world.hero, edge);
  Object.assign(boss, edge, { timer: 20, speed: 0 });
  const { hp } = boss;
  play(world, 5);
  world.shoot({ team: "hero", attackerId: "hero", kind: "arcanist", ...edge, dx: 1, dz: 0, speed: 18, range: 5, damage: 1 });
  world.shoot({ team: "hero", attackerId: "hero", kind: "arcanist", ...edge, dx: 0, dz: 1, speed: 18, range: 5, damage: 1 });
  play(world, 3);
  assert.ok(boss.hp < hp - 1.5, String(hp - boss.hp));
});

test("a Pinning Shot drives a foe back, and pins it only against something solid", () => {
  for (const [z, walled] of [[9, false], [9, true]]) {
    const world = practice("ranger", z), [foe] = world.enemies, pins = record(world, "pinned");
    // Two rows on, so there is room to be pushed first.
    if (walled) for (let x = 0; x < world.floor.width; x++) world.floor.layers[0].data[6 * world.floor.width + x] = 2;
    cast(world, "skill1");
    play(world, 12);
    assert.equal(pins.length, Number(walled));
    assert.equal(world.hero.focus, walled ? 90 : 80);
    assert.ok(walled ? foe.z > 9.3 && foe.z < 11 : Math.abs(foe.z - 12) < 0.01, String(foe.z));
    assert.ok(Math.abs(foe.hp - (100 - world.stats.damage * 1.2 * (walled ? 2 : 1))) < 1e-9);
    assert.equal(Boolean(world.statuses.get(foe.id, "root")), walled);
    assert.ok(world.statuses.get(foe.id, "stagger"));
  }
});

test("a Pinning Shot leaves a guardian where it is, and counts the edge of the arena behind it", () => {
  for (const [z, pinned] of [[25, 0], [28.5, 1]]) {
    const world = practice("ranger"), { boss } = world.zone, pins = record(world, "pinned");
    Object.assign(world.hero, { x: 26, z: z - 3 });
    Object.assign(boss, { x: 26, z, timer: 20, speed: 0 });
    cast(world, "skill1", { x: 26, z: 40 });
    play(world, 12);
    assert.equal(pins.length, pinned);
    assert.equal(boss.z, z);
    assert.equal(world.statuses.speed(boss.id), 1);
    assert.equal(world.statuses.buildup.get(boss.id), 30);
  }
});

test("Hollow Star gathers a pack along its path, stops at seven metres and strikes once", () => {
  const world = practice("arcanist", 11);
  const near = another(world, 9.5, 14), far = another(world, 12, 14);
  const log = record(world, "area:burst", "impact");
  cast(world, "skill2", { x: 8, z: 22 });
  play(world, 45);
  const star = world.areas[0];
  assert.ok(star.z > 11 && star.z < 12 && star.previous.z < star.z);
  assert.equal(near.hp, 100);
  play(world, 55);
  assert.equal(star.z, 15);
  assert.ok(near.x < 9 && world.enemies[0].z > 14);
  assert.equal(log.length, 0);
  play(world, 12);
  assert.equal(log.length, 3);
  assert.equal(log[0].kind, "hollow-star");
  assert.equal(near.hp, 100 - world.stats.damage * 2.4);
  assert.ok(world.statuses.get(near.id, "stagger"));
  assert.equal(far.hp, 100);
});

test("Hollow Star follows the cursor to the seal without dragging the guardian", () => {
  const world = practice("arcanist");
  const { boss } = world.zone;
  Object.assign(world.hero, { x: 26, z: 24 });
  Object.assign(boss, { timer: 20, z: 28, speed: 0 });
  cast(world, "skill2", { x: 26, z: 31 });
  const { destination } = world.areas[0];
  assert.ok(insideArena(world.floor, destination) && destination.z > 29);
  play(world, 112);
  assert.equal(boss.z, 28);
  assert.ok(boss.hp < 100);
  assert.equal(world.statuses.buildup.get(boss.id), 32);
});

test("Starfall lets the caster leave, hits five times over time, then bursts and staggers", () => {
  const world = practice("arcanist", 16);
  const target = world.enemies[0], outside = another(world, 12, 16);
  world.runtime.health.register({ id: target.id, health: 500, maxHealth: 500 });
  const impacts = record(world, "impact");
  cast(world, "ultimate", { x: 8, z: 24 });
  assert.equal(world.areas[0].z, 16);
  play(world, 170, { move: { x: 1, z: 0 } });
  assert.ok(world.hero.x > 14);
  assert.equal(impacts.length, 5);
  assert.ok(impacts.every((hit) => hit.overTime && hit.amount === world.stats.damage * 0.9));
  assert.equal(world.statuses.buildup.size, 0);
  play(world, 13);
  assert.equal(impacts.length, 6);
  assert.equal(impacts.at(-1).overTime, false);
  assert.equal(impacts.at(-1).amount, world.stats.damage * 1.9);
  assert.ok(world.statuses.get(target.id, "stagger"));
  assert.equal(outside.hp, 100);
  assert.equal(world.areas.length, 0);
});

test("the Ranger can tap, release a partial draw, or roll out of a held shot", () => {
  const world = practice("ranger");
  const shots = record(world, "projectile:spawn");
  world.update(STEP, { attackPressed: true, cursor: ahead });
  play(world, 26);
  assert.equal(shots[0].damage, world.stats.damage);
  play(world, 29, { attack: true, cursor: ahead });
  world.update(STEP);
  assert.ok(shots[1].charge > 0 && shots[1].charge < 1);
  assert.equal(shots[1].pierce, undefined);
  play(world, 38, { attack: true, cursor: ahead });
  assert.ok(world.playerAttack.charge > 0);
  world.update(STEP, { dodge: true });
  play(world, 45);
  assert.equal(world.playerAttack.charge, 0);
  assert.equal(shots.length, 2);
});

test("Ranger target clicks draw at extended range and approach if released short", () => {
  for (const [heldFrames, landsFromStart] of [[0, false], [1, false], [12, false], [32, true], [45, true]]) {
    const world = practice("ranger", 14.5), [foe] = world.enemies;
    play(world, 1, { targetId: foe.id, holdingEnemy: heldFrames > 0 });
    if (heldFrames > 0) play(world, heldFrames - 1, { holdingEnemy: true });
    if (landsFromStart) assert.equal(world.hero.z, 8);
    play(world, 1);
    if (heldFrames === 32) {
      const [shot] = world.projectiles;
      assert.ok(shot.remaining < 8 && shot.remaining > 6.5);
    }
    play(world, 20);
    if (landsFromStart) {
      assert.ok(foe.hp < foe.maxHp);
    } else {
      assert.ok(world.hero.z > 8);
      assert.equal(foe.hp, foe.maxHp);
      play(world, 45);
      assert.ok(foe.hp < foe.maxHp);
    }
  }
  const blocked = practice("ranger", 14.5);
  wall(blocked);
  play(blocked, 1, { targetId: blocked.enemies[0].id, holdingEnemy: true });
  play(blocked, 45, { holdingEnemy: true });
  assert.equal(blocked.playerAttack.pending, 0);
  assert.equal(blocked.projectiles.length, 0);
});

test("a full draw pierces three more bodies once each, out to eight metres, for one Focus reward", () => {
  const world = practice("ranger", 9);
  world.addFocus(-100);
  const line = [world.enemies[0], ...[10, 11, 15.8, 16].map((z) => another(world, 8, z))];
  const log = record(world, "projectile:spawn", "impact");
  play(world, 39, { attack: true, cursor: ahead });
  assert.equal(log.length, 0);
  world.update(STEP, { attack: true, cursor: ahead });
  play(world, 60);
  assert.equal(log[0].range, 8);
  assert.equal(log[0].charge, 1);
  assert.equal(log.length, 5);
  assert.equal(world.hero.focus, 6);
  for (const foe of line.slice(0, 4)) assert.equal(foe.hp, 100 - world.stats.damage * 2.3);
  assert.equal(line[4].hp, 100);
});

test("an arrow that a shield stops first still earns its Focus on whoever stands behind", () => {
  const focus = [true, false].map((guarded) => {
    const world = room({ classId: "ranger" }), [foe] = world.enemies;
    Object.assign(foe, { x: 8, z: 11, timer: 99 });
    if (guarded) world.join({ ...foe, id: "wall", kind: "bulwark", x: 8, z: 9.5, speed: 0 });
    const blocks = record(world, "enemy:block");
    world.shoot({ team: "hero", attackerId: "hero", kind: "ranger", x: 8, z: 8.5, dx: 0, dz: 1, speed: 20, range: 8, damage: 5, pierce: 3, basic: true });
    play(world, 12, {});
    assert.equal(blocks.length, Number(guarded));
    assert.ok(foe.hp < 100);
    return world.hero.focus;
  });
  assert.ok(focus[0] > 0);
  assert.equal(focus[0], focus[1]);
});

test("piercing shots trace the whole step even after contact and cannot pass through a wall", () => {
  const world = practice("ranger", 8.5);
  const beyond = another(world, 8, 12);
  wall(world);
  world.shoot({ team: "hero", attackerId: "hero", kind: "ranger", dx: 0, dz: 1, x: 8, z: 8, range: 8,
    damage: 5, speed: 500, pierce: 2 });
  world.update(STEP);
  assert.equal(world.enemies[0].hp, 95);
  assert.equal(beyond.hp, 100);
  assert.equal(world.projectiles.length, 0);
});

test("Fan of Arrows lands all five at point blank, and tightens on a distant enemy only when pointed that far", () => {
  for (const [z, point, count] of [[9, 9, 5], [13, 9, 1], [13, 13, 3]]) {
    const world = practice("ranger", z);
    const shots = record(world, "projectile:spawn"), hits = record(world, "impact");
    cast(world, "secondary", { x: 8, z: point });
    play(world, 55);
    assert.equal(shots.length, 5);
    if (point === 9) assert.ok(Math.abs(shots[0].dx + 0.5) < 1e-8 && Math.abs(shots[4].dx - 0.5) < 1e-8);
    assert.equal(hits.length, count, `enemy at ${z}, pointing at ${point}`);
    assert.ok(hits.every((hit) => hit.amount === world.stats.damage * 0.6));
    assert.equal(world.hero.focus, 88);
  }
});

test("Snare flies to the selected point, roots for two seconds and amplifies follow-ups for three", () => {
  const world = practice("ranger", 16);
  const outside = another(world, 11, 16);
  cast(world, "skill2", { x: 8, z: 22 });
  assert.equal(world.areas[0].z, 16);
  play(world, 28);
  assert.equal(world.statuses.speed("one"), 1);
  play(world, 5);
  assert.equal(world.statuses.speed("one"), 0);
  assert.equal(world.statuses.incoming("one"), 1.35);
  assert.equal(world.statuses.incoming(outside.id), 1);
  world.hit({ targetId: "one", attackerId: "hero", amount: 10 });
  assert.equal(world.enemies[0].hp, 100 - 1.15 * world.stats.damage - 13.5);
  play(world, 135);
  assert.equal(world.statuses.speed("one"), 1);
  assert.equal(world.statuses.incoming("one"), 1.35);
  play(world, 60);
  assert.equal(world.statuses.incoming("one"), 1);
});

test("Snare marks a guardian without stopping it or interrupting its wind-up", () => {
  const world = practice("ranger");
  Object.assign(world.hero, { x: 26, z: 24 });
  const { boss } = world.zone;
  boss.timer = 20;
  cast(world, "skill2", boss);
  play(world, 34);
  assert.equal(world.statuses.incoming(boss.id), 1.35);
  assert.equal(world.statuses.speed(boss.id), 1);
  assert.equal(world.statuses.get(boss.id, "stagger"), undefined);
});

test("Arrow Rain holds its ground for four seconds while the Ranger moves and shoots", () => {
  const world = practice("ranger", 16);
  const hits = record(world, "impact"), shots = record(world, "projectile:spawn");
  world.runtime.health.register({ id: "one", health: 500, maxHealth: 500 });
  const outside = another(world, 12, 16);
  cast(world, "ultimate", { x: 8, z: 25 });
  play(world, 230, { move: { x: 1, z: 0 }, attack: true, aim: { x: 0, z: -1 } });
  assert.equal(world.areas[0].z, 16);
  assert.ok(world.hero.x > 20);
  assert.ok(shots.length >= 3);
  assert.equal(hits.length, 7);
  assert.ok(hits.every((hit) => hit.overTime && hit.amount === world.stats.damage * 1.05));
  play(world, 12);
  assert.equal(hits.length, 8);
  assert.equal(hits.at(-1).overTime, false);
  assert.equal(hits.at(-1).amount, world.stats.damage * 2.2);
  assert.equal(world.areas.length, 0);
  assert.equal(outside.hp, 100);
});

test("a blink and a charge stop at the edge of chests, shrines and stalls", () => {
  const cell = { x: 4, y: 6 };
  for (const kind of ["shop", "treasure", "shrine", "ambush"]) {
    const floorExtras = ["shop", "treasure"].includes(kind) ? { [kind]: cell } : { events: [{ kind, cell, id: "site" }] };
    for (const classId of ["arcanist", "warden"]) {
      const world = room({ classId, floorExtras });
      world.addFocus(100);
      cast(world, classId === "arcanist" ? "secondary" : "skill1", { x: 8, z: 16 });
      play(world, 28);
      assert.ok(world.hero.z > 10 && world.hero.z < 11, kind);
      assert.ok(canStandInZone(world.floor, world.hero.x, world.hero.z), kind);
    }
  }
});

test("a sleeping champion stays put until Hollow Star strikes, and hardens after a stagger", () => {
  const event = { kind: "champion", cell: { x: 4, y: 8 }, id: "sleeper" };
  const world = room({ classId: "arcanist", floorExtras: { events: [event] } });
  const foe = world.enemies[0];
  Object.assign(foe, { z: 16, timer: 20, asleep: true, champion: true, event: event.id, staggerLimit: 45 });
  world.addFocus(100);
  cast(world, "skill2", foe);
  play(world, 100);
  assert.ok(foe.asleep);
  assert.equal(foe.z, 16);
  play(world, 10);
  assert.equal(world.events.champion, foe);
  assert.equal(world.statuses.buildup.get(foe.id), 32);
  world.statuses.apply(foe.id, { kind: "stagger", power: 13, duration: 1 });
  assert.equal(foe.staggerLimit, 56.25);
});

test("a rising enemy can be struck by Snare before it can act", () => {
  const world = practice("ranger");
  const foe = world.enemies[0];
  Object.assign(foe, { rise: 1.2, timer: 0 });
  cast(world, "skill2");
  play(world, 34);
  assert.ok(foe.hp < 100 && foe.rise > 0);
  assert.ok(world.statuses.get(foe.id, "mark"));
  assert.equal(world.enemyAttacks.size, 0);
});

test("partial stagger fades after a lull and an elite needs two bashes", () => {
  const world = practice();
  world.enemies[0].elite = true;
  const heavy = () => world.statuses.apply("one", { kind: "stagger", power: 30, duration: 1 });
  assert.equal(heavy(), false);
  play(world, 120);
  assert.equal(world.statuses.buildup.get("one"), 30);
  play(world, 190);
  assert.equal(world.statuses.buildup.has("one"), false);
  assert.equal(heavy(), false);
  assert.equal(heavy(), true);
  assert.equal(heavy(), false);
});

test("a wound gives the guardian two seconds of resistance, then damage and stagger recover", () => {
  const world = practice();
  const { boss } = world.zone;
  Object.assign(world.hero, { x: 26, z: 24 });
  boss.timer = 20;
  world.update(STEP);
  world.hit({ targetId: "hero", attackerId: boss.id, amount: 10 });
  const heavy = () => world.hit({ attackerId: "hero", targetId: boss.id, amount: 20,
    statuses: [{ kind: "stagger", power: 30, duration: 0.6 }] });
  heavy();
  assert.equal(boss.hp, 92);
  assert.equal(world.statuses.buildup.get(boss.id), 6);
  play(world, 128);
  heavy();
  assert.equal(boss.hp, 72);
  assert.equal(world.statuses.buildup.get(boss.id), 36);
});

test("an early Ranger release keeps approaching the clicked foe even with another in range", () => {
  const world = practice("ranger", 15), [foe] = world.enemies;
  another(world, 8, 11);
  play(world, 1, { targetId: foe.id, holdingEnemy: true });
  play(world, 11, { holdingEnemy: true });
  play(world, 20);
  assert.ok(world.hero.z > 8);
  assert.equal(world.controls.targetId, foe.id);
});

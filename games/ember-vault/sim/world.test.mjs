import test from "node:test";
import assert from "node:assert/strict";
import { ENEMY_ATTACKS } from "../attacks.mjs";
import { room, play, record } from "./fixtures.mjs";
import { STEP } from "./world.mjs";

test("a kind dispatches its named movement with per-actor memory and the injected generator", () => {
  const kinds = { ...ENEMY_ATTACKS, scout: { behaviour: "strafe", attacks: [], rest: 1 } };
  const behaviours = {
    strafe({ world, enemy, dt, state, speed }) {
      state.side ??= world.rng.pick([-1, 1]);
      world.move(enemy, state.side * speed * dt, 0);
    },
  };
  const world = room({ kinds, behaviours });
  const [enemy] = world.enemies;
  enemy.kind = "scout";
  play(world, 30);
  assert.ok(Math.abs(Math.abs(enemy.x - 8) - 1) < 1e-10);
  assert.equal(enemy.z, 12);
  assert.equal(enemy.side, undefined);
  const chase = room();
  play(chase, 30);
  assert.ok(chase.enemies[0].z < 12);
  assert.equal(chase.enemies[0].waypoint, undefined);
});

test("dodge cancels an unlanded attack, consumes a buffered press after the roll and freezes on impact", () => {
  const world = room();
  const events = record(world, "attack:start", "dodge:start", "impact");
  world.enemies[0].z = 13;
  world.update(STEP, { attackPressed: true });
  assert.ok(world.playerAttack.pending > 0);
  world.update(STEP, { dodge: true });
  assert.equal(world.playerAttack.pending, 0);
  world.update(STEP, { attackPressed: true });
  play(world, 17);
  assert.equal(world.playerAttack.pending, 0);
  play(world, 1);
  assert.ok(world.playerAttack.pending > 0);
  while (world.playerAttack.pending > 0) world.update(STEP);
  assert.equal(events.at(-1).event, "impact");
  assert.equal(events.at(-1).targetId, "one");
  const time = world.time;
  assert.equal(world.update(STEP), "held");
  assert.equal(world.time, time);
});

test("enemy projectiles travel toward the hero, announce flight and hit, and ignore allies", () => {
  const world = room();
  const events = record(world, "projectile:spawn", "projectile:hostile", "projectile:move", "impact");
  world.shoot({ team: "enemy", attackerId: "one", kind: "arrow", x: 8, z: 14, dx: 0, dz: -1, speed: 24, range: 8, damage: 7 });
  play(world, 5);
  assert.equal(world.hero.hp, 80);
  play(world, 10);
  assert.equal(world.hero.hp, 73);
  assert.equal(world.enemies[0].hp, 100);
  assert.equal(world.projectiles.length, 0);
  assert.equal(events[0].team, "enemy");
  assert.equal(events[1].event, "projectile:hostile");
  assert.equal(events[2].event, "projectile:move");
  assert.equal(events.at(-1).projectileKind, "arrow");
  assert.equal(events.at(-1).attackerId, "one");
});

test("the first wall or invulnerable dodge consumes a hostile shot, even at high speed", () => {
  const shot = { team: "enemy", attackerId: "one", kind: "arrow", attack: "shoot", x: 8, z: 12,
    dx: 0, dz: -1, speed: 600, range: 10, damage: 7 };
  for (const wall of [true, false]) {
    const world = room();
    const events = record(world, "dodge:evade", "impact");
    if (wall) world.floor.layers[0].data[5 * world.floor.width + 4] = 2;
    world.shoot(shot);
    world.update(STEP, { dodge: !wall });
    assert.equal(world.hero.hp, 80);
    assert.deepEqual(events, wall ? [] : [{ event: "dodge:evade", attackerId: "one", attack: "shoot" }]);
    assert.equal(world.projectiles.length, 0);
  }
});

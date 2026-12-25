import test from "node:test";
import assert from "node:assert/strict";
import { advancePlayerAttack, advanceProjectile, canStandInZone, createHitStop, enemyCanHit,
  ENEMY_WINDUP, knockback, PLAYER_IMPACT_DELAY, startPlayerAttack, updateEnemyAttack } from "./combat.mjs";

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

test("enemy windups precede impact, allow escape and maintain a one-second cycle", () => {
  const zone = zoneWithWall();
  const state = { cooldown: 0, windup: 0 };
  assert.equal(updateEnemyAttack(state, 0.01, true), "start");
  assert.equal(updateEnemyAttack(state, ENEMY_WINDUP - 0.01, false), null);
  assert.equal(updateEnemyAttack(state, 0.011, false), "impact");
  assert.equal(enemyCanHit(zone, { x: 8, z: 8 }, { x: 9.5, z: 8 }), false);
  assert.equal(enemyCanHit(zone, { x: 8, z: 8 }, { x: 9, z: 8 }), true);
  assert.equal(updateEnemyAttack(state, 0.5, true), null);
  assert.equal(updateEnemyAttack(state, 0.2, true), "start");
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

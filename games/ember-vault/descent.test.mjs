import test from "node:test";
import assert from "node:assert/strict";
import { CLASSES } from "./data.mjs";
import { createSession } from "./session.mjs";
import { STEP } from "./sim/world.mjs";
import { playRun } from "./tools/runs.mjs";
import { worldAt } from "./zone.mjs";

function intentFor(world) {
  const { hero, zone, enemies, enemyAttacks, controls, floor } = world;
  const distance = (e) => Math.hypot(e.x - hero.x, e.z - hero.z);
  const target = enemies.filter((e) => e.hp > 0 && (!e.boss || zone.arenaLocked))
    .sort((a, b) => distance(a) - distance(b))[0];
  const portal = worldAt(floor.arena.center);
  if (zone.bossDefeated) return { portal: true, walkTo: controls.path.length ? null : portal };
  const danger = [...enemyAttacks.values()].some((a) => a.windup > 0 && a.windup < 0.16);
  const close = target && distance(target) < 4;
  return { cursor: target ?? portal, attack: true, dodge: danger, holdGround: close,
    walkTo: !close && !controls.path.length ? (zone.arenaLocked ? zone.boss : portal) : null };
}

test("a scripted player reaches the arena, defeats the guardian and resumes beyond the portal", () => {
  const session = createSession();
  const events = [];
  session.bus.on("vault:arena:sealed", () => events.push("sealed"));
  session.bus.on("vault:enemy:death", ({ id }) => { if (id === "gatekeeper") events.push("defeated"); });
  session.bus.on("vault:portal", () => events.push("portal"));
  session.start({ classId: "arcanist", seed: "check-72" });
  const first = session.world;
  assert.equal(first.hero.focus, 0);
  for (let frame = 0; frame < 120 * 60 && session.active && session.world === first; frame++) {
    session.update(STEP, intentFor(first));
  }
  assert.deepEqual(events, ["sealed", "defeated", "portal"]);
  assert.equal(first.zone.boss.hp, 0);
  assert.ok(first.hero.hp > 0 && first.hero.focus > 0);
  assert.equal(session.state.floor, 2);
  assert.equal(session.world.hero.focus, first.hero.focus);
  session.restore();
  assert.equal(session.state.status, "active");
  assert.equal(session.state.floor, 2);
  assert.equal(session.world.hero.focus, first.hero.focus);
  assert.equal(session.world.hero.gold, first.hero.gold);
  assert.ok(session.meta.isUnlocked("item:fang"));
  assert.ok(session.meta.isUnlocked("subclass:arcanist"));
});

test("a hero who walks along a wall is not held by a corner the straight way only just touches", () => {
  const goal = { x: 52, z: 64 };
  for (const intent of [(step) => ({ walkTo: step ? null : goal }), () => ({ follow: true, cursor: goal })]) {
    const session = createSession();
    session.start({ classId: "warden", seed: "run-44", floor: 3 });
    const { hero, enemies } = session.world;
    for (const enemy of enemies) if (!enemy.boss) enemy.hp = 0;
    Object.assign(hero, { x: 82.0384438838292, z: 65.59953821578704 });
    for (let step = 0; step < 12 / STEP; step++) session.update(STEP, intent(step));
    assert.ok(Math.hypot(hero.x - goal.x, hero.z - goal.z) < 1, `${hero.x}, ${hero.z}`);
  }
});

test("a simulated player gets through whole runs, and one who reads the blows gets further", () => {
  for (const { id } of CLASSES) {
    const [careless, careful] = [0.3, 1].map((care) => playRun({ classId: id, seed: "check", care }));
    assert.ok(!careless.stuck && !careful.stuck, id);
    assert.ok(careful.floor > careless.floor, `${id}: floor ${careless.floor} and ${careful.floor}`);
  }
});

import { insideArena, worldAt } from "../zone.mjs";
import { aimDirection, selectAimedTarget } from "../aim.mjs";
import { advanceDodge, advancePlayerAttack, cancelPlayerAttack, DODGE, isDodging, moveFar,
  requestDodge, startDodge, startPlayerAttack } from "../combat.mjs";
import { sealArena, travelHero } from "./skills/targeting.mjs";

export function createControlState() {
  return { path: [], targetId: null, routeTimer: 0, bufferedAttack: false, bufferedSkill: null };
}

function targetInReach({ floor, hero, aim, enemies, stats, zone }, candidates = enemies) {
  const targets = zone.arenaLocked ? candidates.filter((enemy) => insideArena(floor, enemy)) : candidates;
  return selectAimedTarget(floor, hero, aim, targets, stats.range, zone.arenaLocked);
}

function aimAndRoute(world, dt, intent) {
  const { controls, hero, navigation } = world;
  if (intent.targetId) {
    const target = world.actors.get(intent.targetId);
    if (target?.hp > 0) {
      controls.targetId = intent.targetId;
      controls.path = navigation.routeTo(target);
    }
  } else if (intent.walkTo) {
    controls.targetId = null;
    controls.path = navigation.walkToward(intent.walkTo);
  }
  if (intent.holdGround) { controls.path = []; controls.targetId = null; }
  const enemy = world.actors.get(controls.targetId);
  if (controls.targetId && !(enemy?.hp > 0)) { controls.path = []; controls.targetId = null; }
  controls.routeTimer -= dt;
  if (intent.follow && !intent.holdGround && intent.cursor && controls.routeTimer <= 0) {
    controls.routeTimer = 0.1;
    controls.path = navigation.walkToward(intent.cursor);
  }
  if (controls.targetId) {
    world.aim = aimDirection(hero, enemy, world.aim);
    if (controls.path.length && targetInReach(world, [enemy])) controls.path = [];
  }
}

/** A straight way can graze a corner that a single step cannot pass. Back to the middle of the cell, and round it. */
function goRound({ controls, hero, navigation, velocity }) {
  const goal = controls.path.at(-1), middle = worldAt(navigation.cellOf(hero)), way = navigation.routeTo(goal);
  if (!way.length || Math.hypot(middle.x - hero.x, middle.z - hero.z) < 0.05) { controls.path = []; return; }
  controls.path = [middle, ...way];
  controls.routeTimer = 0.5;
  velocity.x = velocity.z = 0;
}

function moveHero(world, dt, intent, toCursor) {
  const { controls, hero, velocity, dodge, zone, stats, move } = world;
  let { x: dx, z: dz } = intent.move ?? { x: 0, z: 0 };
  const speed = stats.speed * world.statuses.speed("hero");
  if (intent.dodge && speed > 0) requestDodge(dodge);
  if (speed > 0 && world.skills.canDodge() && startDodge(dodge, dx || dz ? { x: dx, z: dz } : toCursor)) {
    world.skills.cancel("dodge");
    world.skills.dash = null;
    // An unlanded blow gives back its cooldown. A landed one only loses its follow-through.
    cancelPlayerAttack(world.playerAttack);
    controls.path = [];
    if (!intent.holdingEnemy) controls.targetId = null;
    world.bus.emit("vault:dodge:start", { x: hero.x, z: hero.z, dx: dodge.dx, dz: dodge.dz, duration: DODGE.duration });
  }
  const dodging = isDodging(dodge);
  if (dx || dz) { controls.path = []; controls.targetId = null; }
  else if (controls.path.length) {
    const target = controls.path[0];
    const distance = Math.hypot(target.x - hero.x, target.z - hero.z);
    if (distance < 0.15) controls.path.shift();
    else { dx = (target.x - hero.x) / distance; dz = (target.z - hero.z) / distance; }
  }
  const response = 1 - Math.exp(-12 * dt);
  velocity.x += (dx * speed - velocity.x) * response;
  velocity.z += (dz * speed - velocity.z) * response;
  const rolled = advanceDodge(dodge, dt);
  const dash = world.skills.dash;
  if (!speed) {
    world.skills.dash = null;
    velocity.x = velocity.z = 0;
  } else if (dash) {
    world.aim = dash.aim;
    const step = Math.min(dash.remaining, dash.speed * dt);
    travelHero(world, dash.aim, step);
    dash.remaining -= step;
    if (dash.remaining <= 1e-9) dash.remaining = 0;
  } else if (dodging) {
    velocity.x = dodge.dx * speed;
    velocity.z = dodge.dz * speed;
    moveFar(hero, { x: dodge.dx, z: dodge.dz }, rolled, move, zone.arenaLocked);
  } else {
    let stepX = velocity.x * dt, stepZ = velocity.z * dt;
    if (controls.path.length) {
      const distance = Math.hypot(controls.path[0].x - hero.x, controls.path[0].z - hero.z);
      const step = Math.hypot(stepX, stepZ);
      if (step > distance && step > 0) { stepX *= distance / step; stepZ *= distance / step; }
    }
    const { x, z } = hero;
    move(hero, stepX, stepZ, zone.arenaLocked);
    if (controls.path.length && (stepX || stepZ) && hero.x === x && hero.z === z) goRound(world);
  }
  sealArena(world);
}

export function updateHero(world, dt, intent) {
  const { controls, hero, playerAttack } = world;
  if (intent.aim) world.aim = aimDirection({ x: 0, z: 0 }, intent.aim, world.aim);
  else if (intent.cursor) world.aim = aimDirection(hero, intent.cursor, world.aim);
  const toCursor = world.aim;
  aimAndRoute(world, dt, intent);
  moveHero(world, dt, intent, toCursor);
  const held = (intent.attack || intent.holdingEnemy) && !intent.skill && !controls.bufferedSkill;
  if (advancePlayerAttack(playerAttack, dt, held)) {
    world.skills.table.basic.land(world, { target: targetInReach(world), charge: playerAttack.charge });
    if (playerAttack.draw) playerAttack.charge = playerAttack.elapsed = 0;
  }
  world.skills.advance(dt);
  if (intent.skill) controls.bufferedSkill = { slot: intent.skill, aim: toCursor,
    cursor: intent.cursor && { x: intent.cursor.x, z: intent.cursor.z } };
  if (world.statuses.get("hero", "stagger")) return;
  controls.bufferedAttack ||= Boolean(intent.attackPressed);
  if (world.skills.casting || world.skills.dash || isDodging(world.dodge)) return;
  const queued = controls.bufferedSkill;
  if (queued && (!playerAttack.pending || world.skills.table[queued.slot]?.cancelBasic)) {
    controls.bufferedSkill = null;
    if (world.skills.cast(queued.slot, queued)) return;
  }
  if ((intent.attack || controls.bufferedAttack || controls.targetId) && playerAttack.cooldown <= 0) {
    if (!controls.targetId || targetInReach(world)) {
      startPlayerAttack(playerAttack, world.skills.table.basic.draw);
      controls.bufferedAttack = false;
      world.skills.table.basic.start?.(world);
      world.bus.emit("vault:attack:start", { attackerId: "hero", classId: world.data.classId, chain: playerAttack.chain });
    } else if (!controls.path.length) controls.path = world.navigation.routeTo(world.actors.get(controls.targetId));
  }
}

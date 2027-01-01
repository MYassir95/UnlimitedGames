import { insideArena, worldAt } from "../zone.mjs";
import { aimDirection, selectAimedTarget } from "../aim.mjs";
import { advanceDodge, advancePlayerAttack, cancelPlayerAttack, DODGE, isDodging, moveFar,
  requestDodge, startDodge, startPlayerAttack } from "../combat.mjs";
import { aimedOrb } from "./areas.mjs";
import { inTimedWindow, lowerShield, mayStrike, updateShield } from "./shield.mjs";
import { sealArena, travelHero } from "./skills/targeting.mjs";

/** How long a press waits for its turn, and how much cooldown it may wait out, in seconds. */
export const BUFFER = { life: 0.5, cooldown: 0.3 };

export function createControlState() {
  return { path: [], targetId: null, asked: false, routeTimer: 0, bufferedAttack: false, attackUntil: 0, bufferedSkill: null };
}

function targetInReach({ floor, hero, aim, enemies, stats, zone }, candidates = enemies, extraRange = 0) {
  const targets = zone.arenaLocked ? candidates.filter((enemy) => insideArena(floor, enemy)) : candidates;
  return selectAimedTarget(floor, hero, aim, targets, stats.range + extraRange, zone.arenaLocked);
}

function aimAndRoute(world, dt, intent, extraRange) {
  const { controls, hero, navigation } = world;
  if (intent.targetId) {
    const target = world.actors.get(intent.targetId);
    if (target?.hp > 0) {
      controls.targetId = intent.targetId;
      controls.asked = true;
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
  // Behind the shield the hero looks where the player points, not at whoever was clicked.
  if (controls.targetId) {
    if (!world.shield?.raised) world.aim = aimDirection(hero, enemy, world.aim);
    if (controls.path.length && targetInReach(world, [enemy], extraRange)) controls.path = [];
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
  const speed = stats.speed * world.statuses.speed("hero"), pace = world.shield?.raised ? speed * stats.blockSpeed : speed;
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
  velocity.x += (dx * pace - velocity.x) * response;
  velocity.z += (dz * pace - velocity.z) * response;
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

/** After moving, so that a dodge that starts now already takes the shield down. */
function holdShield(world, dt, intent) {
  const { shield, stats, skills, playerAttack } = world;
  if (!shield) return;
  // Who keeps striking keeps the shield down, and it only comes back up by itself when the swing is over.
  const swinging = intent.attack || playerAttack.pending > 0 || playerAttack.cooldown > 0;
  const busy = isDodging(world.dodge) || Boolean(skills.casting || skills.dash || world.statuses.get("hero", "stagger"));
  if (!updateShield(shield, dt, { pressed: intent.blockPressed, held: intent.block, busy, swinging }, stats)) return;
  cancelPlayerAttack(playerAttack);
  world.bus.emit("vault:shield:raise", { timed: inTimedWindow(shield, stats), x: world.hero.x, z: world.hero.z });
}

export function updateHero(world, dt, intent) {
  const { controls, hero, playerAttack } = world;
  if (intent.aim) world.aim = aimDirection({ x: 0, z: 0 }, intent.aim, world.aim);
  else if (intent.cursor) world.aim = aimDirection(hero, intent.cursor, world.aim);
  const toCursor = world.aim;
  const { x, z } = hero;
  const basic = world.skills.table.basic, drawRange = basic.drawRange ?? 0;
  const extraRange = intent.holdingEnemy ? drawRange : 0;
  aimAndRoute(world, dt, intent, extraRange);
  moveHero(world, dt, intent, toCursor);
  /** How fast the hero really got anywhere in this step, in metres a second. */
  world.pace = Math.hypot(hero.x - x, hero.z - z) / dt;
  holdShield(world, dt, intent);
  const held = (intent.attack || intent.holdingEnemy) && !intent.skill && !controls.bufferedSkill;
  if (advancePlayerAttack(playerAttack, dt, held)) {
    const { charge } = playerAttack, range = drawRange ? drawRange * charge : 0;
    const clicked = world.actors.get(controls.targetId);
    const target = drawRange && clicked ? targetInReach(world, [clicked], range) : targetInReach(world, undefined, range);
    if (drawRange && clicked && !target) {
      // Releasing too early behaves like a tap from outside range: approach the clicked enemy.
      playerAttack.cooldown = 0;
    } else basic.land(world, { target: aimedOrb(world, toCursor) ?? target, charge });
    if (playerAttack.draw) playerAttack.charge = playerAttack.elapsed = 0;
  }
  world.skills.advance(dt);
  if (intent.skill) controls.bufferedSkill = { slot: intent.skill, aim: toCursor,
    cursor: intent.cursor && { x: intent.cursor.x, z: intent.cursor.z }, until: world.time + BUFFER.life };
  else if (controls.bufferedSkill?.until < world.time) controls.bufferedSkill = null;
  if (intent.attackPressed) controls.attackUntil = world.time + BUFFER.life;
  else if (controls.attackUntil < world.time) controls.bufferedAttack = false;
  if (world.statuses.get("hero", "stagger")) return;
  controls.bufferedAttack ||= Boolean(intent.attackPressed);
  if (world.skills.casting || world.skills.dash || isDodging(world.dodge) || !mayStrike(world.shield, world.stats)) return;
  const queued = controls.bufferedSkill;
  if (queued && world.skills.cooldowns[queued.slot] <= BUFFER.cooldown) return;
  if (queued && (!playerAttack.pending || world.skills.table[queued.slot]?.cancelBasic)) {
    controls.bufferedSkill = null;
    if (world.skills.cast(queued.slot, queued)) { lowerShield(world.shield); return; }
  }
  // Whoever holds the shield strikes nobody by themselves: the player has to ask for it, and each click asks once.
  const goesOn = controls.targetId && (controls.asked || !(world.shield && (intent.block || world.shield.raised)));
  if ((intent.attack || controls.bufferedAttack || goesOn) && playerAttack.cooldown <= 0) {
    const clicked = world.actors.get(controls.targetId);
    if (!controls.targetId || targetInReach(world, drawRange ? [clicked] : undefined, extraRange)) {
      lowerShield(world.shield);
      startPlayerAttack(playerAttack, basic.draw);
      controls.bufferedAttack = controls.asked = false;
      basic.start?.(world);
      world.bus.emit("vault:attack:start", { attackerId: "hero", classId: world.data.classId, chain: playerAttack.chain });
    } else if (!controls.path.length) controls.path = world.navigation.routeTo(world.actors.get(controls.targetId));
  }
}

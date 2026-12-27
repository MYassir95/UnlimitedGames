import { aimDirection, selectAimedTarget } from "../aim.mjs";
import { advanceDodge, advancePlayerAttack, cancelPlayerAttack, DODGE, isDodging, moveFar,
  requestDodge, startDodge, startPlayerAttack } from "../combat.mjs";
import { insideArena } from "../zone.mjs";

export function createControlState() {
  return { path: [], targetId: null, routeTimer: 0, bufferedAttack: false };
}

function targetInReach({ floor, hero, aim, enemies, stats, zone }, candidates = enemies) {
  return selectAimedTarget(floor, hero, aim, candidates, stats.range, zone.arenaLocked);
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

function moveHero(world, dt, intent, toCursor) {
  const { controls, hero, velocity, dodge, zone, stats, move } = world;
  let { x: dx, z: dz } = intent.move ?? { x: 0, z: 0 };
  const speed = stats.speed * world.statuses.speed("hero");
  if (intent.dodge && speed > 0) requestDodge(dodge);
  if (speed > 0 && startDodge(dodge, dx || dz ? { x: dx, z: dz } : toCursor)) {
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
  if (!speed) {
    velocity.x = velocity.z = 0;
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
    move(hero, stepX, stepZ, zone.arenaLocked);
  }
  if (!zone.bossDefeated && !zone.arenaLocked && insideArena(world.floor, hero)) {
    zone.arenaLocked = true;
    controls.path = [];
    controls.routeTimer = 0;
    world.bus.emit("vault:arena:sealed", { floor: world.floor.floor });
  }
}

function landBasic(world) {
  const { hero, stats, aim, data } = world;
  const target = targetInReach(world);
  if (data.classId === "warden") {
    if (target) world.hit({ targetId: target.id, attackerId: "hero", amount: stats.damage, direction: { ...aim } });
  } else {
    const direction = target ? aimDirection(hero, target, aim) : aim;
    world.shoot({ team: "hero", attackerId: "hero", kind: data.classId, x: hero.x, z: hero.z, dx: direction.x, dz: direction.z,
      speed: 18, range: stats.range, damage: stats.damage });
  }
}

export function updateHero(world, dt, intent) {
  const { controls, hero, playerAttack } = world;
  if (intent.aim) world.aim = aimDirection({ x: 0, z: 0 }, intent.aim, world.aim);
  else if (intent.cursor) world.aim = aimDirection(hero, intent.cursor, world.aim);
  const toCursor = world.aim;
  aimAndRoute(world, dt, intent);
  moveHero(world, dt, intent, toCursor);
  if (advancePlayerAttack(playerAttack, dt)) landBasic(world);
  if (world.statuses.get("hero", "stagger")) return;
  controls.bufferedAttack ||= Boolean(intent.attackPressed);
  if (!isDodging(world.dodge) && (intent.attack || controls.bufferedAttack || controls.targetId) && playerAttack.cooldown <= 0) {
    if (!controls.targetId || targetInReach(world)) {
      startPlayerAttack(playerAttack);
      controls.bufferedAttack = false;
      world.bus.emit("vault:attack:start", { attackerId: "hero", classId: world.data.classId });
    } else if (!controls.path.length) controls.path = world.navigation.routeTo(world.actors.get(controls.targetId));
  }
}

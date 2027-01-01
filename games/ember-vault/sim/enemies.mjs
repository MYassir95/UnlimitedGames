import { aimDirection } from "../aim.mjs";
import { AFTERBURN, packKind, secondPhase } from "../attacks.mjs";
import { areaHits, createEnemyAttack, DODGE, isAttacking, leapStep, moveFar, nextAttackIndex, RISE, updateEnemyAttack } from "../combat.mjs";
import { insideArena } from "../zone.mjs";
import { openLane, stepEnemy } from "./behaviours.mjs";
import { exposeEnemy, isOpen } from "./shield.mjs";

const STRENGTH = {
  archer: { hp: 0.8, speed: 1.65 },
  acolyte: { hp: 0.65, speed: 1.15 },
  bulwark: { hp: 1.25, speed: 0.8 },
  stalker: { hp: 0.9, speed: 2.6 },
  bearer: { hp: 0.75, speed: 1.1 },
  elite: { hp: 1.6, damage: 1.3, xp: 20 },
  champion: { hp: 5, damage: 1.5, xp: 40 },
};

/** Metres a charge must fall short of its length to count as running into something. */
const CRASH = 1.2;

export const AFFIXES = ["swift", "warded", "burning", "leeching", "gravebound"];

/** A gravebound leader calls back whoever falls this near to it, once each, with this share of its health. */
export const GRAVEBOUND = { radius: 7, health: 0.4, after: 0.7 };
const CHAMPION_AFFIX = ["swift", "warded", "leeching"];

const ELITES = ["Gate Sergeant", "Court Knight", "Vault Keeper"];

export function nameElite(enemy, level, rolled) {
  enemy.affix ??= enemy.champion ? CHAMPION_AFFIX[level - 1] : rolled;
  const title = enemy.affix[0].toUpperCase() + enemy.affix.slice(1);
  if (!enemy.name?.includes(title)) enemy.name = enemy.champion ? `${enemy.name} · ${title}` : `${title} ${ELITES[level - 1]}`;
}

/** How much stronger than usual a build makes its enemies. */
export function enemyPower({ enemyMultiplier, enemyHealth, enemyDamage, enemySpeed, guardianPower }, guardian = false) {
  const all = enemyMultiplier + (guardian ? guardianPower : 0);
  return { health: all + enemyHealth, damage: all + enemyDamage, speed: 1 + enemySpeed };
}

/** The one place an enemy's strength comes from, wherever it appears. */
export function createEnemy({ id, elite = false, kind = packKind(id, elite), point, level, power = { health: 1, damage: 1, speed: 1 }, champion = false }) {
  const scale = STRENGTH[champion ? "champion" : kind] ?? {};
  const hp = (25 + level * 8) * power.health * ((scale.hp ?? 1) + (champion ? level : 0));
  return { id, kind, x: point.x, z: point.z, hp, maxHp: hp,
    damage: (5 + level * 2) * power.damage * (scale.damage ?? 1), speed: (1.15 + level * 0.1) * power.speed * (scale.speed ?? 1),
    xp: scale.xp ?? 12, timer: 0.8, elite, ...(champion && { champion, staggerLimit: 45 }) };
}

/**
 * The shield is tied to the same facing as the figure. Heavy blows still build stagger through a block. What rains
 * down, burns or bursts under or behind it gets past, and so does what an item adds to a blow.
 */
export function enemyBlocks(world, enemy, { direction, statuses, status, overTime, depth, from = world.hero }) {
  if (status || overTime || depth || enemy.rise > 0 || world.statuses.get(enemy.id, "stagger")) return false;
  const state = world.enemyAttacks.get(enemy.id), face = state?.area;
  if (isOpen(state)) return false;
  const ward = enemy.affix === "warded" && state?.windup > 0 && !state.broken;
  if (!ward && enemy.kind !== "bulwark") return false;
  const yaw = face ? Math.atan2(face.dx, face.dz) : state?.yaw ?? Math.atan2(world.hero.x - enemy.x, world.hero.z - enemy.z);
  const x = Math.sin(yaw), z = Math.cos(yaw);
  const near = (a, b) => Math.hypot(a.x - b.x, a.z - b.z) < 0.9;
  if (!ward && !direction && !near(from, world.hero) && near(from, enemy)) return false;
  const incoming = direction ?? aimDirection(from, enemy, { x: -x, z: -z });
  if (!ward && x * incoming.x + z * incoming.z > -0.5) return false;
  if (ward) state.broken = true;
  for (const effect of statuses ?? []) if (effect.kind === "stagger") world.statuses.apply(enemy.id, effect);
  world.hitStop.impact();
  world.bus.emit("vault:enemy:block", { id: enemy.id, ward, x: enemy.x + x * 0.55, z: enemy.z + z * 0.55, dx: x, dz: z });
  return true;
}

/** Ordinary enemies climb out again while their leader stands: strike it first, or fight them away from it. */
export function callBack(world, fallen) {
  if (fallen.boss || fallen.elite || fallen.returned || fallen.kind === "bearer") return;
  const near = (enemy) => Math.hypot(enemy.x - fallen.x, enemy.z - fallen.z) < GRAVEBOUND.radius;
  if (!world.enemies.some((enemy) => enemy.affix === "gravebound" && enemy.hp > 0 && !enemy.asleep && near(enemy))) return;
  const { id, kind, x, z, damage, speed, event, wave } = fallen, hp = fallen.maxHp * GRAVEBOUND.health;
  world.join({ id: `${id}-again`, kind, x, z, hp, maxHp: hp, damage, speed, xp: 0, elite: false, returned: true,
    rise: RISE + GRAVEBOUND.after, timer: 0.5, ...(event && { event, wave }) });
}

/** A loose arrow or a lit basket keeps its warning even if the owner falls. */
export function leaveAttack(world, enemy) {
  const { enemyAttacks, kinds, fuses } = world, state = enemyAttacks.get(enemy.id);
  // Whoever stands open stays open, also when it is staggered on top.
  if (isOpen(state) && enemy.hp > 0) return;
  enemyAttacks.delete(enemy.id);
  const burst = enemy.hp <= 0 && enemy.kind === "bearer" && !state?.spent;
  if (state?.windup > 0 && (state.loosed || burst)) {
    state.detached = enemy.id;
    enemyAttacks.set(`loose:${enemy.id}`, state);
  } else if (burst) {
    fuses.push({ enemy, attack: kinds.bearer.attacks[0], x: enemy.x, z: enemy.z });
  }
}

function fire(world, enemy, { attack, area }) {
  const { projectile } = attack;
  const { x, z, dx, dz } = area;
  const start = projectile.flight ? 0.6 : 0;
  world.shoot({ speed: 0, ...projectile, team: "enemy", attackerId: enemy.id, attack: attack.id,
    x: x + dx * start, z: z + dz * start, dx, dz, damage: enemy.damage * attack.damage,
    ...(projectile.flight && { lane: { ...area }, range: projectile.range - start }) });
}

/** Whether something solid stopped a charge well short of where it was going. */
function crashed(world, enemy, { attack, area, fromX, fromZ }) {
  if (!attack.crash || world.statuses.get(enemy.id, "root")) return false;
  if (attack.leap - Math.hypot(enemy.x - fromX, enemy.z - fromZ) < CRASH) return false;
  world.bus.emit("vault:pinned", { id: enemy.id, x: enemy.x, z: enemy.z, dx: area.dx, dz: area.dz, crash: true });
  return true;
}

function strike(world, enemy, state) {
  const { attack, area } = state;
  world.lastBlow = world.time;
  world.bus.emit("vault:attack:strike", { attackerId: enemy.id, attack: attack.id, boss: Boolean(enemy.boss), area: { ...area } });
  if (attack.projectile) {
    if (!state.loosed) fire(world, enemy, state);
    return;
  }
  const amount = enemy.damage * attack.damage;
  if (enemy.affix === "burning" && attack !== AFTERBURN) {
    world.fuses.push({ enemy, attack: AFTERBURN, x: world.hero.x, z: world.hero.z });
  }
  if (attack.echo && !state.detached) world.fuses.push({ enemy, attack, x: area.x, z: area.z });
  if (areaHits(world.floor, area, world.hero)) {
    const before = world.hero.hp;
    const hit = world.hit({ targetId: "hero", attackerId: enemy.id, attack: attack.id, amount,
      blockable: { from: [{ x: area.x, z: area.z }, { x: enemy.x, z: enemy.z }], shape: attack.shape } });
    if (hit || world.hero.hp < before) state.clean = false;
    if (enemy.affix === "leeching" && enemy.hp > 0 && world.hero.hp < before) {
      const weak = enemy.hp;
      world.runtime.health.heal(enemy.id, before - world.hero.hp, "leeching");
      const healed = enemy.hp - weak;
      if (healed > 0) world.bus.emit("vault:enemy:heal", { id: enemy.id, amount: healed, x: enemy.x, z: enemy.z });
    }
    if (hit && attack.shove) moveFar(world.hero, { x: area.dx, z: area.dz }, attack.shove, world.move, world.zone.arenaLocked);
  }
  const open = state.attack && state.clean && !state.detached && enemy.hp > 0 ? (crashed(world, enemy, state) ? attack.crash : attack.overreach) : 0;
  if (open) exposeEnemy(world, enemy, state, open);
  if (attack.friendlyFire) {
    state.spent = true;
    for (const other of world.enemies) {
      if (other !== enemy && other.hp > 0 && areaHits(world.floor, area, other)) {
        world.hit({ targetId: other.id, attackerId: enemy.id, attack: attack.id, amount: amount * attack.friendlyFire });
      }
    }
    if (enemy.hp > 0) world.hit({ targetId: enemy.id, attackerId: enemy.id, attack: attack.id, amount: enemy.hp });
  }
}

function announce(world, enemy, state) {
  delete state.waypoint;
  delete state.waiting;
  state.loosed = false;
  state.broken = false;
  state.retreat = 0.9;
  state.hunt = 0;
  const start = world.diagnostics && performance.now();
  world.bus.emit("vault:attack:start", { attackerId: enemy.id, boss: Boolean(enemy.boss), attack: state.attack.id,
    windup: state.windup, x: enemy.x, z: enemy.z, ...(state.detached && state.attack.echo && { again: true }) });
  world.diagnostics?.add("attackStart", start);
}

function advance(world, enemy, state, dt, kind) {
  const event = updateEnemyAttack(state, dt, { ...kind, enemy, target: world.hero, canStart: false,
    canChain: (attack) => {
      const { next, slots } = impactSchedule(world);
      return fitsImpact(world.time, attack, next, slots);
    } });
  enemy.timer = state.cooldown;
  if (event === "start") announce(world, enemy, state);
  if (event === "swing") world.bus.emit("vault:attack:swing", { attackerId: enemy.id, attack: state.attack.id });
  if (state.attack?.projectile?.flight && !state.loosed && state.windup <= state.attack.projectile.flight + 1e-9) {
    state.loosed = true;
    fire(world, enemy, state);
  }
  const leap = leapStep(state, dt);
  if (leap && !world.statuses.get(enemy.id, "root")) {
    const direction = state.attack.leap === "target" ? aimDirection(enemy, state.area, state.area) : { x: state.area.dx, z: state.area.dz };
    moveFar(enemy, direction, leap, (actor, x, z) => stepEnemy(world, actor, x, z));
  }
  if (event === "impact") strike(world, enemy, state);
  return event;
}

function impactSchedule(world) {
  const { enemyAttacks, time } = world;
  let next = world.lastBlow, slots = world.floor.floor === 1 ? 2 : 3;
  for (const state of enemyAttacks.values()) if (state.windup > 0) {
    slots--;
    next = Math.max(next, time + state.windup);
  }
  return { next, slots };
}

const fitsImpact = (time, attack, next, slots) => slots > 0 && time + attack.windup >= next + DODGE.cooldown + 0.05 - 1e-9;

/** Reserve impact times, not start times. Oldest ready goes first so a short attack cannot be starved. */
function takeTurns(world, ready) {
  const { enemyAttacks, fuses, time, hero } = world;
  let { next, slots } = impactSchedule(world);
  const fits = (attack) => fitsImpact(time, attack, next, slots);
  while (fuses.length && fits(fuses[0].attack)) {
    const { enemy, attack, x, z } = fuses.shift();
    const state = { detached: enemy.id, attack, windup: attack.windup, area: { x, z, dx: 0, dz: 1, shape: attack.shape } };
    enemyAttacks.set(`loose:${enemy.id}`, state);
    announce(world, enemy, state);
    next = time + state.windup;
    slots--;
  }
  ready.sort((a, b) => a.state.waiting - b.state.waiting);
  for (const { enemy, state, kind, attack } of ready) {
    if (enemy.hp <= 0 || !enemyAttacks.has(enemy.id)) continue;
    if (!fits(attack) || fuses.length) break;
    // A blow that landed in this step may have carried the hero out of reach.
    if (updateEnemyAttack(state, 0, { ...kind, enemy, target: hero, canStart: true }) !== "start") continue;
    announce(world, enemy, state);
    next = time + state.windup;
    slots--;
  }
}

export function updateEnemies(world, dt) {
  const { enemies, hero, enemyAttacks, behaviours, kinds } = world, ready = [];
  let chainWaiting = false;
  for (const [id, state] of enemyAttacks) if (state.detached) {
    state.windup -= dt;
    if (state.windup > 1e-9) continue;
    enemyAttacks.delete(id);
    strike(world, world.actors.get(state.detached), state);
  }
  for (const enemy of enemies) {
    if (hero.hp <= 0) return;
    if (enemy.hp <= 0 || (enemy.boss && !world.zone.arenaLocked) || enemy.asleep) continue;
    const kind = secondPhase(world, enemy) ?? kinds[enemy.kind];
    if (isOpen(enemyAttacks.get(enemy.id))) {
      const open = enemyAttacks.get(enemy.id);
      updateEnemyAttack(open, dt, { ...kind, enemy, target: hero, canStart: false });
      enemy.timer = open.cooldown;
      continue;
    }
    if (world.statuses.get(enemy.id, "stagger")) continue;
    if (enemy.rise > 0) { enemy.rise = Math.max(0, enemy.rise - dt); continue; }
    const distance = Math.hypot(hero.x - enemy.x, hero.z - enemy.z);
    let state = enemyAttacks.get(enemy.id);
    // The seal shuts out whoever did not get into the arena with the hero.
    const shutOut = world.zone.arenaLocked && !insideArena(world.floor, enemy);
    if (!enemy.boss && (distance > 16 || shutOut) && !isAttacking(state)) continue;
    if (!state) {
      state = createEnemyAttack(Math.max(0, enemy.timer ?? 0));
      enemyAttacks.set(enemy.id, state);
    }
    if (isAttacking(state)) {
      if (advance(world, enemy, state, dt, kind) === "waiting") chainWaiting = true;
      continue;
    }
    state.cooldown = enemy.timer = Math.max(0, state.cooldown - dt);
    const speed = enemy.speed * world.statuses.speed(enemy.id), lane = openLane(world, enemy, distance);
    const willing = !speed || behaviours[kind.behaviour]({ world, enemy, state, distance, speed, dt, lane }) !== false;
    const index = willing && lane && !state.cooldown ? nextAttackIndex(state, kind.attacks, enemy, hero) : -1;
    if (index < 0) { delete state.waiting; continue; }
    state.waiting ??= world.time;
    ready.push({ enemy, state, kind, attack: kind.attacks[index] });
  }
  // Give an already committed chain the next opening before accepting new attacks.
  if (!chainWaiting && hero.hp > 0 && (ready.length || world.fuses.length)) takeTurns(world, ready);
}

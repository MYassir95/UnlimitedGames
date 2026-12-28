import { aimDirection } from "../aim.mjs";
import { packKind } from "../attacks.mjs";
import { areaHits, clearLine, createEnemyAttack, isAttacking, leapStep, moveFar, updateEnemyAttack } from "../combat.mjs";

/** The one place an enemy's strength comes from, wherever it appears. */
export function createEnemy({ id, elite = false, kind = packKind(id, elite), point, level, multiplier }) {
  const hp = (25 + level * 8) * multiplier * (elite ? 1.6 : 1);
  return { id, kind, x: point.x, z: point.z, hp, maxHp: hp,
    damage: (5 + level * 2) * multiplier * (elite ? 1.3 : 1), speed: 1.15 + level * 0.1,
    xp: elite ? 20 : 12, timer: 0.8, elite };
}

function strike(world, enemy, { attack, area }) {
  world.bus.emit("vault:attack:strike", { attackerId: enemy.id, attack: attack.id, boss: Boolean(enemy.boss), area: { ...area } });
  if (attack.projectile) {
    world.shoot({ ...attack.projectile, team: "enemy", attackerId: enemy.id, attack: attack.id,
      x: enemy.x, z: enemy.z, dx: area.dx, dz: area.dz, damage: enemy.damage * attack.damage });
    return;
  }
  if (areaHits(world.floor, area, world.hero)) {
    world.hit({ targetId: "hero", attackerId: enemy.id, attack: attack.id, amount: enemy.damage * attack.damage });
  }
}

export function updateEnemies(world, dt) {
  const { bus, enemies, hero, enemyAttacks, behaviours, kinds } = world;
  for (const enemy of enemies) {
    if (enemy.hp <= 0 || (enemy.boss && !world.zone.arenaLocked) || world.statuses.get(enemy.id, "stagger") || enemy.asleep) continue;
    if (enemy.rise > 0) { enemy.rise = Math.max(0, enemy.rise - dt); continue; }
    const distance = Math.hypot(hero.x - enemy.x, hero.z - enemy.z);
    let state = enemyAttacks.get(enemy.id);
    if (distance > 16 && !enemy.boss && !isAttacking(state)) continue;
    if (!state) {
      state = createEnemyAttack(Math.max(0, enemy.timer ?? 0));
      enemyAttacks.set(enemy.id, state);
    }
    const { behaviour, rest, attacks } = kinds[enemy.kind];
    const speed = enemy.speed * world.statuses.speed(enemy.id);
    if (!isAttacking(state) && speed > 0) {
      behaviours[behaviour]({ world, enemy, state, distance, speed, dt });
    }
    const event = updateEnemyAttack(state, dt, { attacks, rest, enemy, target: hero, canStart: clearLine(world.floor, enemy, hero) });
    enemy.timer = state.cooldown;
    if (event === "start") {
      delete state.waypoint;
      bus.emit("vault:attack:start", { attackerId: enemy.id, boss: Boolean(enemy.boss), attack: state.attack.id,
        windup: state.windup, x: enemy.x, z: enemy.z });
    }
    if (event === "swing") bus.emit("vault:attack:swing", { attackerId: enemy.id, attack: state.attack.id });
    const leap = leapStep(state, dt);
    if (leap && !world.statuses.get(enemy.id, "root")) {
      const direction = state.attack.leap === "target" ? aimDirection(enemy, state.area, state.area) : { x: state.area.dx, z: state.area.dz };
      moveFar(enemy, direction, leap, world.move, Boolean(enemy.boss));
    }
    if (event === "impact") strike(world, enemy, state);
    if (hero.hp <= 0) break;
  }
}

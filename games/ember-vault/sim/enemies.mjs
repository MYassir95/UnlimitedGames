import { aimDirection } from "../aim.mjs";
import { areaHits, clearLine, createEnemyAttack, isAttacking, leapStep, moveFar, updateEnemyAttack } from "../combat.mjs";

function strike(world, enemy, { attack, area }) {
  world.bus.emit("vault:attack:strike", { attackerId: enemy.id, attack: attack.id, boss: Boolean(enemy.boss), area: { ...area } });
  if (areaHits(world.floor, area, world.hero)) {
    world.hit({ targetId: "hero", attackerId: enemy.id, attack: attack.id, amount: enemy.damage * attack.damage });
  }
}

export function updateEnemies(world, dt) {
  const { bus, enemies, hero, enemyAttacks, behaviours, kinds } = world;
  for (const enemy of enemies) {
    if (enemy.hp <= 0 || (enemy.boss && !world.zone.arenaLocked)) continue;
    const distance = Math.hypot(hero.x - enemy.x, hero.z - enemy.z);
    let state = enemyAttacks.get(enemy.id);
    if (distance > 16 && !enemy.boss && !isAttacking(state)) continue;
    if (!state) {
      state = createEnemyAttack(Math.max(0, enemy.timer ?? 0));
      enemyAttacks.set(enemy.id, state);
    }
    const { behaviour, rest, attacks } = kinds[enemy.kind];
    if (!isAttacking(state)) {
      behaviours[behaviour]({ world, enemy, state, distance, speed: enemy.speed, dt });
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
    if (leap) {
      const direction = state.attack.leap === "target" ? aimDirection(enemy, state.area, state.area) : { x: state.area.dx, z: state.area.dz };
      moveFar(enemy, direction, leap, world.move, Boolean(enemy.boss));
    }
    if (event === "impact") strike(world, enemy, state);
    if (hero.hp <= 0) break;
  }
}

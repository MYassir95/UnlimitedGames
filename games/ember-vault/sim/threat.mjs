const ENGAGED = 10;

function engaged(hero, zone, enemy) {
  if (!(enemy.hp > 0) || enemy.asleep) return false;
  if (enemy.boss) return zone.arenaLocked;
  const dx = enemy.x - hero.x, dz = enemy.z - hero.z;
  return Math.abs(dx) < ENGAGED && Math.abs(dz) < ENGAGED && Math.hypot(dx, dz) < ENGAGED;
}

/** Everyone the camera has to keep in view: whoever is near and awake, and a guardian wherever it stands in its arena. */
export function inTheFight({ hero, zone, enemies }) {
  return enemies.filter(enemy => engaged(hero, zone, enemy));
}

const hostile = ({ team }) => team === "enemy";

/** Whether anything may strike the hero at any moment: an enemy near, or a blow, a shot, a fire or a trap on its own. */
export function underThreat(world) {
  if (world.fuses.length || world.enemies.some(enemy => engaged(world.hero, world.zone, enemy))) return true;
  for (const state of world.enemyAttacks.values()) if (state.windup > 0) return true;
  return world.projectiles.some(hostile) || world.areas.some(hostile) || Boolean(world.hazards.glowing(world.hero, 3));
}

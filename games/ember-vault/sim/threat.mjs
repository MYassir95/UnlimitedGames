const ENGAGED = 10;

/** Everyone the camera has to keep in view: whoever is near and awake, and a guardian wherever it stands in its arena. */
export const inTheFight = ({ hero, zone, enemies }) => enemies.filter((enemy) => enemy.hp > 0 && !enemy.asleep
  && (enemy.boss ? zone.arenaLocked : Math.hypot(enemy.x - hero.x, enemy.z - hero.z) < ENGAGED));

/** Whether anything may strike the hero at any moment: an enemy near, or a blow, a shot, a fire or a trap on its own. */
export const underThreat = (world) => inTheFight(world).length > 0 || world.fuses.length > 0 || [...world.enemyAttacks.values()].some(({ windup }) => windup > 0)
  || [...world.projectiles, ...world.areas].some(({ team }) => team === "enemy") || Boolean(world.hazards.glowing(world.hero, 3));

import { floorField } from "./zone.mjs";

export function aimDirection(origin, target, fallback = { x: 0, z: 1 }) {
  const x = target.x - origin.x, z = target.z - origin.z;
  const length = Math.hypot(x, z);
  return length > 0.001 ? { x: x / length, z: z / length } : fallback;
}

/** What the player points at comes before what merely stands nearer, unless it is hardly off the line. */
const offLine = (player, { x, z }, enemy) => {
  const dx = enemy.x - player.x, dz = enemy.z - player.z;
  return Math.abs(dx * z - dz * x) + Math.hypot(dx, dz) * 0.2;
};

export function selectAimedTarget(zone, player, direction, enemies, range, arenaLocked) {
  return enemies.filter((enemy) => {
    if (enemy.hp <= 0 || (enemy.boss && !arenaLocked)) return false;
    const x = enemy.x - player.x, z = enemy.z - player.z;
    const distance = Math.hypot(x, z);
    if (distance > range || (distance > 0.01 && (x * direction.x + z * direction.z) / distance < 0.72)) return false;
    const steps = Math.ceil(distance / 0.3);
    for (let i = 1; i < steps; i++) {
      if (floorField(zone, player.x + x * i / steps, player.z + z * i / steps) < 0.5) return false;
    }
    return true;
  }).sort((a, b) => offLine(player, direction, a) - offLine(player, direction, b))[0];
}

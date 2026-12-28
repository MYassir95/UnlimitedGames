import { advanceProjectile } from "../combat.mjs";

export function shoot(world, spec) {
  if (!["hero", "enemy"].includes(spec.team)) throw new RangeError("Expected a projectile team");
  const shot = { ...spec, remaining: spec.range };
  if (shot.pierce) shot.contacts = [];
  world.projectiles.push(shot);
  world.bus.emit("vault:projectile:spawn", { ...shot });
  if (shot.team === "enemy") world.bus.emit("vault:projectile:hostile", { ...shot });
  return shot;
}

export function updateProjectiles(world, dt) {
  // A hit can spawn another shot. It starts moving next step, after today's survivors.
  const shots = world.projectiles;
  world.projectiles = [];
  const survivors = shots.filter((shot) => {
    const hostile = shot.team === "enemy";
    const targets = hostile ? [world.hero] : world.enemies;
    const stop = Math.max(0, shot.remaining - shot.speed * dt);
    // Spend only the unused part of this step after a contact. Even a very fast
    // piercing shot must trace the rest of the line for walls and other targets.
    let remaining = dt;
    do {
      const result = advanceProjectile(shot, remaining, world.floor, targets, world.zone.arenaLocked);
      world.bus.emit("vault:projectile:move", { ...shot });
      if (result?.type !== "hit") return !result;
      world.hit({ targetId: hostile ? "hero" : result.target.id, attackerId: shot.attackerId, attack: shot.attack ?? shot.kind,
        amount: shot.damage, direction: { x: shot.dx, z: shot.dz }, knockback: shot.knockback, projectileKind: shot.kind,
        statuses: shot.statuses, basic: shot.basic, depth: shot.depth });
      if (!shot.pierce || shot.contacts.length >= shot.pierce) return false;
      shot.contacts.push(result.target.id);
      shot.basic = false;
      remaining = (shot.remaining - stop) / shot.speed;
    } while (remaining > 1e-9);
    return shot.remaining > 1e-8;
  });
  world.projectiles = survivors.concat(world.projectiles);
}

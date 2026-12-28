import { advanceProjectile } from "../combat.mjs";

export function shoot(world, spec) {
  if (!["hero", "enemy"].includes(spec.team)) throw new RangeError("Expected a projectile team");
  const shot = { ...spec, remaining: spec.range };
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
    const result = advanceProjectile(shot, dt, world.floor, hostile ? [world.hero] : world.enemies, world.zone.arenaLocked);
    world.bus.emit("vault:projectile:move", { ...shot });
    if (result?.type === "hit") {
      world.hit({ targetId: hostile ? "hero" : result.target.id, attackerId: shot.attackerId, attack: shot.attack ?? shot.kind,
        amount: shot.damage, direction: { x: shot.dx, z: shot.dz }, projectileKind: shot.kind,
        statuses: shot.statuses, basic: shot.basic, depth: shot.depth });
    }
    return !result;
  });
  world.projectiles = survivors.concat(world.projectiles);
}

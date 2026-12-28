import { advanceProjectile } from "../combat.mjs";
import { insideArea } from "../attacks.mjs";

export function shoot(world, spec) {
  if (!["hero", "enemy"].includes(spec.team)) throw new RangeError("Expected a projectile team");
  const shot = { ...spec, remaining: spec.range };
  world.projectiles.push(shot);
  world.bus.emit("vault:projectile:spawn", { ...shot });
  if (shot.team === "enemy") world.bus.emit("vault:projectile:hostile", { ...shot });
  return shot;
}

/** A warned arrow never turns. Pace it to cross the hero's depth on the promised beat, even when closing in.
 * The hero can leave the line on either side or pass the arrow. A wall always consumes it first. */
function flyArrow({ hero, floor }, shot, dt) {
  const ahead = (hero.x - shot.x) * shot.dx + (hero.z - shot.z) * shot.dz;
  const arrives = shot.flight <= dt + 1e-9;
  shot.speed = Math.max(0, ahead) / Math.max(dt, shot.flight);
  shot.flight -= dt;
  const result = advanceProjectile(shot, dt, floor, [], false);
  if (result?.type === "wall") return result;
  if (arrives) return ahead >= -0.01 && insideArea(shot.lane, hero) ? { type: "hit", target: hero } : { type: "expired" };
  return result;
}

export function updateProjectiles(world, dt) {
  // A hit can spawn another shot. It starts moving next step, after today's survivors.
  const shots = world.projectiles;
  world.projectiles = [];
  const survivors = shots.filter((shot) => {
    const hostile = shot.team === "enemy";
    const result = shot.lane ? flyArrow(world, shot, dt)
      : advanceProjectile(shot, dt, world.floor, hostile ? [world.hero] : world.enemies, world.zone.arenaLocked);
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

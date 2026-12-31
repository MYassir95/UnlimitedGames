import { advanceProjectile } from "../combat.mjs";
import { insideArea } from "../attacks.mjs";
import { setOff } from "./areas.mjs";
import { drive } from "./skills/targeting.mjs";

export function shoot(world, spec) {
  if (!["hero", "enemy"].includes(spec.team)) throw new RangeError("Expected a projectile team");
  const shot = { ...spec, remaining: spec.range };
  if (shot.pierce) shot.contacts = [];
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
    const targets = hostile ? [world.hero] : world.enemies;
    const stop = Math.max(0, shot.remaining - shot.speed * dt);
    // Spend only the unused part of this step after a contact. Even a very fast
    // piercing shot must trace the rest of the line for walls and other targets.
    let remaining = dt;
    if (shot.basic && !hostile && setOff(world, shot, shot.speed * dt)) return false;
    do {
      const result = shot.lane ? flyArrow(world, shot, remaining)
        : advanceProjectile(shot, remaining, world.floor, targets, world.zone.arenaLocked);
      world.bus.emit("vault:projectile:move", { ...shot });
      if (result?.type !== "hit") return !result;
      const hit = world.hit({ targetId: hostile ? "hero" : result.target.id, attackerId: shot.attackerId, attack: shot.attack ?? shot.kind,
        amount: shot.damage, direction: { x: shot.dx, z: shot.dz }, knockback: shot.knockback, projectileKind: shot.kind,
        statuses: shot.statuses, basic: shot.basic, rewarded: shot.rewarded, depth: shot.depth,
        ...(hostile && { blockable: { from: { x: world.hero.x - shot.dx, z: world.hero.z - shot.dz }, shot } }) });
      // One shot gives Focus back once, however many it pins.
      if (hit && shot.drive && drive(world, result.target, shot)) shot.refund = 0;
      if (!shot.pierce || shot.contacts.length >= shot.pierce) return false;
      shot.contacts.push(result.target.id);
      // What an enemy's shield stops earns nothing yet.
      if (hit) shot.rewarded = true;
      remaining = (shot.remaining - stop) / shot.speed;
    } while (remaining > 1e-9);
    return shot.remaining > 1e-8;
  });
  world.projectiles = survivors.concat(world.projectiles);
}

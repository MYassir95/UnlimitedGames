import { aimDirection } from "../../aim.mjs";

export function fireBasic(world, { target }, modifiers = {}) {
  const { hero, stats, aim, data } = world;
  const direction = target ? aimDirection(hero, target, aim) : aim;
  world.shoot({ team: "hero", attackerId: "hero", basic: true, kind: data.classId, x: hero.x, z: hero.z,
    dx: direction.x, dz: direction.z, speed: 18, range: stats.range, damage: stats.damage, ...modifiers });
}

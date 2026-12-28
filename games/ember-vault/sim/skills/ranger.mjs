import { fireBasic } from "./ranged.mjs";
import { stagger } from "./targeting.mjs";

export const RANGER = {
  basic: {
    draw: 0.65,
    land(world, { target, charge }) {
      const full = charge === 1;
      fireBasic(world, { target }, { charge, damage: world.stats.damage * (1 + 1.3 * charge),
        speed: 18 + 7 * charge, range: world.stats.range + charge * 2.5,
        ...(full && { pierce: 3, attack: "piercing-shot", statuses: [stagger(14)] }) });
    },
  },
  skill1: {
    id: "fan-of-arrows", name: "Fan of Arrows", cost: 20, cooldown: 4, cast: 0.18,
    description: "Loose five arrows in a fan. Get close for several hits on the same enemy.",
    damage: 0.78, spread: Math.PI / 3,
    land(world, cast, skill) {
      const { hero, stats } = world, yaw = Math.atan2(cast.aim.x, cast.aim.z);
      for (let i = -2; i <= 2; i++) {
        const angle = yaw + i * skill.spread / 4;
        // The first arrow mustn't push the victim out of the other four.
        world.shoot({ team: "hero", attackerId: "hero", kind: "ranger", attack: cast.skill, knockback: false,
          x: hero.x, z: hero.z, dx: Math.sin(angle), dz: Math.cos(angle), speed: 21,
          range: stats.range, damage: stats.damage * skill.damage });
      }
    },
  },
};

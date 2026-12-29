import { fireBasic } from "./ranged.mjs";
import { ground, heroArea, stagger } from "./targeting.mjs";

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
  skill2: {
    id: "snare", name: "Snare", cost: 35, cooldown: 8, cast: 0.24,
    description: "Throw a trap. Root enemies for 2 s and mark them for 35% more damage for 3 s. Guardians can only be marked.",
    range: 8, radius: 2.4, damage: 1.15, factor: 1.35,
    land(world, cast, skill) {
      const { x, z } = world.hero;
      const mark = { kind: "mark", duration: 3, factor: skill.factor };
      heroArea(world, cast.skill, { type: "circle", radius: skill.radius }, skill.damage,
        { ...ground(world, cast, skill.range), origin: { x, z }, duration: 0.55,
          statuses: [{ kind: "root", duration: 2 }, mark], bossStatuses: [mark] });
    },
  },
  ultimate: {
    id: "arrow-rain", name: "Arrow Rain", cost: 100, cooldown: 15, cast: 0.36,
    description: "Rain eight volleys on a patch of ground over 4 s. Move and shoot while they fall.",
    range: 8, radius: 3.8, damage: 1.05, finish: 2.2,
    land(world, cast, skill) {
      heroArea(world, cast.skill, { type: "circle", radius: skill.radius }, skill.damage,
        { ...ground(world, cast, skill.range), duration: 4, interval: 0.5,
          finale: { damage: world.stats.damage * skill.finish, statuses: [stagger(32, 1)] } });
    },
  },
};

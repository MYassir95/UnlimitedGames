import { fireBasic } from "./ranged.mjs";
import { ground, heroArea, reach, stagger } from "./targeting.mjs";

const DRAW_RANGE = 2.5;

export const RANGER = {
  basic: {
    draw: 0.65, drawRange: DRAW_RANGE,
    land(world, { target, charge }) {
      const full = charge === 1;
      fireBasic(world, { target }, { charge, damage: world.stats.damage * (1 + 1.3 * charge),
        speed: 18 + 7 * charge, range: world.stats.range + charge * DRAW_RANGE,
        ...(full && { pierce: 3, attack: "piercing-shot", statuses: [stagger(14)] }) });
    },
  },
  secondary: {
    id: "fan-of-arrows", name: "Fan of Arrows", cost: 12, cooldown: 3, cast: 0.18,
    description: "Loose five arrows. Point close to spread them wide around you, or far to draw them tight on one enemy.",
    damage: 0.6, spread: Math.PI / 3, width: 2.4,
    land(world, cast, skill) {
      const { hero, stats } = world, yaw = Math.atan2(cast.aim.x, cast.aim.z);
      // As wide at the point aimed at, however far that is.
      const spread = Math.min(skill.spread, 2 * Math.atan2(skill.width / 2, reach(hero, cast, stats.range)));
      for (let i = -2; i <= 2; i++) {
        const angle = yaw + i * spread / 4;
        // The first arrow mustn't push the victim out of the other four.
        world.shoot({ team: "hero", attackerId: "hero", kind: "ranger", attack: cast.skill, knockback: false,
          x: hero.x, z: hero.z, dx: Math.sin(angle), dz: Math.cos(angle), speed: 21,
          range: stats.range, damage: stats.damage * skill.damage });
      }
    },
  },
  skill1: {
    id: "pinning-shot", name: "Pinning Shot", cost: 20, cooldown: 4, cast: 0.22,
    description: "Drive the first enemy back 3 m. A wall or ledge in its way pins it for 1.2 s, deals the damage again and returns 10 Focus. Guardians stand firm, but a wall behind them still counts.",
    damage: 1.2, drive: 3, root: 1.2, refund: 10,
    land(world, cast, skill) {
      const { hero, stats } = world;
      world.shoot({ team: "hero", attackerId: "hero", kind: "ranger", attack: cast.skill, knockback: false,
        x: hero.x, z: hero.z, dx: cast.aim.x, dz: cast.aim.z, speed: 25, range: stats.range + 1.5,
        damage: stats.damage * skill.damage, pierce: skill.pierce, drive: skill.drive, root: skill.root, refund: skill.refund, statuses: [stagger(30)] });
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

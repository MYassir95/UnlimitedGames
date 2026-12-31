import { fireBasic } from "./ranged.mjs";
import { ground, heroArea, reach, stagger, travelHero } from "./targeting.mjs";

export const ARCANIST = {
  basic: {
    start({ playerAttack }) { playerAttack.cooldown = 0.58; },
    land: fireBasic,
  },
  secondary: {
    id: "rift-step", name: "Rift Step", cost: 15, cooldown: 4, cast: 0.12, movement: true, cancelBasic: true,
    description: "Blink up to 5 m. The rift left behind bursts after half a second.",
    range: 5, radius: 2.6, damage: 1.65,
    land(world, cast, skill) {
      heroArea(world, cast.skill, { type: "circle", radius: skill.radius }, skill.damage,
        { duration: 0.55, statuses: [stagger(10)] });
      travelHero(world, cast.aim, reach(world.hero, cast, skill.range));
    },
  },
  skill1: {
    id: "unstable-orb", name: "Unstable Orb", cost: 20, cooldown: 4, cast: 0.2,
    description: "Float an orb to the cursor. Hit it with a basic attack to blow it up. Catch two enemies or a guardian in the blast to regain 10 Focus. Left alone, it only fizzles after 3 s.",
    range: 5, radius: 2.4, damage: 0.5, charged: 2.4, arm: 0.35, refund: 10,
    land(world, cast, skill) {
      heroArea(world, cast.skill, { type: "circle", radius: skill.radius }, skill.damage,
        { destination: ground(world, cast, skill.range), speed: 4.5, duration: 3, pull: skill.pull, statuses: [],
          charged: { arm: skill.arm, refund: skill.refund, damage: world.stats.damage * skill.charged, statuses: [stagger(30)] } });
    },
  },
  skill2: {
    id: "hollow-star", name: "Hollow Star", cost: 35, cooldown: 8, cast: 0.3,
    description: "Send a slow star toward the cursor. It draws enemies together, then collapses.",
    range: 7, radius: 3.2, damage: 2.4, pull: 5,
    land(world, cast, skill) {
      heroArea(world, cast.skill, { type: "circle", radius: skill.radius }, skill.damage,
        { destination: ground(world, cast, skill.range), speed: 4.5, pull: skill.pull,
          duration: 1.8, statuses: [stagger(32, 1)] });
    },
  },
  ultimate: {
    id: "starfall", name: "Starfall", cost: 100, cooldown: 15, cast: 0.4,
    description: "Call down six waves of bolts over 3 s. The last strike staggers enemies.",
    range: 8, radius: 3.6, damage: 0.9, finish: 1.9,
    land(world, cast, skill) {
      heroArea(world, cast.skill, { type: "circle", radius: skill.radius }, skill.damage,
        { ...ground(world, cast, skill.range), duration: 3, interval: 0.5,
          finale: { damage: world.stats.damage * skill.finish, statuses: [stagger(36, 1.2)] } });
    },
  },
};

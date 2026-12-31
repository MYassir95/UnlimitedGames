import { heroArea, stagger } from "./targeting.mjs";

export const WARDEN = {
  basic: {
    start({ playerAttack, time }) {
      playerAttack.chain = time <= playerAttack.chainUntil ? playerAttack.last % 3 + 1 : 1;
    },
    land(world, { target }) {
      const { playerAttack, stats, aim } = world;
      playerAttack.last = playerAttack.chain;
      playerAttack.chainUntil = world.time + 0.85;
      if (playerAttack.chain === 3) {
        playerAttack.cooldown += 0.18;
        heroArea(world, "cleave", { type: "cone", radius: stats.range + 0.55, angle: Math.PI }, 1.45,
          { dx: aim.x, dz: aim.z, basic: true, statuses: [stagger(10)] });
      } else if (target) world.hit({ targetId: target.id, attackerId: "hero", amount: stats.damage * 0.8,
        direction: { ...world.aim }, basic: true });
    },
  },
  skill1: {
    description: "Charge through enemies, interrupting ordinary attacks and building stagger.",
    id: "shield-bash", name: "Shield Bash", cost: 20, cooldown: 4, cast: 0.18, movement: true, cancelBasic: true, length: 3.3,
    land(world, { skill, aim }, { length }) {
      world.skills.dash = { aim, speed: 18, remaining: length };
      heroArea(world, skill, { type: "line", width: 2, length: 1.1 }, 1.5,
        { dx: aim.x, dz: aim.z, duration: Math.max(0.2, length / 18 + 0.02), contacts: [], statuses: [stagger(30, 1)] });
    },
  },
  skill2: {
    description: "Strike the ground and throw enemies aside along an 8 m line.",
    id: "earthsplitter", name: "Earthsplitter", cost: 35, cooldown: 8, cast: 0.35,
    land(world, { skill, aim }) {
      heroArea(world, skill, { type: "line", width: 2.8, length: 8 }, 2.45,
        { dx: aim.x, dz: aim.z, shove: 1.9, statuses: [stagger(26)] });
    },
  },
  ultimate: {
    description: "Take 50% less damage for 6 s. Each blow you take sends out a shock ring.",
    id: "last-bastion", name: "Last Bastion", cost: 100, cooldown: 28, cast: 0.25, cancelBasic: true,
    land(world) {
      world.statuses.apply("hero", { kind: "guard", attackerId: "hero", duration: 6, factor: 0.5,
        counter: { kind: "reprisal", shape: { type: "circle", radius: 4.5 }, duration: 0,
          damage: world.stats.damage * 1.25, statuses: [stagger(8)] } });
    },
  },
};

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
        heroArea(world, "cleave", { type: "cone", radius: stats.range + 0.55, angle: Math.PI }, 1.65,
          { dx: aim.x, dz: aim.z, basic: true, statuses: [stagger(16)] });
      } else if (target) world.hit({ targetId: target.id, attackerId: "hero", amount: stats.damage,
        direction: { ...world.aim }, basic: true });
    },
  },
  skill1: {
    id: "shield-bash", name: "Shield Bash", cost: 20, cooldown: 4, cast: 0.15, movement: true,
    land(world, { skill, aim }) {
      world.skills.dash = { aim, speed: 18, remaining: 3.3 };
      heroArea(world, skill, { type: "line", width: 2, length: 1.1 }, 1.55,
        { dx: aim.x, dz: aim.z, duration: 0.2, contacts: [], statuses: [stagger(36, 1)] });
    },
  },
  skill2: {
    id: "earthsplitter", name: "Earthsplitter", cost: 35, cooldown: 8, cast: 0.35,
    land(world, { skill, aim }) {
      heroArea(world, skill, { type: "line", width: 2.8, length: 8 }, 2.45,
        { dx: aim.x, dz: aim.z, shove: 1.9, statuses: [stagger(26)] });
    },
  },
  ultimate: {
    id: "last-bastion", name: "Last Bastion", cost: 100, cooldown: 12, cast: 0.25,
    land(world) {
      world.statuses.apply("hero", { kind: "guard", attackerId: "hero", duration: 6, factor: 0.3,
        counter: { kind: "reprisal", shape: { type: "circle", radius: 4.5 }, duration: 0,
          damage: world.stats.damage * 2.5, statuses: [stagger(24)] } });
    },
  },
};

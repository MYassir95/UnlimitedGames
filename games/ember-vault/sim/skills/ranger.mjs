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
};

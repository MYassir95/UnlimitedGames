export const WARDEN = {
  basic: {
    land(world, { target }) {
      if (target) world.hit({ targetId: target.id, attackerId: "hero", amount: world.stats.damage,
        direction: { ...world.aim }, basic: true });
    },
  },
};

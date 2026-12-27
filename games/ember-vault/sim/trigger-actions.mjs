/** Actions receive the trigger entry, the event that fired it and the source it belongs to. */
export const TRIGGER_ACTIONS = {
  focus(world, { amount }) { world.addFocus(amount); },
  heal(world, { amount }, event, source) {
    if (world.hero.hp > 0) world.runtime.health.heal("hero", amount, source.id);
  },
  status(world, { status, target }, event) {
    const id = target === "hero" ? "hero" : event.targetId ?? event.attackerId;
    if (id) world.statuses.apply(id, { attackerId: "hero", ...status });
  },
};

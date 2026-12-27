import { TRIGGER_ACTIONS } from "./trigger-actions.mjs";

export function connectTriggers(world, actions = TRIGGER_ACTIONS) {
  const { bus, rng } = world;
  const readyAt = new WeakMap(), running = new Set();

  function fire(on, event) {
    for (const source of world.build.entries) for (const entry of source.triggers ?? []) {
      if (entry.on !== on || running.has(entry) || readyAt.get(entry) > world.time + 1e-9) continue;
      if (entry.chance !== undefined && !rng.chance(entry.chance)) continue;
      const action = actions[entry.do];
      if (!action) throw new RangeError(`Unknown trigger action ${entry.do}`);
      if (entry.cooldown) readyAt.set(entry, world.time + entry.cooldown);
      // A triggered hit can fire other entries. It must not re-enter its own chain.
      running.add(entry);
      try { action(world, entry, event, source); }
      finally { running.delete(entry); }
    }
  }

  const unsubscribe = [
    bus.on("vault:impact", (event) => {
      if (event.targetId === "hero") {
        const threshold = 0.3 * world.stats.health;
        const hp = world.hero.hp;
        if (hp > 0 && hp <= threshold && hp + event.amount > threshold) fire("lowHealth", event);
      } else if (event.attackerId === "hero") {
        // Otherwise a burn applied on hit would renew itself with every tick.
        if (!event.overTime) fire("hit", event);
        if (event.killing) fire("kill", event);
      }
    }),
    bus.on("vault:dodge:start", (event) => fire("dodge", event)),
    bus.on("vault:dodge:evade", (event) => fire("evade", event)),
    bus.on("vault:skill:land", (event) => fire("skill", event)),
    bus.on("vault:stagger", (event) => {
      if (event.attackerId === "hero" && event.targetId !== "hero") fire("stagger", event);
    }),
  ];
  return () => unsubscribe.forEach((stop) => stop());
}

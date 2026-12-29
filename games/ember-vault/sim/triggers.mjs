import { DODGE } from "../combat.mjs";
import { STATES } from "./bonuses.mjs";
import { TRIGGER_ACTIONS } from "./trigger-actions.mjs";

/** A kill by an effect can set off more effects, this many deep. Then the chain ends, however crowded the room is. */
export const CHAIN_LIMIT = 3;
/** `lowHealth` fires when a blow takes the hero across this share of health. */
export const LOW_HEALTH = 0.3;

export function connectTriggers(world, actions = TRIGGER_ACTIONS) {
  const { bus, rng, bonuses } = world;
  const readyAt = new WeakMap(), counted = new WeakMap(), running = new Set(), fallen = new Map();
  let evadedUntil = -Infinity, answered = true;

  /** A dead enemy has already lost its statuses, so what it carried is remembered until its kill has been answered. */
  function matches({ against }, { targetId, amount }) {
    if (!against) return true;
    const target = world.actors.get(targetId);
    if (!target) return false;
    if (against === "fresh") return target.hp + amount >= target.maxHp;
    return STATES[against](world, target) || Boolean(fallen.get(targetId)?.has(against));
  }

  /** Every entry with a name that a save can hold. Two sources may share an id, so the order counts as well. */
  function named() {
    const times = new Map();
    return world.build.entries.flatMap(({ id, triggers = [] }) => {
      const nth = (times.get(id) ?? 0) + 1;
      times.set(id, nth);
      return triggers.map((entry, index) => ({ entry, name: `${id}/${index}/${nth}` }));
    });
  }

  function fire(on, event) {
    if ((event.depth ?? 0) >= CHAIN_LIMIT) return;
    for (const source of world.build.entries) for (const [index, entry] of (source.triggers ?? []).entries()) {
      if (entry.on !== on || running.has(entry) || readyAt.get(entry) > world.time + 1e-9 || !matches(entry, event)) continue;
      if (on === "answer" && world.time - bonuses.evadedAt > entry.within) continue;
      if (entry.every) {
        const count = (counted.get(entry) ?? 0) + 1;
        counted.set(entry, count % entry.every);
        if (count < entry.every) continue;
      }
      if (entry.chance !== undefined && !rng.chance(entry.chance)) continue;
      const action = actions[entry.do];
      if (!action) throw new RangeError(`Unknown trigger action ${entry.do}`);
      if (!bonuses.spend(`${source.id}/${index}`, entry.perZone)) continue;
      if (entry.cooldown) readyAt.set(entry, world.time + entry.cooldown);
      // A triggered hit can fire other entries. It must not re-enter its own chain.
      running.add(entry);
      try { action(world, entry, event, source); }
      finally { running.delete(entry); }
    }
  }

  const unsubscribe = [
    bus.on("vault:status:ended", ({ targetId, kind }) => {
      if (world.actors.get(targetId)?.hp > 0) return;
      const state = kind === "root" || kind === "slow" ? "held" : kind;
      fallen.set(targetId, (fallen.get(targetId) ?? new Set()).add(state));
    }),
    bus.on("vault:impact", (event) => {
      if (event.targetId === "hero") {
        const threshold = LOW_HEALTH * world.stats.health;
        const hp = world.hero.hp;
        if (hp > 0 && hp <= threshold && hp + event.amount > threshold) fire("lowHealth", event);
      } else if (event.attackerId === "hero") {
        // Otherwise a burn applied on hit would renew itself with every tick.
        if (!event.overTime) {
          fire("hit", event);
          // The first hit after a dodge through an attack, however late. What answers to it says how soon it must come.
          if (!answered) { answered = true; fire("answer", event); }
        }
        if (event.killing) fire("kill", event);
        fallen.delete(event.targetId);
      }
    }),
    bus.on("vault:dodge:start", (event) => { evadedUntil = -Infinity; fire("dodge", event); }),
    bus.on("vault:dodge:evade", (event) => {
      // Rolling through a hazard that ticks avoids it several times. It is still one dodge.
      if (world.time < evadedUntil) return;
      evadedUntil = world.time + DODGE.duration;
      bonuses.evadedAt = world.time;
      answered = false;
      bus.emit("vault:evaded", { ...event, x: world.hero.x, z: world.hero.z });
      fire("evade", event);
    }),
    bus.on("vault:skill:land", (event) => fire("skill", event)),
    bus.on("vault:stagger", (event) => {
      if (event.attackerId !== "hero" || event.targetId === "hero") return;
      const { x, z } = world.actors.get(event.targetId);
      fire("stagger", { ...event, x, z });
    }),
    // Coming back to a saved run is not entering its zone again.
    bus.on("vault:zone:entered", (event) => { if (!event.resumed) fire("enter", event); }),
  ];
  return {
    save: () => ({ answered, entries: named().filter(({ entry }) => readyAt.get(entry) > world.time || counted.get(entry))
      .map(({ entry, name }) => ({ name, ready: readyAt.get(entry), count: counted.get(entry) })) }),
    load(saved) {
      if (saved?.answered === false) answered = false;
      const known = new Map(named().map(({ entry, name }) => [name, entry]));
      for (const { name, ready, count } of Array.isArray(saved?.entries) ? saved.entries : []) {
        const entry = known.get(name);
        if (!entry) continue;
        if (entry.cooldown && Number.isFinite(ready)) readyAt.set(entry, Math.min(ready, world.time + entry.cooldown));
        if (entry.every && Number.isInteger(count)) counted.set(entry, count % entry.every);
      }
    },
    dispose() { unsubscribe.forEach((stop) => stop()); },
  };
}

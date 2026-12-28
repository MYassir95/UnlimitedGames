import { cancelPlayerAttack } from "../combat.mjs";
import { advanceTimer, startTimer } from "./timers.mjs";
import { leaveAttack } from "./enemies.mjs";

/** Whoever takes more than one blow to stagger takes this much more the next time, so that no build holds a guardian down. */
const HARDENS = 1.25;

function interrupt(world, status) {
  const { targetId } = status;
  if (targetId === "hero") {
    world.skills.cancel("stagger");
    cancelPlayerAttack(world.playerAttack);
    world.controls.bufferedAttack = false;
    world.dodge.wanted = 0;
  } else leaveAttack(world, world.actors.get(targetId));
  world.bus.emit("vault:stagger", { ...status });
}

export const STATUSES = {
  stagger: { speed: () => 0, apply: interrupt },
  root: { speed: () => 0 },
  slow: { speed: ({ factor = 0.5 }) => factor },
  haste: { speed: ({ factor = 1.3 }) => factor },
  mark: { incoming: ({ factor = 1.25 }) => factor },
  burn: {
    interval: 1,
    tick(world, { targetId, attackerId, damage, depth }) {
      world.hit({ targetId, attackerId, amount: damage, attack: "burn", overTime: true, status: true, depth });
    },
  },
};

export function createStatuses(world, definitions = STATUSES) {
  const active = new Map(), buildup = new Map();
  const get = (id, kind) => active.get(id)?.get(kind);

  function apply(targetId, spec) {
    const actor = world.actors.get(targetId);
    if (!actor || actor.hp <= 0) return false;
    const { kind } = spec;
    const definition = definitions[kind];
    if (!definition) throw new RangeError(`Unknown status ${kind}`);
    const status = { targetId, attackerId: targetId === "hero" ? "enemy" : "hero", ...spec };
    if (definition.interval) status.interval ??= definition.interval;
    Object.assign(status, startTimer(status));
    if (kind === "stagger") {
      const total = (buildup.get(targetId) ?? 0) + (spec.power ?? 1);
      const limit = actor.staggerLimit ?? (actor.boss ? 100 : 1);
      if (total < limit) { buildup.set(targetId, total); return false; }
      buildup.delete(targetId);
      if (limit > 1) actor.staggerLimit = limit * HARDENS;
    }
    if (!active.has(targetId)) active.set(targetId, new Map());
    active.get(targetId).set(kind, status);
    world.bus.emit("vault:status:applied", { ...status });
    definition.apply?.(world, status);
    return true;
  }

  function end(status) {
    const { targetId, kind } = status;
    const group = active.get(targetId);
    if (group?.get(kind) !== status) return;
    group.delete(kind);
    if (!group.size) active.delete(targetId);
    definitions[kind].end?.(world, status);
    world.bus.emit("vault:status:ended", { ...status });
  }

  function clear(targetId) {
    buildup.delete(targetId);
    for (const status of [...(active.get(targetId)?.values() ?? [])]) end(status);
  }

  function factor(id, property) {
    let result = 1;
    const group = active.get(id);
    if (group) for (const status of group.values()) result *= definitions[status.kind][property]?.(status) ?? 1;
    return result;
  }

  function update(dt, previous) {
    for (const status of previous) {
      const { targetId, kind } = status;
      if (get(targetId, kind) !== status) continue;
      const expired = advanceTimer(status, dt, () => definitions[kind].tick?.(world, status));
      if (expired) end(status);
    }
  }

  return {
    active, buildup, apply, get, clear, update,
    current: () => [...active.values()].flatMap((group) => [...group.values()]),
    speed: (id) => factor(id, "speed"),
    incoming: (id) => factor(id, "incoming"),
  };
}

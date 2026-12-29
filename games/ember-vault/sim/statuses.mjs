import { cancelPlayerAttack } from "../combat.mjs";
import { advanceTimer, isTimer, startTimer } from "./timers.mjs";
import { leaveAttack } from "./enemies.mjs";

/** Guardians and champions grow harder to stagger each time they recover. */
const HARDENS = 1.25;

function interrupt(world, status) {
  const { targetId } = status;
  if (targetId === "hero") {
    world.skills.cancel("stagger");
    cancelPlayerAttack(world.playerAttack);
    world.controls.bufferedAttack = false;
    world.controls.bufferedSkill = null;
    world.skills.dash = null;
    world.dodge.wanted = 0;
  } else leaveAttack(world, world.actors.get(targetId));
  world.bus.emit("vault:stagger", { ...status });
}

export const STATUSES = {
  guard: {
    incoming: ({ factor }) => factor,
    struck(world, { counter }) {
      if (counter) world.area({ ...counter, team: "hero", attackerId: "hero", x: world.hero.x, z: world.hero.z });
    },
  },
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

export const staggerLimit = (actor) => actor.staggerLimit ?? (actor.boss ? 100 : actor.elite ? 60 : 30);

export function createStatuses(world, definitions = STATUSES) {
  const active = new Map(), buildup = new Map(), lastHeavy = new Map();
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
      if (get(targetId, kind)) return false;
      const power = spec.power ?? 30;
      const total = (buildup.get(targetId) ?? 0) + (actor.boss && world.bonuses.shaken ? power * 0.2 : power);
      const limit = targetId === "hero" ? actor.staggerLimit ?? 1 : staggerLimit(actor);
      lastHeavy.set(targetId, world.time);
      if (total < limit) { buildup.set(targetId, total); return false; }
      buildup.delete(targetId);
      lastHeavy.delete(targetId);
      if (actor.boss || actor.champion) actor.staggerLimit = limit * HARDENS;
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
    lastHeavy.delete(targetId);
    for (const status of [...(active.get(targetId)?.values() ?? [])]) end(status);
  }

  function factor(id, property) {
    let result = 1;
    const group = active.get(id);
    if (group) for (const status of group.values()) result *= definitions[status.kind][property]?.(status) ?? 1;
    return result;
  }

  function update(dt, previous) {
    for (const [id, power] of buildup) {
      if (world.time - lastHeavy.get(id) <= 2.5) continue;
      const left = power - dt * 12;
      if (left > 1e-9) buildup.set(id, left);
      else { buildup.delete(id); lastHeavy.delete(id); }
    }
    for (const status of previous) {
      const { targetId, kind } = status;
      if (get(targetId, kind) !== status) continue;
      const expired = advanceTimer(status, dt, () => definitions[kind].tick?.(world, status));
      if (expired) end(status);
    }
  }

  return {
    active, buildup, apply, get, clear, update,
    /** Whether something saved that hands out this status can still do so. */
    isSpec: (spec) => Boolean(definitions[spec?.kind]) && spec.duration >= 0 && ["duration", "damage", "power", "factor"].every((key) => spec[key] === undefined || Number.isFinite(spec[key])),
    save: () => ({ active: [...active.values()].flatMap((group) => [...group.values()]), buildup: [...buildup].map(([id, power]) => ({ id, power, at: lastHeavy.get(id) })) }),
    /** Goes on with what was saved, without announcing any of it again. Anything unknown or unsound is left out. */
    load(saved) {
      const alive = (id) => world.actors.get(id)?.hp > 0, sound = (entry, ...keys) => keys.every((key) => Number.isFinite(entry[key]));
      for (const status of Array.isArray(saved?.active) ? saved.active : []) {
        if (!alive(status?.targetId) || !definitions[status.kind] || !isTimer(status)) continue;
        if (definitions[status.kind].interval && !sound(status, "damage", "interval")) continue;
        if (!active.has(status.targetId)) active.set(status.targetId, new Map());
        active.get(status.targetId).set(status.kind, status);
      }
      for (const { id, power, at } of Array.isArray(saved?.buildup) ? saved.buildup : []) {
        if (!alive(id) || !sound({ power, at }, "power", "at")) continue;
        buildup.set(id, power);
        lastHeavy.set(id, at);
      }
    },
    struck(id) {
      for (const status of active.get(id)?.values() ?? []) definitions[status.kind].struck?.(world, status);
    },
    current: () => [...active.values()].flatMap((group) => [...group.values()]),
    speed: (id) => factor(id, "speed"),
    incoming: (id) => factor(id, "incoming"),
  };
}

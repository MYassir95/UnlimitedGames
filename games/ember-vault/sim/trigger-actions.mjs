import { clearLine } from "../combat.mjs";
import { aimDirection } from "../aim.mjs";

const TURN = Math.PI * 2;
/** Shards leave from the edge of the enemy they come from, so they cannot hit it again. */
const CLEAR_OF = { boss: 1.2, elite: 0.9, ordinary: 0.8 };

/** Where the event happened: at the enemy or the `place` it concerns, otherwise at the hero. */
function originOf(world, { targetId, place, x, z }) {
  if (place || (targetId && targetId !== "hero" && x !== undefined)) return { x, z };
  return { x: world.hero.x, z: world.hero.z };
}

/** Living enemies within reach, nearest first, never through a wall and never the guardian of an open arena. */
function enemiesNear(world, point, radius, except) {
  const far = (enemy) => Math.hypot(enemy.x - point.x, enemy.z - point.z);
  return world.enemies.filter((enemy) => enemy.hp > 0 && enemy.id !== except && (!enemy.boss || world.zone.arenaLocked)
    && far(enemy) <= radius && clearLine(world.floor, point, enemy)).sort((a, b) => far(a) - far(b));
}

/** A burn written as a share of the hero's damage becomes a number when it is applied. */
function resolved(world, { share, ...status }, depth) {
  return { attackerId: "hero", ...status, ...(share === undefined ? {} : { damage: world.stats.damage * share }), depth };
}

/**
 * Actions receive the trigger entry, the event that fired it and the source it belongs to. `event.depth` counts how many
 * effects already led here. Everything an action deals passes on one more, which is what ends a chain: see triggers.mjs.
 */
export const TRIGGER_ACTIONS = {
  focus(world, { amount }) { world.addFocus(amount); },
  heal(world, { amount, share }, event, source) { world.heal(amount ?? world.stats.health * share, source.id); },
  /** On the event's enemy, on the hero, or with a `radius` on everyone else near it, `nearest` limiting how many. */
  status(world, { status, target, radius, nearest }, event, source) {
    const spec = resolved(world, status, (event.depth ?? 0) + 1);
    function apply(id) {
      // An innate proc must never replace a stronger skill or equipment effect.
      const current = world.statuses.get(id, spec.kind);
      if (source?.id === "subclass" && current &&
          (current.factor > spec.factor || current.damage > spec.damage)) return;
      world.statuses.apply(id, spec);
    }
    if (radius) {
      for (const enemy of enemiesNear(world, originOf(world, event), radius, event.targetId).slice(0, nearest)) apply(enemy.id);
      return;
    }
    const id = target === "hero" ? "hero" : event.targetId ?? event.attackerId;
    if (id) apply(id);
  },
  /** Bursts once after `delay`, or with an `interval` keeps hurting whoever stands in it for `duration`. */
  area(world, { kind, radius, share, delay = 0.05, duration = delay, interval, statuses, at, within, most }, event) {
    const depth = (event.depth ?? 0) + 1, origin = originOf(world, event);
    const places = at === "burning"
      ? enemiesNear(world, origin, within).filter(({ id }) => world.statuses.get(id, "burn")).slice(0, most) : [origin];
    for (const { x, z } of places) {
      world.area({ team: "hero", attackerId: "hero", kind, x, z, shape: { type: "circle", radius }, duration, ...(interval ? { interval } : {}),
        damage: world.stats.damage * share, statuses: statuses?.map((status) => resolved(world, status, depth)), depth });
    }
  },
  /** At the nearest enemies, or with `around` in every direction. `like: "shot"` flies like the ranger's own arrows. */
  shards(world, { count, share, range, around, like }, event) {
    const origin = originOf(world, event), from = world.actors.get(event.targetId);
    const start = Math.atan2(world.aim.x, world.aim.z);
    const ways = around ? Array.from({ length: count }, (_, i) => ({ x: Math.sin(start + i * TURN / count), z: Math.cos(start + i * TURN / count) }))
      : enemiesNear(world, origin, range, event.targetId).slice(0, count).map((enemy) => aimDirection(origin, enemy));
    const clear = !from || from === world.hero ? 0 : CLEAR_OF[from.boss ? "boss" : from.elite ? "elite" : "ordinary"];
    for (const { x, z } of ways) {
      world.shoot({ team: "hero", attackerId: "hero", kind: like === "shot" && world.data.classId === "ranger" ? "ranger" : "shard",
        x: origin.x + x * clear, z: origin.z + z * clear, dx: x, dz: z, speed: 16, range, damage: world.stats.damage * share,
        depth: (event.depth ?? 0) + 1 });
    }
  },
  /** Strengthens the next hit. */
  empower(world, { damage, duration }, event, source) { world.bonuses.prepare(damage, duration, source.id); },
  ward(world, { share, duration }) { world.bonuses.raiseWard(world.stats.health * share, duration); },
  shell(world, { gold }, event, source) { world.bonuses.raiseShell(gold, source.id); },
  gold(world, { amount }, event, source) {
    world.hero.gold = (world.hero.gold ?? 0) + amount;
    world.bus.emit("vault:gold", { amount, gold: world.hero.gold, ...originOf(world, event), source: source.id });
  },
  /** The next dodge is ready at once. */
  refresh(world) { world.dodge.cooldown = 0; },
  cooldowns(world, { seconds }) {
    const { cooldowns } = world.skills;
    for (const slot of Object.keys(cooldowns)) {
      cooldowns[slot] -= seconds;
      if (cooldowns[slot] <= 1e-9) delete cooldowns[slot];
    }
  },
};

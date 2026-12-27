/** Bonuses to damage add up, never multiply, and stop here. A prepared next hit counts toward the same limit. */
export const MAX_BONUS = 1.5;

const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const has = (world, id, ...kinds) => kinds.some((kind) => world.statuses.get(id, kind));
const share = (hero, stats) => hero.hp / stats.health;

/** What a trigger or bonus can ask of an enemy. */
export const STATES = {
  burn: (world, { id }) => has(world, id, "burn"),
  held: (world, { id }) => has(world, id, "root", "slow"),
  mark: (world, { id }) => has(world, id, "mark"),
  stagger: (world, { id }) => has(world, id, "stagger"),
};

/** Each answers how many times a bonus applies to this blow: `true` is once. */
export const CONDITIONS = {
  burning: ({ world, target }) => STATES.burn(world, target),
  held: ({ world, target }) => STATES.held(world, target),
  staggered: ({ world, target }) => STATES.stagger(world, target),
  hunted: ({ world, target }) => STATES.held(world, target) || STATES.mark(world, target),
  unhunted: (blow) => !CONDITIONS.hunted(blow),
  fresh: ({ target }) => target.hp >= target.maxHp,
  wounded: ({ target }, { below }) => target.hp < target.maxHp * below,
  far: ({ world, target }, { from }) => distance(world.hero, target) >= from,
  low: ({ world }, { below }) => share(world.hero, world.stats) < below,
  unhurt: ({ world, bonuses }, { seconds }) => world.time - bonuses.struckAt >= seconds,
  unstruck: ({ world }) => !world.zone.blows,
  gold: ({ world }, { per }) => Math.floor((world.hero.gold ?? 0) / per),
  crowd: ({ world }, { radius }) => world.enemies.filter((enemy) => enemy.hp > 0 && distance(world.hero, enemy) <= radius).length,
};

/**
 * What the build does to damage while it is dealt or taken. The ward and the prepared hit belong to this world only.
 * Uses left in a zone, and the blows taken there, are saved with the zone.
 */
export function createBonuses(world) {
  const state = {
    ward: null, prepared: null, struckAt: -Infinity,

    /** Counts a use against an effect's limit for this zone. False once it is used up. */
    spend(id, limit) {
      if (!limit) return true;
      const spent = world.zone.spent ??= {};
      if ((spent[id] ?? 0) >= limit) return false;
      spent[id] = (spent[id] ?? 0) + 1;
      return true;
    },

    /** Wards do not add up: the stronger one stays. */
    raiseWard(amount, duration) {
      const left = state.ward?.until > world.time ? state.ward.amount : 0;
      state.ward = { amount: Math.max(left, amount), until: world.time + duration };
      world.bus.emit("vault:ward:raised", { amount: state.ward.amount, duration });
    },

    prepare(damage, duration, source) {
      const current = state.prepared?.until > world.time && state.prepared.usedAt === undefined ? state.prepared.damage : 0;
      state.prepared = { damage: Math.max(current, damage), until: world.time + duration };
      world.bus.emit("vault:prepared", { damage: state.prepared.damage, duration, source });
    },

    dealt({ amount, overTime }, target) {
      let bonus = 0;
      const blow = { world, target, bonuses: state };
      for (const { bonuses = [] } of world.build.entries) for (const entry of bonuses) {
        const added = entry.damage * CONDITIONS[entry.when](blow, entry);
        bonus += entry.most === undefined ? added : Math.min(entry.most, added);
      }
      const next = state.prepared;
      // One blow may land on several enemies at once. The prepared bonus covers them all, then it is gone.
      if (!overTime && next && next.until >= world.time && (next.usedAt ?? world.time) === world.time) {
        bonus += next.damage;
        if (next.usedAt === undefined) world.bus.emit("vault:prepared:used", { damage: next.damage, targetId: target.id, x: target.x, z: target.z });
        next.usedAt = world.time;
      }
      return amount * (1 + Math.min(MAX_BONUS, bonus));
    },

    taken({ amount, overTime }) {
      const { hero, bus, build, stats, time } = world;
      let left = amount * (1 + build.entries.reduce((sum, { taken = 0 }) => sum + taken, 0));
      if (state.ward) {
        const held = state.ward.until >= time ? Math.min(left, state.ward.amount) : 0;
        left -= held;
        state.ward.amount -= held;
        const broken = state.ward.amount <= 0;
        if (held > 0) bus.emit("vault:ward:struck", { amount: held, left: state.ward.amount, broken });
        if (broken || state.ward.until < time) state.ward = null;
      }
      for (const { id, toll } of build.entries) {
        if (!toll || !(hero.gold > 0)) continue;
        const paid = Math.min(Math.ceil(left * toll.share * toll.gold), hero.gold);
        hero.gold -= paid;
        left -= Math.min(left * toll.share, paid / toll.gold);
        if (paid) bus.emit("vault:gold", { amount: -paid, gold: hero.gold, x: hero.x, z: hero.z, source: id });
      }
      if (left > 0 && !overTime) {
        state.struckAt = time;
        world.zone.blows = (world.zone.blows ?? 0) + 1;
      }
      if (left < hero.hp) return left;
      for (const { id, lastStand } of build.entries) {
        if (!lastStand || (hero.gold ?? 0) < (lastStand.gold ?? 0) || !state.spend(id, lastStand.perZone)) continue;
        if (lastStand.gold) hero.gold -= lastStand.gold;
        const health = Math.max(1, stats.health * lastStand.health);
        if (hero.hp < health) world.runtime.health.heal("hero", health - hero.hp, id);
        bus.emit("vault:last-stand", { source: id, health, gold: lastStand.gold ?? 0, x: hero.x, z: hero.z });
        return Math.max(0, hero.hp - health);
      }
      return left;
    },
  };
  return state;
}

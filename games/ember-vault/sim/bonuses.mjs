import { isOpen } from "./shield.mjs";

/** Bonuses to damage add up, never multiply, and stop here. A prepared next hit counts toward the same limit. */
export const MAX_BONUS = 1.5;
/** After a blow strikes the hero, bonuses do nothing for this long. It keeps every build in need of its dodge. */
export const SHAKEN = 2;
/** Seconds between two hits after which a row of them ends. */
export const ROW = 4;

/** However many drawbacks add up, a blow keeps this share of its strength. */
const LEAST = 0.25;
/** Share of the hero's own speed above which a blow counts as struck on the move. */
const ON_THE_MOVE = 0.4;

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

/** An enemy is spent after its own blow, and while it is knocked open. Staggering it is another matter. */
function isSpent(world, { id }) {
  const state = world.enemyAttacks.get(id);
  return isOpen(state) || Boolean(state?.attack && state.windup <= 0);
}
/** Only an enemy that has turned to strike has a back. */
function isBehind(world, { id, x, z }) {
  const area = world.enemyAttacks.get(id)?.area;
  return Boolean(area) && (world.hero.x - x) * area.dx + (world.hero.z - z) * area.dz < 0;
}
/** Pushing against a wall is standing still. */
const isMoving = ({ pace, stats }) => pace > stats.speed * ON_THE_MOVE;

/** Each answers how many times a bonus applies to this blow: `true` is once. */
export const CONDITIONS = {
  burning: ({ world, target }) => STATES.burn(world, target),
  held: ({ world, target }) => STATES.held(world, target),
  staggered: ({ world, target }) => STATES.stagger(world, target),
  hunted: ({ world, target }) => STATES.held(world, target) || STATES.mark(world, target),
  unhunted: (blow) => !CONDITIONS.hunted(blow),
  recovering: ({ world, target }) => isSpent(world, target),
  ready: ({ world, target }) => !isSpent(world, target),
  behind: ({ world, target }) => isBehind(world, target),
  facing: ({ world, target }) => !isBehind(world, target),
  moving: ({ world }) => isMoving(world),
  still: ({ world }) => !isMoving(world),
  great: ({ target }) => Boolean(target.boss || target.elite),
  lesser: ({ target }) => !target.boss && !target.elite,
  /** The hits before this one. What lands at the same moment is one swing. */
  row: ({ world, bonuses: { row } }, { hits, seconds }) => world.time - row.at <= seconds ? Math.min(hits, row.at === world.time ? row.before : row.hits) : 0,
  fresh: ({ target }) => target.hp >= target.maxHp,
  wounded: ({ target }, { below }) => target.hp < target.maxHp * below,
  far: ({ world, target }, { from }) => distance(world.hero, target) >= from,
  low: ({ world }, { below }) => share(world.hero, world.stats) < below,
  unhurt: ({ world, bonuses }, { seconds }) => world.time - bonuses.struckAt >= seconds,
  unstruck: ({ world }) => !world.zone.blows,
  gold: ({ world }, { per }) => Math.floor((world.hero.gold ?? 0) / per),
  /** A lone enemy is no crowd, so this never helps against a guardian by itself. */
  crowd: ({ world }, { radius }) => Math.max(0, world.enemies.filter((enemy) => enemy.hp > 0 && distance(world.hero, enemy) <= radius).length - 1),
};

/**
 * What the build does to damage while it is dealt or taken. Ward, shell and prepared hit belong to this world only.
 * Uses left in a zone, and the blows taken there, are saved with the zone.
 */
export function createBonuses(world) {
  const state = {
    ward: null, prepared: null, struckAt: -Infinity, evadedAt: -Infinity, shell: null, row: { hits: 0, before: 0, at: -Infinity },

    get shaken() { return world.time - state.struckAt < SHAKEN; },

    /** Counts a use against an effect's limit for this zone, or for the run. False once it is used up. */
    spend(id, limit, holder = world.zone) {
      if (!limit) return true;
      const spent = holder.spent ??= {};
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

    /** The next blow breaks the shell and costs gold instead of health, if the hero has that much. */
    raiseShell(gold, source) {
      if (state.shell) return;
      state.shell = { gold, source };
      world.bus.emit("vault:shell:raised", { gold, source });
    },

    /** A counter multiplies the blow itself. What the build adds comes on top and is not multiplied again. */
    dealt({ amount, overTime, counter }, target) {
      const weight = counter ? world.stats.counterDamage : 1, { shaken, row } = state;
      let bonus = 0, drawback = 0;
      const blow = { world, target, bonuses: state };
      for (const { bonuses = [] } of world.build.entries) for (const entry of bonuses) {
        const added = Math.min(entry.most ?? Infinity, entry.damage * CONDITIONS[entry.when](blow, entry));
        if (added < 0) drawback += added; else bonus += added;
      }
      // One swing through a crowd is one hit in the row.
      if (!overTime && row.at !== world.time) {
        const before = world.time - row.at <= ROW ? row.hits : 0;
        state.row = { hits: before + 1, before, at: world.time };
      }
      if (shaken) return amount * Math.max(LEAST, weight + drawback);
      const next = state.prepared;
      // One blow may land on several enemies at once. The prepared bonus covers them all, then it is gone.
      if (!overTime && next && next.until >= world.time && (next.usedAt ?? world.time) === world.time) {
        bonus += next.damage;
        if (next.usedAt === undefined) world.bus.emit("vault:prepared:used", { damage: next.damage, targetId: target.id, x: target.x, z: target.z });
        next.usedAt = world.time;
      }
      return amount * Math.max(LEAST, weight + drawback + Math.min(MAX_BONUS, bonus));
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
      if (state.shell && !overTime && left > 0 && hero.gold >= state.shell.gold) {
        const { gold, source } = state.shell;
        state.shell = null;
        hero.gold -= gold;
        bus.emit("vault:shell:broken", { gold, amount: left, x: hero.x, z: hero.z, source });
        left = 0;
      }
      if (left > 0 && !overTime) {
        state.struckAt = time;
        state.row = { hits: 0, before: 0, at: -Infinity };
        world.zone.blows = (world.zone.blows ?? 0) + 1;
        const cost = build.entries.reduce((sum, { goldLoss = 0 }) => sum + goldLoss, 0), lost = Math.ceil((hero.gold ?? 0) * cost);
        if (lost) {
          hero.gold -= lost;
          bus.emit("vault:gold:lost", { amount: lost, gold: hero.gold, x: hero.x, z: hero.z });
        }
      }
      if (left < hero.hp) return left;
      // What works once in the whole run is kept for when nothing else helps.
      for (const { id, lastStand } of build.entries.filter((entry) => entry.lastStand).sort((a, b) => (a.lastStand.perRun ?? 0) - (b.lastStand.perRun ?? 0))) {
        if ((hero.gold ?? 0) < (lastStand.gold ?? 0) || time - state.evadedAt > (lastStand.within ?? Infinity)) continue;
        if (!state.spend(id, lastStand.perZone) || !state.spend(id, lastStand.perRun, world.data)) continue;
        if (lastStand.gold) hero.gold -= lastStand.gold;
        const health = Math.max(1, stats.health * lastStand.health);
        if (hero.hp < health) world.heal(health - hero.hp, id);
        bus.emit("vault:last-stand", { source: id, health, gold: lastStand.gold ?? 0, x: hero.x, z: hero.z });
        return Math.max(0, hero.hp - health);
      }
      return left;
    },
  };
  return state;
}

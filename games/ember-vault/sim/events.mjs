import { clearLine, RISE } from "../combat.mjs";
import { OATHS } from "../loot-data.mjs";
import { suitsBuild } from "../rules.mjs";
import { blocked, cellAt, worldAt } from "../zone.mjs";
import { createEnemy } from "./enemies.mjs";

/** Enemies in each wave of an ambush, by floor. From the second floor on, an elite leads the last one. */
const WAVES = [[3, 4], [3, 4, 4], [4, 4, 5]];
/** The next wave comes when this many of the last are left, so there is no lull to wait for. */
const STRAGGLERS = 1;
/** Cells from the chest at which a wave comes up, and metres it leaves around the hero and between its own. */
const RING = { from: 1.5, to: 5.5, hero: 3, apart: 1.8 };

/** A champion stands asleep until the hero is `wakes` metres away or strikes it. `health` counts common enemies. */
const CHAMPION = { wakes: 7, health: 5, damage: 1.5, xp: 40, staggerLimit: 45 };
const CHAMPIONS = ["The Unrelieved Watchman", "The King's Last Knight", "The Vault's Debtor"];

/** Oaths a shrine holds. One can be sworn. */
const SHRINE_OATHS = 3;

/** Whoever and whatever waits at the events of a new zone. An older save gets them when it is opened. */
export function prepareEvents({ data, floor, build, rng }) {
  const { zone, player } = data, level = floor.floor, multiplier = build.stats.enemyMultiplier;
  zone.eventStates = {};
  for (const { id, kind, cell } of floor.events ?? []) {
    const point = worldAt(cell);
    if (kind === "champion") {
      const { hp, damage, ...enemy } = createEnemy({ id: `${id}-champion`, elite: true, point, level, multiplier });
      const common = createEnemy({ id, kind: "husk", point, level, multiplier }), health = common.hp * (CHAMPION.health + level);
      zone.enemies.push({ ...enemy, hp: health, maxHp: health, damage: common.damage * CHAMPION.damage, xp: CHAMPION.xp,
        staggerLimit: CHAMPION.staggerLimit, name: CHAMPIONS[level - 1], champion: true, asleep: true, event: id });
    }
    if (kind === "shrine") {
      const oaths = rng.shuffle(OATHS.filter((oath) => !player.oaths?.includes(oath.id) && suitsBuild(oath.boon, { classId: data.classId, entries: build.entries })));
      zone.offers.push({ id, kind: "event", event: id, x: point.x, z: point.z, closed: false,
        choices: oaths.slice(0, SHRINE_OATHS).map((oath) => ({ id: oath.id, price: 0, taken: false })) });
    }
  }
}

/**
 * The events of the zone while it is played. `zone.eventStates` holds "active" or "used" for each that has begun, and
 * the enemies of an event carry its id, so a saved game goes on in the middle of a fight. Rewards belong to the
 * session, which hears `vault:event:end`.
 */
export function createEvents(world) {
  const { floor, zone, hero, bus } = world, states = zone.eventStates ??= {};
  const events = (floor.events ?? []).map(({ id, kind, cell, radius }) => ({ id, kind, radius, cell, ...worldAt(cell) }));
  const foes = (event) => zone.enemies.filter((enemy) => enemy.event === event.id);
  const away = ({ x, z }) => Math.hypot(x - hero.x, z - hero.z);
  const tell = (what, { id, kind, x, z }, more) => bus.emit(`vault:event:${what}`, { id, kind, x, z, ...more });

  function start(event) {
    states[event.id] = "active";
    tell("start", event);
  }
  function finish(event) {
    states[event.id] = "used";
    tell("end", event);
  }

  /** Open ground around the chest that the hero can walk to, as spread out as it can be and never on a trap. */
  function places(event, count) {
    const { x, y } = event.cell, reach = Math.ceil(RING.to), field = world.navigation.field(), open = [];
    for (let j = -reach; j <= reach; j++) for (let i = -reach; i <= reach; i++) {
      const far = Math.hypot(i, j), cell = { x: x + i, y: y + j }, point = worldAt(cell);
      if (far < RING.from || far > RING.to || blocked(floor, cell.x, cell.y) || world.hazards.under(point)) continue;
      if (field.costAt(cell.x, cell.y) < 14 && away(point) >= RING.hero) open.push(point);
    }
    const chosen = [];
    while (chosen.length < count && open.length) {
      const room = (point) => Math.min(6, ...chosen.map((other) => Math.hypot(other.x - point.x, other.z - point.z)));
      const [point] = chosen.length ? [...open].sort((a, b) => room(b) - room(a)) : [world.rng.pick(open)];
      if (chosen.length && room(point) < RING.apart) break;
      chosen.push(point);
      open.splice(open.indexOf(point), 1);
    }
    return chosen;
  }

  function raise(event, wave) {
    const waves = WAVES[floor.floor - 1], last = wave === waves.length - 1;
    for (const [i, point] of places(event, waves[wave]).entries()) {
      const enemy = createEnemy({ id: `${event.id}-${wave}-${i}`, elite: last && floor.floor > 1 && i === 0, point, level: floor.floor, multiplier: world.stats.enemyMultiplier });
      world.join({ ...enemy, event: event.id, wave, rise: RISE + i * 0.12, timer: 0.3 + i * 0.25 });
    }
    tell("wave", event, { wave: wave + 1, of: waves.length });
  }

  const RULES = {
    ambush(event) {
      const all = foes(event), left = all.filter(({ hp }) => hp > 0).length;
      const wave = Math.max(-1, ...all.map((enemy) => enemy.wave)), more = wave < WAVES[floor.floor - 1].length - 1;
      if (more && left <= STRAGGLERS) raise(event, wave + 1);
      else if (!more && !left) finish(event);
    },
    champion(event) {
      const [champion] = foes(event);
      if (champion && champion.hp <= 0) finish(event);
    },
  };

  return {
    update() {
      for (const event of events) {
        if (states[event.id] === "active") RULES[event.kind]?.(event);
        else if (event.kind === "champion" && !states[event.id]) {
          const [champion] = foes(event);
          if (!champion || !(champion.hp < champion.maxHp || (away(champion) < CHAMPION.wakes && clearLine(floor, champion, hero)))) continue;
          delete champion.asleep;
          start(event);
        }
      }
    },
    /** The sealed chest within reach that has not been touched, or null. Only the player breaks a seal. */
    get sealed() {
      return events.find((event) => event.kind === "ambush" && !states[event.id] && away(event) < event.radius) ?? null;
    },
    begin(id) {
      const event = this.sealed;
      if (event?.id !== id) return false;
      start(event);
      return true;
    },
    /** A shrine is spent once an oath is sworn at it. */
    close(id) {
      const event = events.find((entry) => entry.id === id);
      if (event && states[id] !== "used") finish(event);
    },
    /** The champion that is awake and fighting, or null. */
    get champion() { return zone.enemies.find((enemy) => enemy.champion && !enemy.asleep && enemy.hp > 0) ?? null; },
  };
}

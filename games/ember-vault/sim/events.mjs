import { clearLine, RISE } from "../combat.mjs";
import { OATHS } from "../loot-data.mjs";
import { suitsBuild } from "../rules.mjs";
import { blocked, cellAt, worldAt } from "../zone.mjs";
import { AFFIXES, createEnemy, enemyPower, nameElite } from "./enemies.mjs";
import { WAVES } from "./packs.mjs";
import { createTrials } from "./trials.mjs";

/** The next wave comes when this many of the last are left, so there is no lull to wait for. */
const STRAGGLERS = 1;
/** Cells from the chest at which a wave comes up, and metres it leaves around the hero and between its own. */
const RING = { from: 1.5, to: 5.5, hero: 3, apart: 1.8 };

/** A champion stands asleep until the hero is this many metres away or strikes it. */
const WAKES = 7;
const CHAMPIONS = ["The Unrelieved Watchman", "The King's Last Knight", "The Vault's Debtor"];

/** Oaths a shrine holds. One can be sworn. */
const SHRINE_OATHS = 3;

/** Whoever and whatever waits at the events of a new zone. An older save gets them when it is opened. */
export function prepareEvents({ data, floor, build, rng }) {
  const { zone, player } = data, level = floor.floor;
  zone.eventStates = {};
  for (const { id, kind, cell } of floor.events ?? []) {
    const point = worldAt(cell);
    if (kind === "champion") {
      const enemy = createEnemy({ id: `${id}-champion`, elite: true, champion: true, point, level, power: enemyPower(build.stats) });
      zone.enemies.push({ ...enemy, name: CHAMPIONS[level - 1], asleep: true, event: id });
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
    trials.start(event);
    tell("start", event);
  }
  /** `more` may say that a trial was `lost`, or that its reward lies somewhere else. */
  function finish(event, more) {
    states[event.id] = "used";
    tell("end", event, more);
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

  function raise(event, wave, of = WAVES[floor.floor].length) {
    const waves = WAVES[floor.floor], ranks = world.rng.pick(waves[wave % of]);
    for (const [i, point] of places(event, ranks.length).entries()) {
      const kind = ranks[i], enemy = createEnemy({ id: `${event.id}-${wave}-${i}`, kind, elite: kind === "elite", point, level: floor.floor, power: enemyPower(world.stats) });
      if (enemy.elite) nameElite(enemy, floor.floor, world.rng.pick(AFFIXES));
      world.join({ ...enemy, event: event.id, wave, rise: RISE + i * 0.12, timer: 0.3 + i * 0.25 });
    }
    tell("wave", event, { wave: wave + 1, of });
  }

  const trials = createTrials(world, { foes, raise, places, finish });
  const RULES = {
    ambush(event) {
      const all = foes(event), left = all.filter(({ hp }) => hp > 0).length;
      const wave = Math.max(-1, ...all.map((enemy) => enemy.wave)), more = wave < WAVES[floor.floor].length - 1;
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
        if (states[event.id] === "active") (RULES[event.kind] ?? trials.update)(event);
        else if (event.kind === "champion" && !states[event.id]) {
          const [champion] = foes(event);
          if (!champion || !(champion.hp < champion.maxHp || (away(champion) < WAKES && clearLine(floor, champion, hero)))) continue;
          delete champion.asleep;
          start(event);
        }
      }
    },
    /** The sealed chest or the trial within reach that has not been touched, or null. Only the player begins one. */
    get sealed() {
      const event = events.find((entry) => !states[entry.id] && away(entry) < entry.radius && (entry.kind === "ambush" || trials.terms(entry)));
      return event ? { ...event, ...trials.terms(event) } : null;
    },
    /** Follow the marked enemy even after saving and returning to the floor. */
    get bellLeader() {
      const bell = events.find(({ kind, id }) => kind === "bell" && states[id] === "active");
      const leader = bell && world.actors.get(bell.id + "-leader");
      return leader?.hp > 0 ? leader : null;
    },
    /** The trial that is going on and what the hero needs to know of it, or null. */
    get trial() {
      for (const event of events) {
        const progress = states[event.id] === "active" && trials.progress(event);
        if (progress) return progress;
      }
      return null;
    },
    begin(id) {
      if (this.sealed?.id !== id) return false;
      start(events.find((event) => event.id === id));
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

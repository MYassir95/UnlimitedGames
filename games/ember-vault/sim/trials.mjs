import { RISE } from "../combat.mjs";
import { blocked, cellAt, worldAt } from "../zone.mjs";
import { AFFIXES, createEnemy, enemyPower, nameElite } from "./enemies.mjs";

/** The light of a vigil: how far it reaches in metres, how long it must be kept, how long it burns alone and what a blow to the hero takes from it, in seconds. */
export const VIGIL = { radius: 4.5, keep: 20, alone: 3, blow: 2.2, apart: 5 };
/** The waves of a chest that a trial uses. No elite leads any of them, so it is about reading blows and not about length. */
export const TRIAL_WAVES = 2;
/** Cells around the marked pack in which its new leader comes up. */
const JOINS = 3;

/** What the prompt says before anything is accepted. It names the whole bargain. */
export const TERMS = {
  ring: { title: "Enter the unbroken ring", note: "Two waves, and not one blow may touch you. Prize: a rare find" },
  vigil: { title: "Light the last vigil", note: `${VIGIL.keep} seconds in its light. Each blow dims it. Prize: a rare find` },
  bell: { title: "Toll the grave bell", note: "An elite joins the nearest pack. Kill it for a rare find" },
};
/** Where the prize of a vigil lies: before the brazier, not in it. */
const BEFORE = 1.7;

/**
 * The bargains a hero can accept, each once. What one needs to remember is `zone.trials[id]`, plain numbers that are saved
 * with the zone. A trial that is lost pays nothing, and whoever it called stays to fight.
 */
export function createTrials(world, { foes, raise, places, finish }) {
  const { zone, floor, hero } = world, saved = zone.trials ??= {};
  const away = ({ x, z }) => Math.hypot(x - hero.x, z - hero.z);
  const waveOf = (event) => Math.max(-1, ...foes(event).map((enemy) => enemy.wave ?? -1));
  const left = (event) => foes(event).filter(({ hp }) => hp > 0).length;

  /** The pack the hero would reach first. One that already follows a bell or a chest does not count. */
  function nextPack() {
    const field = world.navigation.field();
    const cost = (enemy) => { const { x, y } = cellAt(enemy.x, enemy.z); return field.costAt(x, y); };
    const [first] = zone.enemies.filter(({ hp, event, id }) => hp > 0 && !event && id.startsWith("pack-"))
      .map((enemy) => ({ enemy, far: cost(enemy) })).filter(({ far }) => Number.isFinite(far)).sort((a, b) => a.far - b.far).map(({ enemy }) => enemy);
    return first;
  }

  /** Open ground beside the first of a pack, for the one who will lead it. */
  function besides(first) {
    const center = cellAt(first.x, first.z), open = [];
    for (let j = -JOINS; j <= JOINS; j++) for (let i = -JOINS; i <= JOINS; i++) {
      const cell = { x: center.x + i, y: center.y + j }, point = worldAt(cell);
      if (blocked(floor, cell.x, cell.y) || world.hazards.under(point) || !Number.isFinite(world.navigation.field().costAt(cell.x, cell.y))) continue;
      if (zone.enemies.every((enemy) => enemy.hp <= 0 || Math.hypot(enemy.x - point.x, enemy.z - point.z) > 1.8)) open.push(point);
    }
    return open.length ? world.rng.pick(open) : { x: first.x, z: first.z };
  }

  function lead(event) {
    const first = nextPack(), point = first ? besides(first) : places(event, 1)[0] ?? worldAt(event.cell);
    // With nobody left to hear the bell, it calls up a pack of its own.
    if (!first) raise(event, 0, 1);
    const enemy = createEnemy({ id: `${event.id}-leader`, kind: "elite", elite: true, point, level: floor.floor, power: enemyPower(world.stats) });
    nameElite(enemy, floor.floor, world.rng.pick(AFFIXES));
    world.join({ ...enemy, event: event.id, rise: RISE, timer: 0.5 });
  }

  const START = {
    ring: () => ({ blows: zone.blows ?? 0 }),
    vigil: () => ({ kept: 0, flame: VIGIL.alone, at: world.time, rested: VIGIL.apart, blows: zone.blows ?? 0 }),
    bell: () => ({}),
  };
  function lose(event, trial) {
    trial.lost = 1;
    finish(event, { lost: true });
  }

  const RULES = {
    ring(event, trial) {
      if ((zone.blows ?? 0) > trial.blows) return lose(event, trial);
      const wave = waveOf(event), more = wave < TRIAL_WAVES - 1, standing = left(event);
      if (more && standing <= 1) raise(event, wave + 1, TRIAL_WAVES);
      else if (!more && !standing) finish(event);
    },
    vigil(event, trial) {
      // The clock of the fight is saved too. A step is never longer than this, whatever a damaged save says.
      const dt = Math.min(0.1, Math.max(0, world.time - trial.at)), inside = away(event) <= VIGIL.radius;
      trial.at = world.time;
      trial.flame = Math.min(VIGIL.alone, trial.flame + (inside ? dt : -dt)) - VIGIL.blow * Math.max(0, (zone.blows ?? 0) - trial.blows);
      trial.blows = zone.blows ?? 0;
      trial.rested += dt;
      if (inside) trial.kept += dt;
      if (trial.flame <= 0) return lose(event, trial);
      if (trial.kept >= VIGIL.keep) return finish(event, { z: worldAt(event.cell).z - BEFORE });
      // They keep coming, so killing fast makes it easier but never empty.
      if (left(event) <= 1 && trial.rested >= VIGIL.apart) {
        trial.rested = 0;
        raise(event, waveOf(event) + 1, TRIAL_WAVES);
      }
    },
    bell(event) {
      const leader = foes(event).find(({ id }) => id === `${event.id}-leader`);
      if (!leader) lead(event);
      else if (leader.hp <= 0) finish(event, { x: leader.x, z: leader.z });
    },
  };

  return {
    /** The terms of an event that is a trial, or undefined. */
    terms: ({ kind }) => kind === "bell" && !nextPack() ? { ...TERMS.bell, note: "Nobody is left to hear it. An elite and its pack rise here" } : TERMS[kind],
    start(event) {
      if (!START[event.kind]) return;
      saved[event.id] = START[event.kind]();
      if (event.kind === "bell") lead(event);
    },
    update(event) {
      if (!RULES[event.kind]) return;
      const trial = saved[event.id];
      // Whatever a damaged save lost, the trial begins again with what is left of its enemies.
      if (!trial || Object.keys(START[event.kind]()).some((key) => !Number.isFinite(trial[key]))) saved[event.id] = START[event.kind]();
      RULES[event.kind](event, saved[event.id]);
    },
    /** What the hero needs to know while a trial goes on: how much is done, from 0 to 1, and whether it is about to fail. */
    progress(event) {
      const trial = saved[event.id];
      if (event.kind === "vigil" && trial) return { kind: "vigil", share: trial.kept / VIGIL.keep, seconds: Math.ceil(VIGIL.keep - trial.kept), failing: away(event) > VIGIL.radius, flame: trial.flame / VIGIL.alone };
      if (event.kind === "ring" && trial) return { kind: "ring", left: left(event), wave: waveOf(event) + 1, of: TRIAL_WAVES };
      return null;
    },
  };
}

import { inTheFight } from "./director.mjs";
import { isOpen } from "../sim/shield.mjs";
import { standingState } from "./hud-state.mjs";

/** Below this share of health the player is told that it does not come back by itself. */
const HURT = 0.4;
/** Metres from a glowing trap at which it is explained. */
const TRAP = 7;
/** Metres from a sleeping champion at which the player can still turn round. */
const CHAMPION = 12;
/** Metres walked before the keys for walking have been understood. */
const WALKED = 4;
/** Seconds a lesson stays at least, so nothing flashes up unread, that it stays after it was followed, and between two of them. */
export const LEAST = 2.5, LEARNT = 0.9, BREAK = 4;

// A counter can expire before even the minimum reading time. Its opening sets its entire lifetime.
const COUNTER = { id: "counter", when: ({ open }) => open, until: ({ counters }) => counters > 0 };

/**
 * What a new player is told, each thing once and when it first matters. When several apply, the first here is shown.
 * `when` and `until` read the facts of `createObserver`. A lesson ends when the player has done what it asks (`until`),
 * after `stay` seconds, or when it is put away. One whose words stop being true (`holds`) goes at once and comes again
 * another time. `yields` gives its place to any other.
 */
export const LESSONS = [
  COUNTER,
  { id: "overreach", stay: 6, when: ({ exposed }) => exposed },
  { id: "silence", stay: 8, when: ({ silent }) => silent },
  { id: "shaken", stay: 8, when: ({ shaken }) => shaken },
  { id: "dodge", stay: 16, when: ({ fighting }) => fighting, until: ({ evades }) => evades > 0 },
  { id: "block", stay: 14, when: ({ fighting, warden }) => warden && fighting, until: ({ timed }) => timed > 0 },
  { id: "broken", stay: 6, when: ({ broken }) => broken },
  { id: "round", stay: 8, when: ({ bypassed }) => bypassed === "round" },
  { id: "behind", stay: 8, when: ({ bypassed }) => bypassed === "behind" },
  { id: "hurt", stay: 8, when: ({ health }) => health < HURT },
  ...["ledge", "blades", "vent"].map((kind) => ({ id: kind, stay: 10, when: ({ trap }) => trap === kind })),
  { id: "shield", stay: 9, when: ({ blocked }) => blocked },
  { id: "champion", stay: 9, when: ({ champion }) => champion },
  { id: "stagger", stay: 9, when: ({ stagger }) => stagger > 0 },
  { id: "ultimate", stay: 12, when: ({ ultimate }) => ultimate, holds: ({ ultimate }) => ultimate, until: ({ cast }) => cast.has("ultimate") },
  { id: "skill", stay: 12, when: ({ skill }) => Boolean(skill), holds: ({ skill }) => Boolean(skill), until: ({ cast }) => ["secondary", "skill1", "skill2"].some((slot) => cast.has(slot)) },
  { id: "points", stay: 14, when: ({ points, fighting, guardian }) => points > 0 && !fighting && !guardian, until: ({ spent }) => spent },
  { id: "basics", stay: Infinity, yields: true, when: () => true, until: ({ walked, struck }) => walked > WALKED && struck },
];

/** Keeps the facts that lessons turn on: some hold right now, others are whether the player has ever done something. */
export function createObserver(bus) {
  const fresh = () => ({ evades: 0, cast: new Set(), struck: false, spent: false, walked: 0, blocked: false, timed: 0, counters: 0 });
  const done = fresh();
  let bypassed = null, open = null;
  let at = null, points = 0;
  bus.on("vault:lessons:reset", () => {
    Object.assign(done, fresh());
    at = bypassed = open = null;
    points = 0;
  });
  bus.on("vault:evaded", ({ blocked }) => { if (!blocked) done.evades++; });
  bus.on("vault:skill:land", ({ slot }) => { done.cast.add(slot); });
  bus.on("vault:enemy:block", ({ ward }) => { done.blocked ||= !ward; });
  bus.on("vault:attack:start", ({ attackerId }) => { if (attackerId === "hero") done.struck = true; });
  bus.on("vault:shield:timed", () => { done.timed++; });
  bus.on("vault:shield:counter", () => { done.counters++; });
  bus.on("vault:shield:bypass", ({ reason }) => { bypassed = reason; });
  bus.on("vault:enemy:open", ({ id }) => { open = id; });
  bus.on("vault:zone:entered", () => { at = null; points = 0; bypassed = open = null; });
  return (world) => {
    const { hero, zone, stats, skills, statuses } = world, foes = inTheFight(world);
    if (at) done.walked += Math.hypot(hero.x - at.x, hero.z - at.z);
    at = { x: hero.x, z: hero.z };
    if (hero.points < points) done.spent = true;
    points = hero.points;
    const ready = (slot) => Boolean(skills.table[slot]?.land) && hero.focus >= skills.table[slot].cost && !skills.cooldowns[slot];
    const guardian = zone.arenaLocked && zone.boss.hp > 0, opening = world.enemyAttacks.get(open);
    return {
      ...done, points, guardian, warden: Boolean(world.shield), broken: world.shield?.broken > 0, bypassed, open: isOpen(opening) && Boolean(opening.counter) && world.actors.get(open)?.hp > 0, exposed: isOpen(opening) && Boolean(opening.exposed), trap: world.hazards.glowing(hero, TRAP),
      champion: zone.enemies.some((enemy) => enemy.asleep && Math.hypot(enemy.x - hero.x, enemy.z - hero.z) < CHAMPION), fighting: foes.some(({ boss }) => !boss), health: hero.hp / stats.health,
      stagger: guardian ? statuses.buildup.get(zone.boss.id) ?? 0 : 0, silent: standingState(world, 1).silent, shaken: guardian && world.bonuses.shaken,
      skill: ["secondary", "skill1", "skill2"].find(ready) ?? null, ultimate: ready("ultimate"),
    };
  };
}

/** Which lesson is on screen. `seen` is kept with the preferences, and `learnt` is called whenever it gains one. */
export function createLessonPlan({ seen, learnt = () => {} }) {
  let current = null, shown = 0, followed = null, rest = 0;

  function end({ keep = true } = {}) {
    if (!current) return;
    if (keep) { seen()[current.id] = true; learnt(current.id); }
    current = followed = null;
    rest = BREAK;
  }
  const next = (facts, lessons = LESSONS) => lessons.find(({ id, when, until }) => !seen()[id] && !until?.(facts) && when(facts));

  return {
    get current() { return current?.id ?? null; },
    /** The player has just done what the lesson asked. It stays a moment to say so. */
    get followed() { return followed !== null; },
    dismiss: () => end(),
    /** A lesson cut short by a new floor or a fall is not learnt, and comes again. */
    clear() { end({ keep: false }); rest = 0; },
    update(dt, facts) {
      // Interrupt even a reading break. An unfinished lesson can return after the opening.
      if (current === COUNTER) {
        if (COUNTER.until(facts) || !COUNTER.when(facts)) end({ keep: COUNTER.until(facts) });
        return;
      }
      if (COUNTER.when(facts) && !COUNTER.until(facts) && !seen()[COUNTER.id]) {
        end({ keep: Boolean(current?.until?.(facts)) });
        current = COUNTER;
        rest = 0;
        return;
      }
      if (current) {
        shown += dt;
        followed ??= current.until?.(facts) ? shown : null;
        const over = followed === null ? shown >= current.stay : shown >= Math.max(LEAST, followed + LEARNT);
        const urgent = current.yields && next(facts, LESSONS.filter((lesson) => lesson !== current));
        if (urgent) { end(); rest = 0; } else if (over) end();
        else if (followed === null && current.holds?.(facts) === false) end({ keep: false });
      } else rest = Math.max(0, rest - dt);
      if (!current && !rest) {
        current = next(facts) ?? null;
        shown = 0;
        followed = null;
      }
    },
  };
}

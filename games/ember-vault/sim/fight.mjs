import { AFTERBURN, SECOND_PHASE } from "../attacks.mjs";
import { createEnemyAttack, DODGE } from "../combat.mjs";
import { ROW, SHAKEN } from "./bonuses.mjs";
import { SHIELD } from "./shield.mjs";
import { isTimer } from "./timers.mjs";

/**
 * A fight as it is saved with the run. Leaving and coming back must not mend a shield, ready a skill, bring back what a
 * wound has silenced or call off a blow that is on its way. So everything with a clock is here, with the clock itself and
 * the place reached in the row of random numbers. Only what the player's hands were doing is left out: the way being walked, a swing, a cast and the dash of a skill.
 */
export function saveFight(world) {
  const { time, lastBlow, aim, velocity, shield, dodge, playerAttack, enemyAttacks, projectiles, areas, fuses, statuses, bonuses, skills, triggers, hazards, rng } = world;
  const { ward, shell, prepared, struckAt, evadedAt, row } = bonuses;
  // JSON has no word for "never" and writes null, which is what the way back expects.
  return JSON.parse(JSON.stringify({ time, rng: rng.getState().state, lastBlow, aim, velocity, guard: shield ?? undefined, dodge, playerAttack,
    // By skill and not by slot, so one that moves to another button is still cooling there.
    cooldowns: Object.fromEntries(Object.entries(skills.cooldowns).map(([slot, seconds]) => [skills.table[slot].id, seconds])),
    bonuses: { ward, shell, prepared, struckAt, evadedAt, row }, triggers: triggers.save(), statuses: statuses.save(), hazards: hazards.save(),
    // Attacks are saved by name, so a later version's changes to them apply.
    enemyAttacks: [...enemyAttacks].map(([id, state]) => [id, { ...state, attack: state.attack?.id ?? null,
      area: state.area && { ...state.area, shape: undefined } }]),
    fuses: fuses.map(({ enemy, attack, x, z }) => ({ enemy: enemy.id, attack: attack.id, x, z })),
    projectiles, areas: areas.filter(({ contacts }) => !contacts) }));
}

const real = Number.isFinite;
const has = (value, ...keys) => Boolean(value) && keys.every((key) => real(value[key]));
/** Seconds or points left of something that never has more than `most`. */
const left = (value, most) => (real(value) && value > 0 ? Math.min(value, most) : 0);
const list = (value) => (Array.isArray(value) ? value : []);

const MEASURES = { circle: ["radius"], cone: ["radius", "angle"], line: ["length", "width"], ring: ["inner", "outer"] };
const isShape = (shape) => has(shape, ...MEASURES[shape?.type] ?? ["type"])
  && list(shape.points).every((point) => Array.isArray(point) && real(point[0]) && real(point[1])) && list(shape.turns).every(real)
  && [shape.points, shape.turns].every((value) => value === undefined || Array.isArray(value));
/** Numbers where there should be numbers, whatever else it holds. */
const sound = (value, ...keys) => keys.every((key) => value[key] === undefined || real(value[key]));

/** The clock a saved fight goes on from. */
export const clockOf = (fight) => (real(fight?.time) && fight.time > 0 ? fight.time : 0);

/**
 * The other way round, for a world that has just been made. A save without a fight starts with everyone at rest, and
 * whatever makes no sense in one is left out, before it can stop the game later. Saves of v0.8.0 hold the same attacks,
 * shield and dodge, and call what a wound has silenced `passives`. A shot of theirs that was in the air is lost.
 */
export function loadFight(world, fight) {
  if (!fight || typeof fight !== "object") return;
  const { time, actors, kinds, shield, dodge, playerAttack, bonuses, skills } = world;
  const past = (value) => (real(value) && value <= time ? value : -Infinity);
  const carries = ({ statuses }) => statuses === undefined || (Array.isArray(statuses) && statuses.every((status) => world.statuses.isSpec(status)));
  const attackOf = (enemy, id) => [...enemy.phase === 2 ? SECOND_PHASE[enemy.kind]?.attacks ?? [] : [], ...kinds[enemy.kind]?.attacks ?? [], AFTERBURN].find((attack) => attack.id === id);

  if (Number.isInteger(fight.rng) && fight.rng >= 0 && fight.rng <= 0xffffffff) world.rng.setState(fight.rng);
  world.lastBlow = past(fight.lastBlow);
  if (has(fight.aim, "x", "z")) world.aim = { x: fight.aim.x, z: fight.aim.z };
  if (has(fight.velocity, "x", "z")) world.velocity = { x: fight.velocity.x, z: fight.velocity.z };
  if (shield && fight.guard) {
    // A tap goes on to the end of its window. After that the shield only stays up for a key that is held.
    const { points, rearm, broken, rest, wanted, elapsed, raised, timed, parried } = fight.guard, up = Boolean(raised) && real(elapsed) && elapsed >= 0;
    Object.assign(shield, { points: left(points, shield.points), raised: up, elapsed: up ? elapsed : 0, timed: up && Boolean(timed), parried: up && Boolean(parried),
      wanted: left(wanted, SHIELD.buffer), rearm: left(rearm, SHIELD.rearm), broken: left(broken, SHIELD.broken), rest: left(rest, SHIELD.regenDelay) });
  }
  if (has(fight.dodge, "cooldown", "dx", "dz")) Object.assign(dodge, { elapsed: real(fight.dodge.elapsed) ? Math.max(0, fight.dodge.elapsed) : Infinity,
    cooldown: left(fight.dodge.cooldown, DODGE.cooldown), dx: fight.dodge.dx, dz: fight.dodge.dz, rewarded: Boolean(fight.dodge.rewarded) });
  if (fight.playerAttack) {
    // The swing itself is gone, so it must not leave its pause behind. A blow that has landed does.
    const { pending, cooldown, last, chainUntil } = fight.playerAttack;
    if (!(pending > 0)) playerAttack.cooldown = left(cooldown, 1);
    if (has(fight.playerAttack, "last", "chainUntil")) Object.assign(playerAttack, { last, chainUntil: Math.min(chainUntil, time + 1) });
  }
  for (const [name, seconds] of Object.entries(fight.cooldowns ?? {})) {
    // Saves up to v0.10.0 name the slot, and what is now on right click was the first skill.
    const slot = Object.keys(skills.table).find((key) => skills.table[key].id === name) ?? (name === "skill1" && skills.table.secondary ? "secondary" : name);
    const most = skills.table[slot]?.cooldown;
    if (most && left(seconds, most)) skills.cooldowns[slot] = left(seconds, most);
  }

  const { ward, shell, prepared, struckAt, evadedAt, row } = fight.bonuses ?? {};
  Object.assign(bonuses, { struckAt: past(struckAt), evadedAt: past(evadedAt) });
  if (has(ward, "amount", "until")) bonuses.ward = { amount: Math.min(ward.amount, world.stats.health), until: Math.min(ward.until, time + 60) };
  if (has(shell, "gold")) bonuses.shell = { gold: Math.max(0, shell.gold), source: shell.source };
  if (has(prepared, "damage", "until")) bonuses.prepared = { ...prepared, until: Math.min(prepared.until, time + 60) };
  if (has(row, "hits", "before", "at")) bonuses.row = { hits: row.hits, before: row.before, at: past(row.at) };
  const { unfocused, momentum, rhythm } = fight.passives ?? {};
  if (unfocused > 0) bonuses.struckAt = time - SHAKEN + left(unfocused, SHAKEN);
  if (momentum > 0 && rhythm > 0) bonuses.row = { hits: momentum, before: momentum, at: time - ROW + left(rhythm, ROW) };

  world.triggers.load(fight.triggers);
  world.statuses.load(fight.statuses);
  world.hazards.load(fight.hazards);
  for (const entry of list(fight.enemyAttacks)) {
    if (!Array.isArray(entry) || !entry[1]) continue;
    const [id, saved] = entry, enemy = actors.get(saved.detached ?? id);
    if (!enemy || enemy === world.hero || !(saved.detached || enemy.hp > 0)) continue;
    // Whatever a behaviour remembers is a number, a flag or the point it walks to.
    const memory = Object.entries(saved).filter(([key, value]) => real(value) || typeof value === "boolean" || (key === "waypoint" && has(value, "x", "z")));
    const state = { ...(saved.detached ? { detached: saved.detached } : createEnemyAttack()), ...Object.fromEntries(memory), cooldown: left(saved.cooldown, 10), opened: left(saved.opened, 10) };
    if (!saved.detached && !Number.isInteger(state.last)) state.last = -1;
    if (saved.attack) {
      const attack = attackOf(enemy, saved.attack);
      if (!attack || !has(saved.area, "x", "z", "dx", "dz") || !real(saved.windup)) continue;
      Object.assign(state, { attack, windup: left(saved.windup, attack.windup), recovery: left(saved.recovery, attack.recovery ?? 0), leap: left(saved.leap, 24),
        area: { ...saved.area, shape: attack.shape } });
    } else if (saved.detached) continue;
    else Object.assign(state, { attack: null, area: null, windup: 0, recovery: 0, leap: 0 });
    world.enemyAttacks.set(id, state);
  }
  for (const { enemy: id, attack: name, x, z } of list(fight.fuses).filter((fuse) => has(fuse, "x", "z"))) {
    const enemy = actors.get(id), attack = enemy && enemy !== world.hero && attackOf(enemy, name);
    if (attack) world.fuses.push({ enemy, attack, x, z });
  }
  for (const shot of list(fight.projectiles)) {
    if (["hero", "enemy"].includes(shot?.team) && has(shot, "x", "z", "dx", "dz", "speed", "remaining", "damage") && carries(shot)
      && (!shot.lane || (real(shot.flight) && has(shot.lane, "x", "z", "dx", "dz") && isShape(shot.lane.shape)))
      && (!shot.pierce || Array.isArray(shot.contacts))) world.projectiles.push(shot);
  }
  for (const area of list(fight.areas)) {
    if (["hero", "enemy"].includes(area?.team) && has(area, "x", "z", "dx", "dz") && isTimer(area) && isShape(area.shape) && sound(area, "damage", "speed", "pull", "shove", "depth")
      && (!area.destination || (has(area.destination, "x", "z") && real(area.speed))) && [area, { statuses: area.bossStatuses }, area.finale ?? {}, area.charged ?? {}].every(carries)
      && (!area.charged || has(area.charged, "arm", "damage"))) world.areas.push(area);
  }
}

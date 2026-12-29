import { AFTERBURN, SECOND_PHASE } from "../attacks.mjs";
import { DODGE } from "../combat.mjs";
import { ROW, SHAKEN } from "./bonuses.mjs";
import { lowerShield, SHIELD } from "./shield.mjs";

/**
 * A fight as it is saved with the run. Leaving and coming back must not mend a shield, ready a skill, bring back what a
 * wound has silenced or call off a blow that is on its way. So everything with a clock is here, and the clock itself.
 * Only what the player's hands were doing is left out: the way being walked, a swing, a cast and the dash of a skill.
 */
export function saveFight(world) {
  const { time, lastBlow, aim, velocity, shield, dodge, playerAttack, enemyAttacks, projectiles, areas, fuses, statuses, bonuses, skills, triggers } = world;
  const { ward, shell, prepared, struckAt, evadedAt, row } = bonuses;
  // JSON has no word for "never" and writes null, which is what the way back expects.
  return JSON.parse(JSON.stringify({ time, lastBlow, aim, velocity, guard: shield ?? undefined, dodge, playerAttack, cooldowns: skills.cooldowns,
    bonuses: { ward, shell, prepared, struckAt, evadedAt, row }, triggers: triggers.save(), statuses: statuses.save(),
    // Attacks are saved by name, so a later version's changes to them apply.
    enemyAttacks: [...enemyAttacks].map(([id, { waypoint, waiting, ...state }]) => [id, { ...state, attack: state.attack?.id ?? null,
      area: state.area && { ...state.area, shape: undefined } }]),
    fuses: fuses.map(({ enemy, attack, x, z }) => ({ enemy: enemy.id, attack: attack.id, x, z })),
    projectiles, areas: areas.filter(({ contacts }) => !contacts) }));
}

const real = Number.isFinite;
const has = (value, ...keys) => Boolean(value) && keys.every((key) => real(value[key]));
/** Seconds or points left of something that never has more than `most`. */
const left = (value, most) => (real(value) && value > 0 ? Math.min(value, most) : 0);
const list = (value) => (Array.isArray(value) ? value : []);

/** The clock a saved fight goes on from. */
export const clockOf = (fight) => (real(fight?.time) && fight.time > 0 ? fight.time : 0);

/**
 * The other way round, for a world that has just been made. A save without a fight starts with everyone at rest, and
 * whatever makes no sense in one is left out. Saves of v0.8.0 hold the same attacks, shield and dodge, and call what a
 * wound has silenced `passives`.
 */
export function loadFight(world, fight) {
  if (!fight || typeof fight !== "object") return;
  const { time, actors, kinds, shield, dodge, playerAttack, bonuses, skills } = world;
  const past = (value) => (real(value) && value <= time ? value : -Infinity);
  const attackOf = (enemy, id) => [...enemy.phase === 2 ? SECOND_PHASE[enemy.kind]?.attacks ?? [] : [], ...kinds[enemy.kind]?.attacks ?? [], AFTERBURN].find((attack) => attack.id === id);

  world.lastBlow = past(fight.lastBlow);
  if (has(fight.aim, "x", "z")) world.aim = { x: fight.aim.x, z: fight.aim.z };
  if (has(fight.velocity, "x", "z")) world.velocity = { x: fight.velocity.x, z: fight.velocity.z };
  if (shield && fight.guard) {
    const { points, rearm, broken, rest } = fight.guard;
    Object.assign(shield, { points: left(points, shield.points), raised: Boolean(fight.guard.raised), parried: Boolean(fight.guard.parried),
      rearm: left(rearm, SHIELD.rearm), broken: left(broken, SHIELD.broken), rest: left(rest, SHIELD.regenDelay) });
    // Nobody holds the key any more.
    lowerShield(shield);
  }
  if (has(fight.dodge, "cooldown", "dx", "dz")) Object.assign(dodge, { elapsed: real(fight.dodge.elapsed) ? Math.max(0, fight.dodge.elapsed) : Infinity,
    cooldown: left(fight.dodge.cooldown, DODGE.cooldown), dx: fight.dodge.dx, dz: fight.dodge.dz, rewarded: Boolean(fight.dodge.rewarded) });
  if (fight.playerAttack) {
    // The swing itself is gone, so it must not leave its pause behind. A blow that has landed does.
    const { pending, cooldown, last, chainUntil } = fight.playerAttack;
    if (!(pending > 0)) playerAttack.cooldown = left(cooldown, 1);
    if (has(fight.playerAttack, "last", "chainUntil")) Object.assign(playerAttack, { last, chainUntil: Math.min(chainUntil, time + 1) });
  }
  for (const [slot, seconds] of Object.entries(fight.cooldowns ?? {})) {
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
  for (const entry of list(fight.enemyAttacks)) {
    if (!Array.isArray(entry) || !entry[1]) continue;
    const [id, saved] = entry, enemy = actors.get(saved.detached ?? id);
    if (!enemy || enemy === world.hero || !(saved.detached || enemy.hp > 0)) continue;
    const state = { ...saved, cooldown: left(saved.cooldown, 10), opened: left(saved.opened, 10) };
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
    if (["hero", "enemy"].includes(shot?.team) && has(shot, "x", "z", "dx", "dz", "speed", "remaining", "damage")
      && (!shot.lane || real(shot.flight)) && (!shot.pierce || Array.isArray(shot.contacts))) world.projectiles.push(shot);
  }
  for (const area of list(fight.areas)) {
    if (["hero", "enemy"].includes(area?.team) && has(area, "x", "z", "dx", "dz", "remaining") && area.shape && (!area.interval || has(area, "interval", "untilTick"))) world.areas.push(area);
  }
}

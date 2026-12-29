import { createArpgRuntime } from "../../../template/src/genres/arpg/runtime.js";
import { ENEMY_ATTACKS } from "../attacks.mjs";
import { createDodge, createHitStop } from "../combat.mjs";
import { createArea, updateAreas } from "./areas.mjs";
import { BEHAVIOURS } from "./behaviours.mjs";
import { createBonuses, SHAKEN } from "./bonuses.mjs";
import { connectDamage, hit } from "./damage.mjs";
import { updateEnemies } from "./enemies.mjs";
import { createEvents } from "./events.mjs";
import { addFocus } from "./focus.mjs";
import { createHazards } from "./hazards.mjs";
import { createControlState, updateHero } from "./hero.mjs";
import { createNavigation, revealMap } from "./navigation.mjs";
import { shoot, updateProjectiles } from "./projectiles.mjs";
import { createShield, SHIELD } from "./shield.mjs";
import { createSkills } from "./skills.mjs";
import { createStatuses } from "./statuses.mjs";
import { connectTriggers } from "./triggers.mjs";

export const STEP = 1 / 60;

/**
 * What the hero has yet to get over. It is saved with the run, so that leaving and coming back never mends a shield,
 * readies a skill or brings back what a wound has silenced. Enemies begin again at rest, which gives time to look around.
 */
export function fightOf({ shield, bonuses, skills, time }) {
  return { shaken: Math.max(0, SHAKEN - (time - bonuses.struckAt)), cooldowns: { ...skills.cooldowns },
    ...(shield && { guard: { points: shield.points, broken: shield.broken } }) };
}
const seconds = (value, most) => (value > 0 ? Math.min(value, most) : 0);
function resumeFight({ shield, bonuses, skills, time }, { shaken, cooldowns = {}, guard } = {}) {
  if (shaken > 0) bonuses.struckAt = time - SHAKEN + seconds(shaken, SHAKEN);
  for (const [slot, left] of Object.entries(cooldowns)) if (skills.table[slot]?.cooldown && left > 0) skills.cooldowns[slot] = seconds(left, skills.table[slot].cooldown);
  if (shield && guard) Object.assign(shield, { points: seconds(guard.points, shield.points), broken: seconds(guard.broken, SHIELD.broken) });
}

/** A single zone. Only data is checkpointed. Everything else is rebuilt at entry. */
export function createWorld({ data, floor, build, bus, rng, kinds = ENEMY_ATTACKS, behaviours = BEHAVIOURS,
  statuses, skills, actions }) {
  const { player: hero, zone } = data;
  hero.focus ??= 0;
  const enemies = [...zone.enemies, zone.boss];
  const actors = new Map(enemies.map((enemy) => [enemy.id, enemy]));
  actors.set("hero", hero);
  const navigation = createNavigation(floor, hero, zone);
  const runtime = createArpgRuntime({ bus, ownerId: "hero", rng: rng.next, progression: {
    level: hero.level, xp: hero.xp, curve: { baseXp: 24, growth: 1.1 },
  } });
  const world = {
    data, floor, zone, hero, enemies, actors, bus, rng, runtime, kinds, behaviours, build,
    navigation, move: navigation.move, controls: createControlState(), velocity: { x: 0, z: 0 }, aim: { x: 0, z: 1 },
    playerAttack: { cooldown: 0, pending: 0 }, enemyAttacks: new Map(), dodge: createDodge(),
    /** Null for whoever carries none. */
    shield: build.hero.shield ? createShield(build.stats.guardPoints) : null,
    projectiles: [], areas: [], fuses: [], lastBlow: -Infinity, hitStop: createHitStop(), deathTimer: 0, time: 0,
    get stats() { return world.build.stats; },
    hit: (request) => hit(world, request),
    shoot: (spec) => shoot(world, spec),
    area: (spec) => createArea(world, spec),
    addFocus: (amount) => addFocus(hero, amount),
    /** Every way the hero recovers health. A build can close it, or close it above a share of full health. */
    heal(amount, source) {
      const { health, noHeal, healCap } = world.stats, room = health * healCap - hero.hp;
      if (hero.hp > 0 && !noHeal && room > 0) runtime.health.heal("hero", Math.min(amount, room), source);
    },
    /** An enemy that arrives while the zone is played. It is saved with the others. */
    join(enemy) {
      zone.enemies.push(enemy);
      enemies.push(enemy);
      actors.set(enemy.id, enemy);
      runtime.health.register({ id: enemy.id, maxHealth: enemy.maxHp, health: enemy.hp });
      bus.emit("vault:enemy:join", { id: enemy.id, kind: enemy.kind, x: enemy.x, z: enemy.z });
    },
    resetControls() { world.controls = createControlState(); world.dodge.wanted = 0; if (world.shield) world.shield.wanted = 0; },
    setBuild(next) {
      const before = world.stats.health;
      world.build = next;
      const maximum = world.stats.health;
      // The same share of a new maximum, so giving a passive back and taking it again never heals.
      hero.hp = Math.min(maximum, before === maximum ? hero.hp : hero.hp / before * maximum);
      runtime.health.register({ id: "hero", maxHealth: maximum, health: hero.hp });
    },
    update(dt, intent = {}) {
      if (world.hitStop.consume(dt)) return "held";
      if (hero.hp <= 0) {
        world.deathTimer -= dt;
        return world.deathTimer <= 0 ? "dead" : "dying";
      }
      world.time += dt;
      const previous = world.statuses.current();
      const { x, z } = hero;
      updateHero(world, dt, intent);
      updateProjectiles(world, dt);
      if (hero.hp > 0) updateAreas(world, dt);
      if (hero.hp > 0) updateEnemies(world, dt);
      if (hero.hp > 0) world.hazards.update();
      if (hero.hp > 0) world.events.update();
      if (hero.hp > 0) world.statuses.update(dt, previous);
      if (hero.x !== x || hero.z !== z) revealMap(world);
      return "played";
    },
    dispose() { disconnectTriggers(); disconnect(); runtime.dispose(); },
  };
  world.statuses = createStatuses(world, statuses);
  world.skills = createSkills(world, skills);
  world.bonuses = createBonuses(world);
  world.hazards = createHazards(world);
  world.events = createEvents(world);
  const disconnect = connectDamage(world);
  const disconnectTriggers = connectTriggers(world, actions);
  world.setBuild(build);
  resumeFight(world, data.fight);
  for (const enemy of enemies) runtime.health.register({ id: enemy.id, maxHealth: enemy.maxHp, health: enemy.hp });
  revealMap(world);
  return world;
}

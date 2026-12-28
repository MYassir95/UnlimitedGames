import { createArpgRuntime } from "../../../template/src/genres/arpg/runtime.js";
import { ENEMY_ATTACKS } from "../attacks.mjs";
import { createDodge, createHitStop } from "../combat.mjs";
import { createArea, updateAreas } from "./areas.mjs";
import { BEHAVIOURS } from "./behaviours.mjs";
import { createBonuses } from "./bonuses.mjs";
import { connectDamage, hit } from "./damage.mjs";
import { updateEnemies } from "./enemies.mjs";
import { createEvents } from "./events.mjs";
import { addFocus } from "./focus.mjs";
import { createHazards } from "./hazards.mjs";
import { createControlState, updateHero } from "./hero.mjs";
import { createNavigation, revealMap } from "./navigation.mjs";
import { shoot, updateProjectiles } from "./projectiles.mjs";
import { createShield } from "./shield.mjs";
import { createSkills } from "./skills.mjs";
import { createStatuses } from "./statuses.mjs";
import { connectTriggers } from "./triggers.mjs";

export const STEP = 1 / 60;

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
      const previousHealth = world.stats.health;
      world.build = next;
      const maximum = world.stats.health;
      hero.hp = Math.min(maximum, hero.hp + Math.max(0, maximum - previousHealth));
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
  for (const enemy of enemies) runtime.health.register({ id: enemy.id, maxHealth: enemy.maxHp, health: enemy.hp });
  revealMap(world);
  return world;
}

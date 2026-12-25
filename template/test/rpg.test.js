import test from "node:test";
import assert from "node:assert/strict";
import { createEventBus } from "../src/core/event-bus.js";
import {
  calculateDamage,
  createAbilitySystem,
  createCombatSystem,
  createHealthSystem,
  createInventorySystem,
  createMetaProgression,
  createProgressionSystem,
  createStatsSystem,
  createStatusEffectSystem,
  intersectsArc2D,
  intersectsCircle2D,
  intersectsCone2D,
  intersectsProjectileCircle,
  pointInCircle,
  rollLootTable,
  xpForLevel,
} from "../src/rpg/index.js";

test("stats combine additive and multiplicative modifiers and derive chained values", () => {
  const bus = createEventBus();
  const stats = createStatsSystem(bus, {
    ownerId: "hero",
    base: { strength: 10, agility: 4 },
    derived: {
      power: { terms: { strength: 2, agility: 1 } },
      rating: { base: 1, terms: { power: 0.5 } },
    },
  });
  stats.addModifier({ id: "gear", stat: "strength", additive: 2, multiplier: 1.5 });
  assert.equal(stats.get("strength"), 18);
  assert.equal(stats.get("power"), 40);
  assert.equal(stats.get("rating"), 21);
  bus.emit("rpg:stats:modifier:add", { ownerId: "other", id: "ignored", stat: "strength", additive: 100 });
  assert.equal(stats.get("strength"), 18);
  stats.removeModifier("gear");
  assert.equal(stats.snapshot().power, 24);
  stats.dispose();
});

test("damage applies crit, armor, and resistance before health and on-hit hooks", () => {
  assert.deepEqual(calculateDamage({
    amount: 100, armor: 100, resistance: 0.25, critChance: 1, critMultiplier: 2, rng: () => 0.5,
  }), { amount: 75, critical: true, armorMitigation: 0.5, resistance: 0.25 });

  const bus = createEventBus();
  const health = createHealthSystem(bus);
  const combat = createCombatSystem(bus, { rng: () => 0.9 });
  health.register({ id: "slime", maxHealth: 100 });
  const hits = [];
  combat.addOnHitHook((hit) => hits.push(hit));
  bus.emit("rpg:damage:request", {
    targetId: "slime",
    amount: 80,
    target: { armor: 100, resistances: { fire: 0.25 } },
    damageType: "fire",
    source: "wizard",
  });
  assert.equal(health.get("slime").health, 40);
  assert.equal(hits[0].amount, 60);
  bus.emit("rpg:health:heal", { targetId: "slime", amount: 15, source: "potion" });
  assert.equal(health.get("slime").health, 55);
  combat.dispose();
  health.dispose();
});

test("2D top-down geometry tests circles, cones, arcs, and swept projectiles", () => {
  assert.equal(pointInCircle({ x: 1, y: 1 }, { x: 0, y: 0, radius: 2 }), true);
  assert.equal(intersectsCircle2D({ x: 0, y: 0, radius: 1 }, { x: 2, y: 0, radius: 1 }), true);
  assert.equal(intersectsCone2D(
    { x: 0, y: 0 }, { x: 1, y: 0 }, 5, Math.PI / 4, { x: 3, y: 1, radius: 0 },
  ), true);
  assert.equal(intersectsCone2D(
    { x: 0, y: 0 }, { x: 1, y: 0 }, 5, Math.PI / 4, { x: 0, y: 4, radius: 0 },
  ), false);
  assert.equal(intersectsArc2D({ x: 0, y: 0 }, 0, 3, Math.PI / 2, { x: 2, y: 1, radius: 0 }), true);
  assert.equal(intersectsProjectileCircle({
    previous: { x: -2, y: 0 }, position: { x: 2, y: 0 }, radius: 0.25,
  }, { x: 0, y: 0, radius: 0.25 }), true);
});

test("abilities spend resources, enforce cooldowns, and emit cast shape events", () => {
  const bus = createEventBus();
  const ability = createAbilitySystem(bus, {
    ownerId: "hero",
    abilities: [{
      id: "fireball",
      costs: { mana: 4 },
      cooldown: 2,
      shape: { type: "projectile", speed: 5 },
      effect: { damage: 12, type: "fire" },
    }],
  });
  ability.setResource("mana", 8);
  const projectiles = [];
  const failures = [];
  bus.on("rpg:ability:projectile", (event) => projectiles.push(event));
  bus.on("rpg:ability:failed", (event) => failures.push(event));
  bus.emit("rpg:ability:cast-request", { ownerId: "hero", abilityId: "fireball", target: "bat" });
  assert.equal(ability.getResource("mana"), 4);
  assert.equal(projectiles.length, 1);
  bus.emit("rpg:ability:cast-request", { ownerId: "hero", abilityId: "fireball" });
  assert.equal(failures[0].reason, "cooldown");
  ability.update(2);
  assert.equal(ability.getCooldown("fireball"), 0);
  ability.dispose();
});

test("status effects support refresh, stack limits, and timed expiration", () => {
  const bus = createEventBus();
  const statuses = createStatusEffectSystem(bus, { ownerId: "hero" });
  statuses.apply({ id: "burn", duration: 3, kind: "debuff", stacking: "stack", maxStacks: 2 });
  statuses.apply({ id: "burn", duration: 2, kind: "debuff", stacking: "stack", maxStacks: 2 });
  assert.equal(statuses.get("burn").stacks, 2);
  statuses.update(2);
  assert.equal(statuses.get("burn").remaining, 1);
  statuses.update(1);
  assert.equal(statuses.get("burn"), null);
  statuses.dispose();
});

test("inventory equips by slot, swaps items, and emits equipment changes", () => {
  const bus = createEventBus();
  const inventory = createInventorySystem(bus, { capacity: 2 });
  const changes = [];
  bus.on("rpg:equipment:changed", (event) => changes.push(event));
  inventory.add({ id: "sword-1", name: "Iron sword", rarity: "common", slot: "mainHand" });
  inventory.add({ id: "sword-2", name: "Rare sword", rarity: "rare", slot: "mainHand", affixes: [{ stat: "damage", additive: 3 }] });
  inventory.equip("sword-1");
  inventory.equip("sword-2");
  assert.equal(inventory.equipment.mainHand.id, "sword-2");
  assert.deepEqual(inventory.items.map((item) => item.id), ["sword-1"]);
  assert.equal(changes.length, 2);
  inventory.dispose();
});

test("weighted loot uses the injected RNG and validates its bounds", () => {
  const table = { entries: [
    { weight: 1, drop: { id: "common" } },
    { weight: 3, drop: { id: "rare" } },
  ] };
  assert.deepEqual(rollLootTable(table, () => 0.4), { id: "rare" });
  assert.deepEqual(rollLootTable(table, () => 0), { id: "common" });
  assert.throws(() => rollLootTable(table, () => 1), /\[0, 1\)/);
});

test("XP levels up across thresholds and meta progression serializes plain data", () => {
  const bus = createEventBus();
  const progression = createProgressionSystem(bus, { curve: { baseXp: 10, growth: 1 } });
  const levelUps = [];
  bus.on("rpg:level:up", (event) => levelUps.push(event.level));
  bus.emit("rpg:xp:gain", { amount: 35, source: "quest" });
  assert.equal(progression.level, 3);
  assert.equal(progression.xp, 5);
  assert.deepEqual(levelUps, [2, 3]);
  assert.equal(xpForLevel(3, { baseXp: 10, growth: 1 }), 30);
  assert.throws(() => xpForLevel(1, { baseXp: 0 }), /baseXp must be positive/);

  const meta = createMetaProgression(bus, { unlocks: ["dash"], currencies: { ember: 2 } });
  meta.grant("ember", 3);
  meta.spend("ember", 1);
  meta.unlock("double-jump");
  const saved = meta.serialize();
  assert.deepEqual(saved, { unlocks: ["dash", "double-jump"], currencies: { ember: 4 } });
  assert.equal(JSON.parse(JSON.stringify(saved)).currencies.ember, 4);
  meta.restore({ unlocks: ["dash"], currencies: { ember: 1 } });
  assert.equal(meta.isUnlocked("double-jump"), false);
  assert.equal(meta.getCurrency("ember"), 1);
  progression.dispose();
  meta.dispose();
});

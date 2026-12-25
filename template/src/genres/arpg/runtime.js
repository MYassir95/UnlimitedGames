import { createEventBus } from "../../core/event-bus.js";
import {
  createAbilitySystem,
  createCombatSystem,
  createHealthSystem,
  createInventorySystem,
  createProgressionSystem,
  createStatsSystem,
} from "../../rpg/index.js";

export function createArpgRuntime({
  bus = createEventBus(),
  ownerId = "player",
  stats = { base: {} },
  abilities = [],
  inventoryCapacity = 24,
  progression = {},
  rng,
  armorConstant,
} = {}) {
  if (!bus || typeof bus.on !== "function" || typeof bus.emit !== "function") {
    throw new TypeError("ARPG runtime requires an event bus");
  }
  if (typeof ownerId !== "string" || ownerId.length === 0) {
    throw new TypeError("ARPG ownerId must be a non-empty string");
  }

  const systems = [];
  function own(system) {
    systems.push(system);
    return system;
  }

  try {
    const statSystem = own(createStatsSystem(bus, { ...stats, ownerId }));
    const combat = own(createCombatSystem(bus, { rng, armorConstant }));
    const health = own(createHealthSystem(bus));
    const abilitySystem = own(createAbilitySystem(bus, { ownerId, abilities }));
    const inventory = own(createInventorySystem(bus, { ownerId, capacity: inventoryCapacity }));
    const progressionSystem = own(createProgressionSystem(bus, { ...progression, ownerId }));
    let disposed = false;

    return {
      bus,
      ownerId,
      stats: statSystem,
      combat,
      health,
      abilities: abilitySystem,
      inventory,
      progression: progressionSystem,
      dispose() {
        if (disposed) return;
        disposed = true;
        for (const system of systems.reverse()) system.dispose();
      },
    };
  } catch (error) {
    for (const system of systems.reverse()) system.dispose();
    throw error;
  }
}

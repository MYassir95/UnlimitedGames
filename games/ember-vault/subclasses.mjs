import { burn, haste, mark } from "./loot-data.mjs";

// Use the same trigger engine as equipment, so timers and effects survive checkpoints.
const traits = {
  warden: {
    true: {
      description: "Shield counters grant a 6% max health ward for 4s.",
      triggers: [{ on: "counter", do: "ward", share: 0.06, duration: 4 }],
    },
    alternate: {
      description: "Land Shield Bash to move 20% faster for 2s.",
      triggers: [{ on: "charge", do: "status", target: "hero", status: haste(1.2, 2) }],
    },
  },
  arcanist: {
    true: {
      description: "Lighting an orb burns enemies within 2.4 m for 3s.",
      triggers: [{ on: "lit", do: "status", radius: 2.4, status: burn(0.15, 3) }],
    },
    alternate: {
      description: "Dodge through a blow to gain 8 extra Focus.",
      triggers: [{ on: "evade", do: "focus", amount: 8 }],
    },
  },
  ranger: {
    true: {
      description: "After an evade, hit within 2s to mark your target for 3s.",
      triggers: [{ on: "answer", within: 2, do: "status", status: mark(1.15, 3) }],
    },
    alternate: {
      description: "Wall pins cut skill cooldowns by 1s, once per second.",
      triggers: [{ on: "pinned", do: "cooldowns", seconds: 1, cooldown: 1 }],
    },
  },
};

export function subclassTrait(classId, selection) {
  return selection === true || selection === "alternate" ? traits[classId]?.[selection] ?? null : null;
}

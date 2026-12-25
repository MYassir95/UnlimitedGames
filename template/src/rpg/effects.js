import { assertBus, assertId, assertNonNegative, matchesOwner } from "./common.js";

const STACKING_POLICIES = new Set(["refresh", "stack", "replace", "ignore"]);

export function createStatusEffectSystem(bus, { ownerId } = {}) {
  assertBus(bus);
  const effects = new Map();

  function apply(effect) {
    if (!effect || typeof effect !== "object") throw new TypeError("effect must be an object");
    assertId(effect.id, "effect.id");
    const duration = effect.duration ?? Infinity;
    if (duration !== Infinity) assertNonNegative(duration, "effect.duration");
    const maxStacks = effect.maxStacks ?? 1;
    assertNonNegative(maxStacks, "effect.maxStacks");
    if (!Number.isInteger(maxStacks) || maxStacks < 1) throw new RangeError("effect.maxStacks must be a positive integer");
    const stacks = effect.stacks ?? 1;
    if (!Number.isInteger(stacks) || stacks < 1) throw new RangeError("effect.stacks must be a positive integer");
    const stacking = effect.stacking ?? "refresh";
    if (!STACKING_POLICIES.has(stacking)) throw new RangeError(`Unknown stacking policy "${stacking}"`);
    const existing = effects.get(effect.id);

    if (existing && stacking === "ignore") return false;
    if (existing && stacking === "stack") {
      existing.stacks = Math.min(maxStacks, existing.stacks + stacks);
      existing.remaining = Math.max(existing.remaining, duration);
    } else if (existing && stacking === "refresh") {
      existing.remaining = duration;
    } else {
      effects.set(effect.id, {
        ...effect,
        ownerId: effect.ownerId ?? ownerId,
        duration,
        remaining: duration,
        maxStacks,
        stacking,
        stacks: Math.min(maxStacks, stacks),
      });
    }
    const active = effects.get(effect.id);
    bus.emit("rpg:status:applied", {
      ownerId: active.ownerId,
      id: active.id,
      duration: active.duration,
      remaining: active.remaining,
      stacks: active.stacks,
      kind: active.kind ?? "buff",
    });
    return true;
  }

  const unsubscribeApply = bus.on("rpg:status:apply", (event) => {
    if (matchesOwner(ownerId, event?.ownerId)) apply(event);
  });
  const unsubscribeRemove = bus.on("rpg:status:remove", (event) => {
    if (!matchesOwner(ownerId, event?.ownerId)) return;
    remove(event?.id, event?.reason ?? "removed");
  });

  function remove(id, reason) {
    const effect = effects.get(id);
    if (!effect) return false;
    effects.delete(id);
    bus.emit("rpg:status:removed", {
      ownerId: effect.ownerId,
      id,
      reason,
      stacks: effect.stacks,
      kind: effect.kind ?? "buff",
    });
    return true;
  }

  return {
    apply,
    remove,
    get(id) {
      const effect = effects.get(id);
      return effect ? { ...effect } : null;
    },
    list() {
      return [...effects.values()].map((effect) => ({ ...effect }));
    },
    update(deltaSeconds) {
      assertNonNegative(deltaSeconds, "deltaSeconds");
      for (const [id, effect] of effects) {
        if (effect.remaining === Infinity) continue;
        effect.remaining = Math.max(0, effect.remaining - deltaSeconds);
        if (effect.remaining === 0) remove(id, "expired");
      }
    },
    dispose() {
      unsubscribeApply();
      unsubscribeRemove();
      effects.clear();
    },
  };
}

import { isInvulnerable } from "../combat.mjs";
import { cellAt, hazardPhase, worldAt } from "../zone.mjs";
import { enemyPower } from "./enemies.mjs";

/** `damage` is what the hero takes. An enemy takes `FOES` times as much, so luring one onto the plates pays. */
export const HAZARDS = {
  ledge: { damage: 14, statuses: [{ kind: "slow", duration: 1.5 }] },
  blades: { damage: 18 },
  vent: { damage: 9, statuses: [{ kind: "burn", damage: 3, duration: 3 }] },
};
const FOES = 2;
/** Beyond this enemies are not awake, and nothing happens to them that the player cannot see. */
const AWAKE = 16;

/**
 * Plates that strike everyone on them, on the beat that `hazardPhase` gives and the renderer draws. A plate hits each
 * actor once per beat, also one who steps onto it late. A dodge passes through unhurt, but earns nothing: a trap can
 * be rolled through for ever.
 */
export function createHazards(world) {
  const plates = new Map(), hazards = (world.floor.hazards ?? []).map((hazard) => {
    const points = hazard.cells.map(worldAt), middle = (axis) => points.reduce((sum, point) => sum + point[axis], 0) / points.length;
    const entry = { hazard, phase: hazardPhase(hazard, world.time).phase, struck: null,
      event: { id: hazard.id, kind: hazard.kind, x: middle("x"), z: middle("z"), points } };
    for (const { x, y } of hazard.cells) plates.set(`${x},${y}`, entry);
    return entry;
  });
  const under = ({ x, z }) => {
    const cell = cellAt(x, z);
    return plates.get(`${cell.x},${cell.y}`);
  };

  function strike({ hazard: { kind }, struck }, id, actor) {
    const hero = actor === world.hero, { damage, statuses = [] } = HAZARDS[kind];
    if (struck.has(id) || actor.hp <= 0 || (hero && isInvulnerable(world.dodge))) return;
    if (!hero && Math.hypot(actor.x - world.hero.x, actor.z - world.hero.z) > AWAKE) return;
    struck.add(id);
    const scale = enemyPower(world.stats).damage * (hero ? 1 : FOES);
    world.hit({ targetId: id, attackerId: "hazard", attack: kind, amount: damage * scale,
      statuses: statuses.map((status) => status.damage ? { ...status, damage: status.damage * scale } : status) });
  }

  return {
    update() {
      for (const entry of hazards) {
        const { phase } = hazardPhase(entry.hazard, world.time);
        if (phase === entry.phase) continue;
        entry.phase = phase;
        // One that was already up when the zone was first entered waits for its next beat.
        entry.struck = phase === "active" ? new Set() : null;
        if (phase !== "idle") world.bus.emit(phase === "warn" ? "vault:hazard:warn" : "vault:hazard:strike", { ...entry.event });
      }
      if (hazards.length) for (const [id, actor] of world.actors) {
        const entry = under(actor);
        if (entry?.struck) strike(entry, id, actor);
      }
    },
    /** Whom each raised plate has struck on this beat. */
    save: () => hazards.filter(({ struck }) => struck).map(({ hazard: { id }, struck }) => ({ id, struck: [...struck] })),
    load(saved) {
      for (const { id, struck } of Array.isArray(saved) ? saved.filter(Boolean) : []) {
        const entry = hazards.find(({ hazard, phase }) => hazard.id === id && phase === "active");
        if (entry && Array.isArray(struck)) entry.struck = new Set(struck);
      }
    },
    /** The hazard whose plates this point is on, with its phase, or undefined. */
    under(point) {
      const entry = under(point);
      return entry && { id: entry.hazard.id, kind: entry.hazard.kind, phase: entry.phase };
    },
    /** What kind of plate is glowing or raised within `range` metres, or null. */
    glowing(point, range) {
      return hazards.find(({ phase, event }) => phase !== "idle" && event.points.some(({ x, z }) => Math.hypot(x - point.x, z - point.z) < range))?.hazard.kind ?? null;
    },
    /** Enemies know the floor: none steps from safe ground onto plates that glow. Being pushed there is another matter. */
    deters(actor, x, z) {
      const next = under({ x, z });
      return Boolean(next) && next.phase !== "idle" && next !== under(actor);
    },
  };
}

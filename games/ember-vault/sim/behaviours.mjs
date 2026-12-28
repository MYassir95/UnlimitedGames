import { cellAt, worldAt } from "../zone.mjs";

function chase({ world, enemy, state, distance, speed, dt }) {
  if (distance <= 1) return;
  if (state.waypoint && Math.hypot(state.waypoint.x - enemy.x, state.waypoint.z - enemy.z) < 0.15) delete state.waypoint;
  if (!state.waypoint) {
    const current = cellAt(enemy.x, enemy.z);
    const next = world.navigation.field().nextStep(current.x, current.y);
    if (next) state.waypoint = worldAt(next);
  }
  const toward = state.waypoint ?? world.hero;
  const x = toward.x - enemy.x, z = toward.z - enemy.z, length = Math.hypot(x, z);
  const step = Math.min(speed * dt, distance - 1);
  if (world.hazards.deters(enemy, enemy.x + x / length * step, enemy.z + z / length * step)) return;
  if (length > 0) world.move(enemy, x / length * step, z / length * step, Boolean(enemy.boss));
}

/** The state belongs to this enemy in this world only. Never write navigation data onto a saved actor. */
export const BEHAVIOURS = { chase };

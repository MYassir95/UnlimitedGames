import { createSoftParticles, createSweepTrail, defineSoftStyle } from "../../template/src/vfx/index.js";
import { projectileHeight } from "./visuals.mjs";

export const EFFECT_LIMITS = Object.freeze({ particles: 192, quads: 288 });

// Wind-up warnings own saturated red-orange; effects stay pale steel, straw, violet or gold.
const STYLES = {
  warden: {
    flash: { size: [0.42, 0.62], life: [0.09, 0.09], color: "#a9cbf5", opacity: 0.5 },
    cut: { size: [0.07, 0.02], aspect: 12, life: [0.14, 0.14], color: "#f4f9ff", opacity: 1, spread: 0 },
    sparks: { count: 11, speed: [5, 12], spread: 0.7, life: [0.18, 0.36], size: [0.04, 0.015], stretch: 0.035,
      gravity: 13, drag: 2.5, lift: 1.6, lead: 0.055, color: "#b9d6ff", opacity: 0.9 },
  },
  ranger: {
    flash: { size: [0.2, 0.3], life: [0.07, 0.07], color: "#fff6cf", opacity: 0.8 },
    cut: { size: [0.06, 0.01], aspect: 14, life: [0.13, 0.13], color: "#f6f3c4", opacity: 1, spread: 0 },
    sparks: { count: 8, speed: [8, 15], spread: 0.26, life: [0.16, 0.3], size: [0.035, 0.01], stretch: 0.045,
      gravity: 9, drag: 4, lift: 0.8, lead: 0.035, color: "#e3e8a4" },
  },
  arcanist: {
    flash: { size: [0.45, 1.05], life: [0.16, 0.16], color: "#a274ff", opacity: 0.8 },
    core: { size: [0.3, 0.1], life: [0.12, 0.12], color: "#f3e6ff", opacity: 0.9 },
    sparks: { count: 12, speed: [3.5, 8.5], spread: 0.8, life: [0.3, 0.55], size: [0.12, 0.02],
      drag: 5, lift: 1, lead: 0.05, color: "#b98cff", opacity: 0.85 },
  },
  hero: {
    flash: { size: [0.35, 0.55], life: [0.1, 0.1], color: "#ffd9b8", opacity: 0.6 },
    sparks: { count: 10, speed: [2.5, 5.5], spread: 1, life: [0.22, 0.4], size: [0.075, 0.02], stretch: 0.02,
      gravity: 8, drag: 2, lift: 1.4, lead: 0.04, color: "#ffc9a0", opacity: 0.9 },
  },
  release: {
    ranger: { count: 5, speed: [4, 8], spread: 0.3, life: [0.09, 0.16], size: [0.03, 0.01], stretch: 0.05, color: "#eef0c0", opacity: 0.8 },
    arcanist: { count: 7, speed: [0.8, 2.6], spread: 1.4, life: [0.2, 0.36], size: [0.1, 0.02], drag: 3, color: "#b98cff", opacity: 0.8 },
    bloom: { size: [0.25, 0.7], life: [0.14, 0.14], color: "#a274ff", opacity: 0.8 },
  },
  flight: {
    ranger: { size: [0.05, 0.02], aspect: 7, life: [0.13, 0.13], spread: 0, color: "#e9ecbd", opacity: 0.45 },
    arcanist: { count: 1, speed: [0.2, 0.9], spread: 2.2, life: [0.2, 0.42], size: [0.15, 0.02], jitter: 0.07, lift: 0.3,
      color: "#a274ff", opacity: 0.6 },
  },
  finish: { size: [0.55, 1.2], life: [0.18, 0.18], color: "#f2c98a", opacity: 0.3 },
  dust: { count: 7, speed: [0.7, 1.7], spread: 1.45, life: [0.4, 0.65], size: [0.14, 0.4], drag: 3, jitter: 0.12,
    color: "#8d8279", opacity: 0.26, solid: 1 },
  embers: { count: 2, speed: [0.1, 0.4], spread: 1.2, life: [0.5, 0.85], size: [0.065, 0.015], lift: 1.3, drag: 0.6, jitter: 0.22,
    color: "#ffdf9e", opacity: 0.9 },
};
for (const group of ["warden", "ranger", "arcanist", "hero", "release", "flight"]) {
  for (const key of Object.keys(STYLES[group])) STYLES[group][key] = defineSoftStyle(STYLES[group][key]);
}
for (const key of ["finish", "dust", "embers"]) STYLES[key] = defineSoftStyle(STYLES[key]);

const SWING = { color: "#8fbaf0", opacity: 0.3, tipColor: "#e6f2ff", tipOpacity: 0.75, tipWidth: 0.07 };
/** Death progress at which a falling body reaches the ground. */
export const FALL_LANDS = 0.55;
/** The blade is moving fast enough to leave a trail between these points of the attack, counted down from 1. */
const CUT = { from: 0.57, to: 0.34 };
const BLADE_BASE = 0.085, MAX_TURN = 0.14;
const mix = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t });

/**
 * poseOf(id, alpha) returns an animated pose; actorOf(id) returns its boss and elite flags. weaponOf() returns the
 * hero's weapon as drawn, `{ reach, at(distance), bow }`, or null while the hero is not on screen.
 */
export function createCombatEffects({ bus, poseOf, actorOf, weaponOf, random = Math.random }) {
  const particles = createSoftParticles({ capacity: EFFECT_LIMITS.particles, random });
  const swing = createSweepTrail({ capacity: 32, life: 0.2, minStep: 0.04 });
  const deaths = new Map();
  let enabled = true;
  let swinging = false;
  let blade = null;

  function bladeNow() {
    const weapon = weaponOf();
    if (!weapon) return null;
    // The bright edge is centred just inside the tip, so its width ends at the tip.
    return { inner: { ...weapon.at(BLADE_BASE) }, outer: { ...weapon.at(weapon.reach - 0.05) } };
  }

  /** A swing turns far between two frames, so the arc is filled in by turning the blade in small steps. */
  function pushBlade(next) {
    if (blade) {
      const [a, b] = [blade, next].map(({ inner, outer }) => ({ x: outer.x - inner.x, y: outer.y - inner.y, z: outer.z - inner.z }));
      const length = Math.hypot(a.x, a.y, a.z), dot = (a.x * b.x + a.y * b.y + a.z * b.z) / (length * Math.hypot(b.x, b.y, b.z));
      const angle = Math.acos(Math.max(-1, Math.min(1, dot))), steps = Math.ceil(angle / MAX_TURN);
      for (let i = 1; i < steps; i += 1) {
        const t = i / steps, from = Math.sin((1 - t) * angle) / Math.sin(angle), to = Math.sin(t * angle) / Math.sin(angle);
        const inner = mix(blade.inner, next.inner, t);
        swing.push(inner, { x: inner.x + a.x * from + b.x * to, y: inner.y + a.y * from + b.y * to, z: inner.z + a.z * from + b.z * to });
      }
    }
    swing.push(next.inner, next.outer);
    blade = next;
  }

  const sizeOf = (id) => {
    const actor = actorOf(id);
    return actor?.boss ? 1.65 : actor?.elite ? 1.15 : 1;
  };
  const on = (type, handle) => bus.on(type, (payload) => { if (enabled) handle(payload); });

  const unsubscribe = [
    on("vault:attack:start", ({ attackerId, classId }) => {
      if (attackerId !== "hero" || classId !== "warden") return;
      swing.clear();
      swinging = true;
      blade = null;
    }),
    on("vault:dodge:start", () => {
      swing.clear();
      swinging = false;
    }),
    on("vault:projectile:spawn", ({ kind, x, z, dx, dz }) => {
      const direction = { x: dx, y: 0, z: dz }, weapon = weaponOf();
      if (kind === "ranger") {
        particles.emit(STYLES.release.ranger, { ...(weapon?.bow ?? { x: x + dx * 0.45, y: 1.3, z: z + dz * 0.45 }), direction });
      } else {
        const origin = weapon ? { ...weapon.at(weapon.reach) } : { x, y: 1.6, z };
        particles.emit(STYLES.release.bloom, origin);
        particles.emit(STYLES.release.arcanist, { ...origin, direction });
      }
    }),
    on("vault:projectile:move", (projectile) => {
      const { kind, x, z, dx, dz } = projectile, y = projectileHeight(projectile);
      const back = kind === "ranger" ? 0.5 : 0.2;
      particles.emit(STYLES.flight[kind === "ranger" ? "ranger" : "arcanist"], { x: x - dx * back, y, z: z - dz * back,
        direction: { x: -dx, y: 0, z: -dz } });
    }),
    on("vault:impact", ({ targetId, attackerId, x, z, killing, direction, projectileKind }) => {
      // Knockback has already moved the actor; the pose is where the player sees it being hit.
      const seen = poseOf(targetId) ?? { x, z };
      if (targetId === "hero") {
        const attacker = poseOf(attackerId);
        const away = attacker ? { x: seen.x - attacker.x, y: 0, z: seen.z - attacker.z } : null;
        const reach = away ? 0.4 / (Math.hypot(away.x, away.z) || 1) : 0;
        const at = { x: seen.x - (away?.x ?? 0) * reach, y: 1.35, z: seen.z - (away?.z ?? 0) * reach, direction: away };
        particles.emit(STYLES.hero.flash, at);
        particles.emit(STYLES.hero.sparks, at);
        return;
      }
      const style = STYLES[projectileKind] ?? STYLES.warden;
      const size = sizeOf(targetId);
      const boss = Boolean(actorOf(targetId)?.boss);
      const scale = (boss ? 1.45 : 1) * (killing ? 1.3 : 1);
      const dx = direction?.x ?? 0, dz = direction?.z ?? 0;
      const at = { x: seen.x - dx * 0.36 * size, y: projectileKind ? 1.05 : 1.2 * Math.min(1.3, size), z: seen.z - dz * 0.36 * size, scale };
      const away = { x: dx, y: 0.12, z: dz };
      particles.emit(style.flash, { ...at, scale: boss ? 1.45 : 1 });
      if (style.core) particles.emit(style.core, at);
      if (style.cut) {
        particles.emit(style.cut, { ...at, direction: projectileKind ? away : { x: -dz + dx * 0.3, y: -0.7, z: dx + dz * 0.3 } });
      }
      particles.emit(style.sparks, { ...at, direction: away, scale: boss ? 1.45 : 1,
        count: Math.round(style.sparks.count * (boss ? 1.4 : 1) * (killing ? 1.6 : 1)) });
      if (killing) particles.emit(STYLES.finish, at);
    }),
    on("vault:enemy:death", ({ id }) => deaths.set(id, { landed: false, next: 0.2 })),
  ];

  function updateDeath(id, state) {
    const pose = poseOf(id);
    if (!pose || pose.death >= 1) { deaths.delete(id); return; }
    // Bodies fall onto their backs, with the feet sliding forward a little under them.
    const size = sizeOf(id), fall = Math.min(1, pose.death / FALL_LANDS) ** 2;
    const forward = { x: Math.sin(pose.yaw), z: Math.cos(pose.yaw) };
    const along = (height) => {
      const back = fall * (0.1 + height * 0.7) * size;
      return { x: pose.x - forward.x * back, y: (height * (1 - fall) + 0.15 * fall) * size, z: pose.z - forward.z * back };
    };
    if (!state.landed && pose.death >= FALL_LANDS) {
      state.landed = true;
      const chest = along(1.2);
      for (const side of [-1, 1]) {
        particles.emit(STYLES.dust, { x: chest.x + forward.z * side * 0.45 * size, y: 0.12, z: chest.z - forward.x * side * 0.45 * size,
          direction: { x: forward.z * side, y: 0.2, z: -forward.x * side }, scale: size, count: size > 1.2 ? 7 : 4 });
      }
    }
    if (pose.death >= state.next) {
      state.next += 0.1;
      particles.emit(STYLES.embers, { ...along(0.4 + random() * 1.1), scale: size, count: size > 1.2 ? 4 : 2 });
    }
  }

  return {
    update(dt) {
      if (!enabled) return;
      particles.update(dt);
      // Once the weapon starts back the sweep fades fast, so it never hangs in the air away from the blade.
      swing.update(swinging ? dt : dt * 3);
      if (swinging) {
        const pose = poseOf("hero");
        if (!pose || pose.attack < CUT.to) swinging = false;
      }
      for (const [id, state] of deaths) updateDeath(id, state);
    },
    render(batch, viewProjection, { alpha = 1, projectiles = [] } = {}) {
      if (!enabled) return;
      batch.begin(viewProjection);
      const pose = swinging ? poseOf("hero", alpha) : null;
      // Sampled here because the figure has just been posed for this frame, so the trail ends on the drawn blade.
      const next = pose && pose.attack >= CUT.to && pose.attack <= CUT.from ? bladeNow() : null;
      if (next) pushBlade(next);
      swing.write(batch, SWING);
      for (const projectile of projectiles) {
        const { kind, x, z, dx, dz } = projectile, y = projectileHeight(projectile);
        if (kind === "ranger") batch.sprite(x - dx * 0.55, y, z - dz * 0.55, 0.06, 0.75, [0.91, 0.93, 0.74], 0.6, 0, { x: dx, y: 0, z: dz });
        else {
          batch.sprite(x, y, z, 0.62, 0.62, [0.55, 0.36, 1], 0.6);
          batch.sprite(x - dx * 0.4, y, z - dz * 0.4, 0.2, 0.75, [0.72, 0.55, 1], 0.7, 0, { x: dx, y: 0, z: dz });
        }
      }
      particles.write(batch);
      batch.flush();
    },
    reset() {
      particles.clear();
      swing.clear();
      deaths.clear();
      swinging = false;
    },
    setEnabled(value) {
      enabled = Boolean(value);
      if (!enabled) this.reset();
    },
    dispose() {
      for (const stop of unsubscribe) stop();
      this.reset();
    },
    get size() { return particles.size; },
    get trailSize() { return swing.size; },
  };
}

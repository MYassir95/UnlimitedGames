import * as THREE from "../vendor/three/three.module.js";
import { weighBlows } from "../weight.mjs";

/** What lights up, how strongly, for how many seconds and how high above the ground. */
const BLASTS = {
  tap: { strength: 2.6, life: 0.13, y: 1.3, color: "#ffc07a" },
  blow: { strength: 4, life: 0.16, y: 1.3, color: "#ffc07a" },
  smash: { strength: 6.5, life: 0.22, y: 1.2, color: "#ffc07a" },
  counter: { strength: 11, life: 0.3, y: 1.2, color: "#fff0d2" },
  stagger: { strength: 5.5, life: 0.22, y: 1.4, color: "#ffe9c4" },
  wall: { strength: 8.5, life: 0.28, y: 1.1, color: "#ffdcae" },
  kill: { strength: 8, life: 0.3, y: 1.2, color: "#ffab5c" },
  wound: { strength: 5, life: 0.2, y: 1.3, color: "#ff5a3a" },
  arcane: { strength: 5, life: 0.24, y: 1.1, color: "#a88cff" },
  strike: { strength: 5, life: 0.22, y: 0.7, color: "#ffc79a" },
  vent: { strength: 3.6, life: 0.7, y: 1.2, color: "#ff7a2e" },
  ascend: { strength: 12, life: 1.1, y: 1.6, color: "#ffd48c" },
  swear: { strength: 11, life: 1.4, y: 1.6, color: "#7fe2f2" },
  seal: { strength: 11, life: 0.9, y: 1, color: "#b98aff" },
  wake: { strength: 11, life: 0.9, y: 1.4, color: "#ffc766" },
  guardian: { strength: 13, life: 0.4, y: 0.9, color: "#ffc48e" },
  steel: { strength: 7, life: 0.25, y: 1.1, color: "#c2e6ff" },
  bastion: { strength: 14, life: 0.48, y: 1.4, color: "#c2e6ff" },
  spell: { strength: 3, life: 0.16, y: 1.1, color: "#a88cff" },
  orb: { strength: 11, life: 0.34, y: 1.3, color: "#b592ff" },
  star: { strength: 14, life: 0.42, y: 1.7, color: "#bc9aff" },
  silver: { strength: 7, life: 0.23, y: 1, color: "#a6f4d0" },
  ember: { strength: 4, life: 0.5, y: 0.5, color: "#ff9a4a" },
  flare: { strength: 10, life: 0.4, y: 0.9, color: "#ffb066" },
  rain: { strength: 11, life: 0.38, y: 1.4, color: "#a6f4d0" },
};
const COLORS = Object.fromEntries(Object.entries(BLASTS).map(([name, { color }]) => [name, new THREE.Color(color)]));

/** The light of a blow by its weight, for steel and arrows and for spells. */
const BLOWS = { light: ["tap", "spell"], medium: ["blow", "arcane"], heavy: ["smash", "arcane"], kill: ["kill", "kill"], counter: ["counter", "counter"] };

/**
 * One short light on everything around a blow, so it lands in the world and not only on the enemy. A stronger one
 * replaces a weaker one; there is never more than one, so it costs the same whatever happens.
 */
export function createBlast({ bus, poseOf, actorOf }) {
  let lit = null;
  const left = () => (lit ? Math.max(0, 1 - lit.age / BLASTS[lit.name].life) : 0);
  function flash(name, { x, z }, scale = 1) {
    const strength = BLASTS[name].strength * scale;
    if (lit && lit.strength * left() ** 2 > strength) return;
    lit = { name, x, z, strength, age: 0 };
  }
  const blows = weighBlows(bus);
  const unsubscribe = [
    bus.on("vault:projectile:spawn", (shot) => { if (shot.charge === 1) flash("silver", shot); }),
    bus.on("vault:skill:land", (cast) => {
      // Five arrows leave at once. A light on the bow would hide them.
      if (cast.skill === "fan-of-arrows") return;
      const lights = { warden: ["steel", "bastion"], arcanist: ["arcane", "star"], ranger: ["silver", "rain"] };
      flash(lights[cast.classId][Number(cast.slot === "ultimate")], cast);
    }),
    bus.on("vault:area:burst", (area) => {
      const light = { reprisal: "bastion", "rift-step": "arcane", "unstable-orb": area.lit && "orb", "hollow-star": "star", starfall: "star", snare: "silver", "arrow-rain": "rain",
        "fire-burst": "flare", shade: "arcane" }[area.kind];
      if (light) flash(light, area);
    }),
    bus.on("vault:area:tick", (area) => {
      if (area.kind === "starfall") flash("arcane", area);
      if (area.kind === "arrow-rain") flash("silver", area);
      if (area.kind === "burning-ground") flash("ember", area);
    }),
    bus.on("vault:pinned", (at) => flash("wall", at)),
    bus.on("vault:stagger", ({ targetId }) => {
      const foe = targetId !== "hero" && poseOf(targetId);
      if (foe) flash(actorOf(targetId)?.boss ? "wall" : "stagger", foe);
    }),
    bus.on("vault:impact", (blow) => {
      const { targetId, x, z, killing, projectileKind, overTime } = blow;
      if (overTime && !killing) return;
      const spell = Number(Boolean(projectileKind && projectileKind !== "ranger"));
      flash(targetId === "hero" ? "wound" : BLOWS[blows.of(blow)][spell], poseOf(targetId) ?? { x, z }, targetId === "hero" ? 1 : 0.8);
    }),
    bus.on("rpg:level:up", ({ ownerId }) => { const hero = ownerId === "hero" && poseOf("hero"); if (hero) flash("ascend", hero); }),
    bus.on("vault:oath", () => { const hero = poseOf("hero"); if (hero) flash("swear", hero); }),
    ...["vault:event:start", "vault:event:end"].map((type) => bus.on(type, ({ kind, x, z, lost }) => { if (kind !== "shrine" && !lost) flash(kind === "champion" ? "wake" : "seal", { x, z }); })),
    bus.on("vault:hazard:strike", ({ kind, points }) => {
      const hero = kind === "vent" && poseOf("hero"), near = (point) => Math.hypot(point.x - hero.x, point.z - hero.z);
      const [nearest] = hero ? [...points].sort((a, b) => near(a) - near(b)) : [];
      if (nearest && near(nearest) < 14) flash("vent", nearest);
    }),
    bus.on("vault:attack:strike", ({ attackerId, boss, area }) => {
      if (!boss) return flash("strike", area);
      // A guardian's blow lands in front of it, not under its feet.
      const reach = area.shape.type === "circle" ? 0 : 2;
      return flash(actorOf(attackerId) ? "guardian" : "strike", { x: area.x + area.dx * reach, z: area.z + area.dz * reach });
    }),
  ];
  return {
    update(dt) {
      if (lit && (lit.age += dt) >= BLASTS[lit.name].life) lit = null;
    },
    /** Writes the light as it stands into the uniforms every surface shares. */
    write({ uBlast, uBlastColor }) {
      if (!lit) { uBlast.value.w = 0; return; }
      const { y } = BLASTS[lit.name];
      uBlast.value.set(lit.x, y, lit.z, lit.strength * left() ** 2);
      uBlastColor.value.copy(COLORS[lit.name]);
    },
    reset() { lit = null; },
    dispose() { blows.dispose(); for (const stop of unsubscribe) stop(); },
  };
}

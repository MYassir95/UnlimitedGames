/**
 * How much each blow of the hero is made of. Particles, light, camera push and shake all read this one table, so they
 * agree on what a small and a great blow is. `matter` multiplies what flies off, `push` and `shake` go to the camera.
 */
export const WEIGHTS = {
  light: { matter: 0.55, push: 1.1, shake: 0.05 },
  medium: { matter: 0.9, push: 1.8, shake: 0.09 },
  heavy: { matter: 1.4, push: 3, shake: 0.16 },
  kill: { matter: 1.6, push: 3.4, shake: 0.19 },
  counter: { matter: 1.6, push: 4.6, shake: 0.38 },
};

const ATTACKS = {
  medium: ["reprisal", "rift-step", "snare", "arrow-rain", "starfall", "fire-burst", "shockwave", "shade", "ash-burst"],
  heavy: ["piercing-shot", "pinning-shot", "cleave", "shield-bash", "earthsplitter", "hollow-star", "returned"],
};
const KNOWN = new Map(Object.entries(ATTACKS).flatMap(([weight, attacks]) => attacks.map((attack) => [attack, weight])));

/** `of(impact)` names the weight of a `vault:impact` on an enemy. An orb is heavy when a bolt set it off and light when it went out. */
export function weighBlows(bus) {
  let lit = false;
  const dispose = bus.on("vault:area:burst", (area) => { if (area.kind === "unstable-orb") lit = Boolean(area.lit); });
  return {
    of({ attack, killing, counter }) {
      if (counter) return "counter";
      if (killing) return "kill";
      return attack === "unstable-orb" ? lit ? "heavy" : "light" : KNOWN.get(attack) ?? "light";
    },
    dispose,
  };
}

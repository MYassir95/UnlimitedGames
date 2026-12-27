/** What the HUD shows, worked out apart from how it is drawn. */

/** Focus still missing for a skill, the time it needs, and which of the two holds it back. */
export function skillState(skill, { focus, cooldown = 0, casting = false }) {
  const short = Math.max(0, skill.cost - Math.floor(focus));
  const state = casting ? "casting" : cooldown > 0 ? "cooling" : short ? "short" : "ready";
  return { state, short, seconds: cooldown > 0 ? Math.ceil(cooldown) : 0,
    // Steps of one hundredth: finer than the eye, and nothing is redrawn in between.
    cooling: cooldown > 0 && skill.cooldown ? Math.round(Math.min(1, cooldown / skill.cooldown) * 100) / 100 : 0,
    funded: skill.cost ? Math.round(Math.min(1, focus / skill.cost) * 100) / 100 : 1 };
}

/** Why a skill did not start, in as few words as a glance allows. */
export function refusalWords({ reason, cost, focus, cooldown }) {
  if (reason === "cooldown") return `Ready in ${Math.max(1, Math.ceil(cooldown ?? 0))} s`;
  if (reason === "focus") return `${Math.max(1, Math.ceil(cost - focus))} more Focus`;
  return { root: "Rooted", busy: "Not yet" }[reason] ?? "Not yet";
}

/** Focus reaching the ultimate's cost is worth a signal once, not on every step it stays there. */
export function createReadiness() {
  let was = null;
  return (ready) => {
    const rose = was === false && ready;
    was = ready;
    return rose;
  };
}

/** A guardian's bar: how much is left, whether the second phase has begun, and how close it is to being staggered. */
export function guardianState({ name, hp, maxHp, phase }, stagger = 0, limit = 100) {
  const share = Math.max(0, Math.min(1, hp / maxHp));
  return { name, share, second: (phase ?? (share <= 0.5 ? 2 : 1)) > 1, stagger: Math.round(Math.min(1, stagger / limit) * 50) / 50 };
}

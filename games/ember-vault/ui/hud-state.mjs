import { SHAKEN } from "../sim/bonuses.mjs";
import { GUARD_LOW, SHIELD, shieldState } from "../sim/shield.mjs";

/** What the HUD shows, worked out apart from how it is drawn. */

/** How much is left of something that runs out, in steps of a twentieth, so it is redrawn a few times and not each step. */
const running = (left, whole) => Math.round(Math.max(0, Math.min(1, left / whole)) * 20) / 20;

/**
 * What holds for or against the hero's next blow. The silence after being struck counts only for a build with extra damage
 * to lose. `span` is how long the prepared hit had when it was given.
 */
export function standingState({ bonuses, build, hero, time, zone }, span) {
  const { ward, prepared, shell } = bonuses;
  const next = prepared && prepared.usedAt === undefined && prepared.until > time ? prepared : null;
  const silent = bonuses.shaken && Boolean(next || build.entries.some(({ bonuses: own = [] }) => own.some(({ damage }) => damage > 0)));
  return {
    ward: ward && ward.until > time ? Math.ceil(ward.amount) : 0,
    next: next ? Math.round(next.damage * 100) : 0, nextLeft: next ? running(next.until - time, span) : 0,
    shell: shell?.gold ?? 0, shellHolds: Boolean(shell) && hero.gold >= shell.gold,
    silent, silentLeft: silent || zone?.arenaLocked ? running(bonuses.struckAt + SHAKEN - time, SHAKEN) : 0,
  };
}

/** Focus still missing for a skill, the time it needs, and which of the two holds it back. */
export function skillState(skill, { focus, cooldown = 0, casting = false }) {
  const short = Math.max(0, skill.cost - Math.floor(focus));
  const state = casting ? "casting" : cooldown > 0 ? "cooling" : short ? "short" : "ready";
  return { state, short, seconds: cooldown > 0 ? Math.ceil(cooldown) : 0,
    // Steps of one hundredth: finer than the eye, and nothing is redrawn in between.
    cooling: cooldown > 0 && skill.cooldown ? Math.round(Math.min(1, cooldown / skill.cooldown) * 100) / 100 : 0,
    funded: skill.cost ? Math.round(Math.min(1, focus / skill.cost) * 100) / 100 : 1 };
}

/** The Warden's shield beside the dodge: how much guard is left, and while it is broken how long until it is back. */
export function guardState(shield, stats) {
  const { share, raised, broken } = shieldState(shield, stats), left = Math.round(share * 50) / 50;
  return { state: broken ? "cooling" : raised ? "casting" : "ready", left, low: !broken && share < GUARD_LOW,
    cooling: broken ? Math.round(shield.broken / SHIELD.broken * 50) / 50 : 0,
    words: broken ? "Shield: broken" : `Shield: ${Math.round(share * 100)}% guard${raised ? ", raised" : ""}` };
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

/** What a trial still asks. The bar shows how much of it is left. */
export function trialState({ kind, share, seconds, failing, flame, left, wave, of }) {
  if (kind === "vigil") return { name: "The last vigil", trait: `${failing ? "Return to light" : "Hold"} · ${seconds}s left · Flame ${Math.ceil(flame * 100)}%`, left: 1 - share };
  return { name: "The unbroken ring", trait: `Wave ${wave} of ${of}. One blow ends it`, left: Math.min(1, left / 5) };
}

/** A guardian's bar: how much is left, whether the second phase has begun, and how close it is to being staggered. */
export function guardianState({ name, hp, maxHp, phase }, stagger = 0, limit = 100) {
  const share = Math.max(0, Math.min(1, hp / maxHp));
  return { name, share, second: (phase ?? (share <= 0.5 ? 2 : 1)) > 1, stagger: Math.round(Math.min(1, stagger / limit) * 50) / 50 };
}

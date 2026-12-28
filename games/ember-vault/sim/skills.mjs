import { cancelPlayerAttack, isDodging } from "../combat.mjs";
import { ARCANIST } from "./skills/arcanist.mjs";
import { RANGER } from "./skills/ranger.mjs";
import { WARDEN } from "./skills/warden.mjs";

export const SKILLS = { warden: WARDEN, arcanist: ARCANIST, ranger: RANGER };

export function createSkills(world, table = SKILLS[world.data.classId]) {
  const cooldowns = {};
  let casting = null;

  function canCast(slot) {
    const skill = table[slot];
    return Boolean(slot !== "basic" && skill?.land && !casting && !cooldowns[slot]
      && world.hero.hp > 0 && !isDodging(world.dodge) && !world.statuses.get("hero", "stagger")
      && (world.playerAttack.pending <= 0 || skill.cancelBasic)
      && world.hero.focus >= skill.cost);
  }

  function cancel(reason) {
    if (!casting || (reason === "dodge" && !canDodge())) return false;
    const event = { ...casting, reason };
    casting = null;
    world.bus.emit("vault:skill:cancel", event);
    return true;
  }

  function canDodge() {
    return !casting || table[casting.slot].cancelOnDodge !== false;
  }

  function land() {
    const cast = casting, skill = table[cast.slot];
    casting = null;
    // Spending on landing makes a cancelled cast free, including a checkpoint mid-windup.
    world.addFocus(-skill.cost);
    cooldowns[cast.slot] = skill.cooldown;
    world.bus.emit("vault:skill:land", { ...cast });
    skill.land(world, cast);
  }

  function cast(slot, intent = {}) {
    if (!canCast(slot)) return false;
    const skill = table[slot];
    if (skill.cancelBasic) cancelPlayerAttack(world.playerAttack);
    casting = { slot, skill: skill.id, classId: world.data.classId, x: world.hero.x, z: world.hero.z,
      aim: { ...world.aim }, cursor: intent.cursor ? { ...intent.cursor } : null,
      duration: skill.cast ?? 0, remaining: skill.cast ?? 0 };
    world.bus.emit("vault:skill:cast", { ...casting });
    if (casting && casting.remaining <= 0) land();
    return true;
  }

  function advance(dt) {
    for (const slot of Object.keys(cooldowns)) {
      cooldowns[slot] -= dt;
      if (cooldowns[slot] <= 1e-9) delete cooldowns[slot];
    }
    if (!casting) return;
    casting.remaining -= dt;
    if (casting.remaining <= 1e-9) { casting.remaining = 0; land(); }
  }

  return { table, cooldowns, get casting() { return casting; }, canCast, cast, cancel, canDodge, advance };
}

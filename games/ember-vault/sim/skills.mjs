import { cancelPlayerAttack, isDodging } from "../combat.mjs";
import { aimDirection } from "../aim.mjs";
import { ARCANIST } from "./skills/arcanist.mjs";
import { RANGER } from "./skills/ranger.mjs";
import { WARDEN } from "./skills/warden.mjs";

export const SKILLS = { warden: WARDEN, arcanist: ARCANIST, ranger: RANGER };

export function createSkills(world, base = SKILLS[world.data.classId]) {
  const cooldowns = {};
  let casting = null, pending = null, build, table;

  // A node can override numbers or replace land(world, cast, skill). Resetting the
  // tree rebuilds this view, never the active cooldowns or a cast already in flight.
  function current() {
    if (build !== world.build) {
      build = world.build;
      table = { ...base };
      for (const { skill, variant } of build.entries) {
        if (variant && base[skill]) table[skill] = { ...table[skill], ...variant };
      }
    }
    return table;
  }

  function canCast(slot) {
    const skill = current()[slot];
    return Boolean(slot !== "basic" && skill?.land && !casting && !world.skills.dash && !cooldowns[slot]
      && !(skill.movement && !world.statuses.speed("hero"))
      && world.hero.hp > 0 && !isDodging(world.dodge) && !world.statuses.get("hero", "stagger")
      && (world.playerAttack.pending <= 0 || skill.cancelBasic)
      && world.hero.focus >= skill.cost);
  }

  function cancel(reason) {
    if (!casting || (reason === "dodge" && !canDodge())) return false;
    const event = { ...casting, reason };
    casting = pending = null;
    world.bus.emit("vault:skill:cancel", event);
    return true;
  }

  function canDodge() {
    return !casting || pending.cancelOnDodge !== false;
  }

  function land() {
    const cast = casting, skill = pending;
    casting = pending = null;
    // Spending on landing makes a cancelled cast free, including a checkpoint mid-windup.
    world.addFocus(-skill.cost);
    if (skill.cooldown) cooldowns[cast.slot] = skill.cooldown;
    world.bus.emit("vault:skill:land", { ...cast, x: world.hero.x, z: world.hero.z });
    skill.land(world, cast, skill);
  }

  function cast(slot, intent = {}) {
    const skill = current()[slot];
    if (!canCast(slot)) {
      if (slot !== "basic" && skill?.land) {
        const reason = cooldowns[slot] ? "cooldown" : world.hero.focus < skill.cost ? "focus"
          : skill.movement && !world.statuses.speed("hero") ? "root" : "busy";
        world.bus.emit("vault:skill:refused", { slot, skill: skill.id, reason, cost: skill.cost,
          focus: world.hero.focus, cooldown: cooldowns[slot] ?? 0 });
      }
      return false;
    }
    if (skill.cancelBasic) cancelPlayerAttack(world.playerAttack);
    const cursor = intent.cursor ? { x: intent.cursor.x, z: intent.cursor.z } : null;
    const aim = cursor ? aimDirection(world.hero, cursor, world.aim) : aimDirection({ x: 0, z: 0 }, intent.aim ?? world.aim, world.aim);
    pending = skill;
    casting = { slot, skill: skill.id, classId: world.data.classId, x: world.hero.x, z: world.hero.z,
      aim: { ...aim }, cursor, cost: skill.cost, cooldown: skill.cooldown,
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
    if (pending.movement && !world.statuses.speed("hero")) { cancel("root"); return; }
    casting.remaining -= dt;
    if (casting.remaining <= 1e-9) { casting.remaining = 0; land(); }
  }

  return { get table() { return current(); }, cooldowns, dash: null, get casting() { return casting; }, canCast, cast, cancel, canDodge, advance };
}

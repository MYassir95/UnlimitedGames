import { isAttacking, isInvulnerable, knockback } from "../combat.mjs";
import { FOCUS } from "./focus.mjs";
import { callBack, enemyBlocks, leaveAttack } from "./enemies.mjs";
import { EXPOSED, isOpen, shieldBlow, takeCounter } from "./shield.mjs";

/**
 * Every damage source, including shots and ground effects, goes through the same dodge and health rules.
 * `overTime` marks ticks: they never stop the action, push, or count as a hit for triggers.
 * `status` marks damage already carried by the target, which a dodge cannot avoid.
 * `depth` counts the item and passive effects that led to this damage. Theirs behaves like a tick.
 * `basic` marks the ordinary attack, and `rewarded` that this swing or shot has already earned its Focus.
 * `blockable` says where a blow comes from, so that a raised shield can meet it. Without it, no shield helps.
 * Returns whether the blow arrived in full.
 */
export function hit(world, request) {
  const { targetId, attackerId, attack } = request;
  const target = world.actors.get(targetId);
  if (!target || target.hp <= 0 || (target.boss && !world.zone.arenaLocked)) return false;
  if (targetId === "hero" && !request.status && isInvulnerable(world.dodge)) {
    // One roll through several blows, or through a burning area, is still one dodge.
    if (!world.dodge.rewarded) world.addFocus(FOCUS.evade);
    world.dodge.rewarded = true;
    world.bus.emit("vault:dodge:evade", { attackerId, attack });
    return false;
  }
  if (request.amount > 0) {
    if (attackerId === "hero" && enemyBlocks(world, target, request)) return false;
    const blow = { overTime: Boolean(request.overTime || request.depth), amount: request.amount * world.statuses.incoming(targetId) };
    if (targetId === "hero") {
      const met = world.shield && request.blockable ? shieldBlow(world, request, blow.amount) : null;
      if (met?.result === "timed") return false;
      if (met?.result) Object.assign(blow, { blocked: met.result, amount: met.amount });
      blow.amount = world.bonuses.taken(blow);
    } else if (attackerId === "hero") {
      const stance = world.enemyAttacks.get(targetId);
      if (request.basic && takeCounter(stance)) blow.counter = true;
      blow.amount = world.bonuses.dealt(blow, target);
      if (isOpen(stance) && stance.exposed) blow.amount *= EXPOSED;
      // Trading blows with a guardian gives up the opening, without slowing the controls.
      if (target.boss && world.bonuses.shaken) blow.amount *= 0.4;
    }
    if (blow.counter) {
      const { counterArea: radius, counterDamage } = world.stats, { x, z } = target;
      world.bus.emit("vault:shield:counter", { targetId, x, z });
      if (radius) world.area({ team: "hero", attackerId: "hero", kind: "shockwave", x, z, shape: { type: "circle", radius }, except: targetId, duration: 0.05,
        damage: request.amount * counterDamage, depth: (request.depth ?? 0) + 1 });
    }
    if (blow.amount > 0) world.bus.emit("rpg:damage:request", { ...request, ...blow });
    // What the shield held does not shove or cling.
    if (blow.blocked === "block") return false;
  }
  for (const status of request.statuses ?? []) world.statuses.apply(targetId, { attackerId, ...status });
  return true;
}

export function connectDamage(world) {
  const { actors, bus, enemyAttacks, hitStop, zone } = world;
  const unsubscribe = [
    bus.on("rpg:health:changed", ({ targetId, health }) => {
      const actor = actors.get(targetId);
      if (actor) actor.hp = health;
      if (actor?.boss && actor.phase !== 2 && health > 0 && health <= actor.maxHp / 2) {
        // It shakes everything off, so its new pattern is always seen before it can be knocked down.
        actor.phase = 2;
        world.statuses.clear(targetId);
        enemyAttacks.delete(targetId);
        actor.timer = 0.25;
        bus.emit("vault:guardian:phase", { id: targetId, phase: 2, floor: world.floor.floor });
      }
    }),
    bus.on("rpg:health:depleted", ({ targetId }) => {
      world.statuses.clear(targetId);
      if (targetId === "hero") {
        world.skills.cancel("death");
        world.deathTimer = 0.75;
        return;
      }
      leaveAttack(world, actors.get(targetId));
      callBack(world, actors.get(targetId));
      if (actors.get(targetId)?.boss) {
        // Its echoes fall silent with it.
        enemyAttacks.delete(`loose:${targetId}`);
        world.fuses = world.fuses.filter(({ enemy }) => enemy.id !== targetId);
        zone.bossDefeated = true;
        zone.arenaLocked = false;
      }
    }),
    bus.on("rpg:combat:on-hit", ({ targetId, attackerId, amount, attack, direction, projectileKind, knockback: push, basic, rewarded, overTime = false, depth = 0, blocked, counter }) => {
      const target = actors.get(targetId);
      if (!target) return;
      const killing = target.hp <= 0;
      if (attackerId === "hero" && targetId !== "hero") {
        if (basic && !rewarded) world.addFocus(FOCUS.basic);
        if (killing) world.addFocus(FOCUS.kill);
      }
      // What the hero has no part in, such as a trap catching an enemy, does not stop the action.
      if (!overTime && (targetId === "hero" || attackerId === "hero")) hitStop.impact({ killing: killing || counter, heavy: amount >= 25 || Boolean(target.boss) });
      if (!overTime && !killing && amount > 0) world.statuses.struck(targetId);
      const braced = (target.boss || target.kind === "archer" || target.kind === "bearer") && isAttacking(enemyAttacks.get(targetId));
      if (direction && push !== false && !overTime && targetId !== "hero" && !braced) knockback(target, direction, world.move);
      bus.emit("vault:impact", { targetId, attackerId, amount, x: target.x, z: target.z,
        killing, attack, direction, projectileKind, overTime, depth, ...(blocked && { blocked }), ...(counter && { counter }) });
      if (targetId !== "hero" && killing) bus.emit("vault:enemy:death", { id: target.id, x: target.x, z: target.z });
    }),
  ];
  return () => unsubscribe.forEach((stop) => stop());
}

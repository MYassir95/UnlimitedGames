import { createCharacterMotion } from "../../../template/src/graphics/index.js";
import { createArpgCamera } from "../../../template/src/genres/arpg/index.js";
import { createScreenShake } from "../../../template/src/vfx/index.js";
import { createGameAudio, readAudioSettings } from "../audio.mjs";
import { createDodge, DODGE, isDodging } from "../combat.mjs";
import { createCombatEffects } from "../effects.mjs";
import { ROLL } from "../render/figures.mjs";
import { planAlcoves } from "../render/scenery.mjs";
import { createSmoothing } from "../render/smoothing.mjs";
import { HIT_FLASH } from "../visuals.mjs";
import { worldAt } from "../zone.mjs";
import { showDamageNumber } from "./damage-numbers.mjs";

export function createPresentation({ session, view }) {
  const { bus, preferences } = session;
  const camera = createArpgCamera({ yaw: 0, pitch: 0.9, distance: 18, far: 300, smoothing: 8 });
  const smoothing = createSmoothing(), shake = createScreenShake(bus);
  const animations = new Map(), flashes = new Map();
  const idle = { enemyAttacks: new Map(), dodge: createDodge(), projectiles: [] };
  let visualTime = 0;
  const poseOf = (id, alpha = 1) => animations.get(id)?.sample(alpha);
  const actorOf = (id) => session.world?.actors.get(id);
  const effects = createCombatEffects({ bus, poseOf, actorOf, weaponOf: () => view.hero });
  const audio = createGameAudio({ bus, poseOf, actorOf, stepsOf: () => view.hero?.steps ?? null });
  Object.assign(preferences, readAudioSettings(preferences));

  function enterZone(floor, seed, point) {
    animations.clear();
    flashes.clear();
    effects.reset();
    view.enterZone(floor, seed);
    audio.enterZone(planAlcoves(floor, seed).filter(({ kind }) => kind === "brazier"));
    camera.followImmediately({ x: point.x, y: 0, z: point.z });
    smoothing.snap();
  }

  bus.on("vault:zone:entered", ({ floor, seed }) => {
    enterZone(floor, seed, session.world.hero);
    for (const [id, actor] of session.world.actors) animations.set(id, createCharacterMotion({ x: actor.x, z: actor.z }));
  });
  bus.on("vault:portal", () => audio.play("portal"));
  bus.on("vault:skill:cast", ({ classId }) => {
    if (classId !== "arcanist") audio.play(classId === "ranger" ? "draw" : "swing", { rate: 0.85 });
  });
  bus.on("vault:skill:land", ({ classId, skill }) => {
    if (skill !== "fan-of-arrows") audio.play({ warden: "hit", ranger: "bow", arcanist: "cast" }[classId], { rate: 0.85 });
  });
  bus.on("vault:item", () => audio.play("item"));
  bus.on("vault:outcome", ({ victory }) => { if (victory) audio.play("victory"); });
  bus.on("vault:attack:start", ({ attackerId }) => {
    if (attackerId === "hero") animations.get("hero").trigger("attack");
  });
  bus.on("vault:attack:swing", ({ attackerId }) => animations.get(attackerId)?.trigger("attack"));
  bus.on("vault:impact", ({ targetId, amount }) => {
    const target = actorOf(targetId);
    animations.get(targetId)?.trigger("hit");
    flashes.set(targetId, visualTime + HIT_FLASH);
    if (preferences.highEffects) bus.emit("vfx:shake", { magnitude: targetId === "hero" ? 0.2
      : 0.1 + (target.hp <= 0 ? 0.08 : 0) + (target.boss ? 0.06 : 0), duration: 0.2 });
    showDamageNumber({ camera, view, target, amount });
  });

  function begin(dt, playing) {
    smoothing.begin(camera.target, visualTime);
    visualTime += dt;
    effects.update(dt);
    shake.update(dt);
    for (const [id, until] of flashes) if (until <= visualTime) flashes.delete(id);
    if (playing) smoothing.pose(session.world.enemyAttacks, session.world.dodge);
  }

  function pose(dt, previous, dying) {
    const { hero, enemies, enemyAttacks, aim, dodge } = session.world;
    for (const enemy of enemies) {
      const area = !dying && enemyAttacks.get(enemy.id)?.area;
      const yaw = area ? Math.atan2(area.dx, area.dz) : Math.atan2(hero.x - enemy.x, hero.z - enemy.z);
      animations.get(enemy.id).update({ x: enemy.x, z: enemy.z, yaw, dead: enemy.hp <= 0 }, dt);
    }
    const facing = !dying && isDodging(dodge) ? { x: dodge.dx, z: dodge.dz } : session.world.skills.casting?.aim ?? aim;
    animations.get("hero").update({ x: hero.x, z: hero.z, yaw: Math.atan2(facing.x, facing.z), dead: dying }, dt);
    if (dying) return;
    const dx = hero.x - previous.x, dz = hero.z - previous.z, moved = Math.hypot(dx, dz);
    camera.follow({ x: hero.x + (moved ? dx / moved * 0.5 : 0), y: 0, z: hero.z + (moved ? dz / moved * 0.5 : 0) });
    camera.update(dt);
  }

  function render(alpha, paused) {
    const { data, projectiles, enemyAttacks, dodge } = session.world ?? idle;
    const target = camera.target, drawn = smoothing.sample(alpha, target, visualTime);
    audio.frame({ x: target.x, z: target.z, yaw: camera.yaw, paused,
      boss: session.active && Boolean(data?.zone?.arenaLocked) && !data.zone.bossDefeated && data.player.hp > 0 });
    const sway = preferences.highEffects && shake.trauma > 0 ? 0.15 : 0;
    camera.setTarget({ x: drawn.target.x + shake.offset.x * sway, y: drawn.target.y + shake.offset.y * sway, z: drawn.target.z + shake.offset.z * sway });
    const shots = projectiles.map((shot) => smoothing.projectile(shot, data?.player.hp > 0 ? drawn.alpha : 1));
    const rolled = smoothing.dodge(dodge, drawn.alpha);
    view.render({ source: camera, data, time: drawn.time, alpha: drawn.alpha, flashes, animations, projectiles: shots, enemyAttacks: smoothing.attacks(enemyAttacks, drawn.alpha),
      dodge: rolled < DODGE.duration * ROLL.fade[2] ? { progress: rolled / DODGE.duration, yaw: Math.atan2(dodge.dx, dodge.dz) } : null,
      actionOf: (id, pose) => effects.actionOf(session.world, id, pose, drawn.alpha),
      drawEffects: (batch) => effects.render(batch, camera.getViewProjection(view.size.width / view.size.height),
        { world: session.world, alpha: drawn.alpha, projectiles: shots }) });
    camera.setTarget(target);
  }

  return {
    camera, audio, begin, hold: smoothing.hold, pose, render,
    showHall(floor) { enterZone(floor, "threshold", worldAt(floor.entrance)); },
    setQuality(high) { effects.setEnabled(high); view.setQuality(high); },
    dispose() { effects.dispose(); audio.dispose(); shake.dispose(); },
  };
}

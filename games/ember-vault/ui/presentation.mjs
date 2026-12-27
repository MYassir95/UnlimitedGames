import { createCharacterMotion } from "../../../template/src/graphics/index.js";
import { createArpgCamera } from "../../../template/src/genres/arpg/index.js";
import { createScreenShake } from "../../../template/src/vfx/index.js";
import { createGameAudio, readAudioSettings } from "../audio.mjs";
import { createDodge, DODGE, isDodging } from "../combat.mjs";
import { createCombatEffects } from "../effects.mjs";
import { ROLL } from "../render/figures.mjs";
import { planAlcoves } from "../render/scenery.mjs";
import { createSmoothing } from "../render/smoothing.mjs";
import { generateFloor } from "../rules.mjs";
import { HIT_FLASH } from "../visuals.mjs";
import { worldAt } from "../zone.mjs";
import { showDamageNumber } from "./damage-numbers.mjs";
import { createStage } from "./stage.mjs";

export function createPresentation({ session, view }) {
  const { bus, preferences } = session;
  const camera = createArpgCamera({ yaw: 0, pitch: 0.9, distance: 18, far: 300, smoothing: 8 });
  const smoothing = createSmoothing(), shake = createScreenShake(bus);
  const animations = new Map(), flashes = new Map();
  const idle = { enemyAttacks: new Map(), dodge: createDodge(), projectiles: [] };
  const stage = createStage();
  let visualTime = 0, hall = null, threshold = null;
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
    stage.leave(camera);
    threshold = null;
    enterZone(floor, seed, session.world.hero);
    for (const [id, actor] of session.world.actors) animations.set(id, createCharacterMotion({ x: actor.x, z: actor.z }));
  });
  bus.on("vault:portal", () => audio.play("portal"));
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

  /**
   * The chosen hero standing at the threshold, for the screens before a run. The scene is given an empty zone of its
   * own, so nothing here enters the rules or a save.
   */
  function showHero(shot, classId) {
    // An older layout is pinned, so the shots keep their composition when the generator changes.
    hall ??= generateFloor({ seed: "threshold", floor: 1, layoutVersion: 2 });
    const point = worldAt(hall.entrance);
    if (!threshold) enterZone(hall, "threshold", point);
    if (threshold?.data.classId !== classId) {
      view.changeHero();
      const boss = { id: "nobody", kind: "gatekeeper", boss: true, hp: 0, maxHp: 1, ...point };
      threshold = { ...idle, data: { classId, player: { ...point, hp: 1 }, zone: { enemies: [], boss, treasure: {}, shop: {} } } };
      animations.set("hero", createCharacterMotion(point));
      if (shot === "hero") animations.get("hero").trigger("attack");
    }
    stage.show(shot, point);
  }

  function begin(dt, playing) {
    smoothing.begin(camera.target, visualTime);
    visualTime += dt;
    effects.update(dt);
    shake.update(dt);
    for (const [id, until] of flashes) if (until <= visualTime) flashes.delete(id);
    if (playing) smoothing.pose(session.world.enemyAttacks, session.world.dodge);
    else if (threshold) {
      smoothing.pose();
      animations.get("hero").update({ ...worldAt(hall.entrance), yaw: stage.facing() }, dt);
    }
  }

  function pose(dt, previous, dying) {
    const { hero, enemies, enemyAttacks, aim, dodge } = session.world;
    for (const enemy of enemies) {
      const area = !dying && enemyAttacks.get(enemy.id)?.area;
      const yaw = area ? Math.atan2(area.dx, area.dz) : Math.atan2(hero.x - enemy.x, hero.z - enemy.z);
      animations.get(enemy.id).update({ x: enemy.x, z: enemy.z, yaw, dead: enemy.hp <= 0 }, dt);
    }
    const facing = !dying && isDodging(dodge) ? { x: dodge.dx, z: dodge.dz } : aim;
    animations.get("hero").update({ x: hero.x, z: hero.z, yaw: Math.atan2(facing.x, facing.z), dead: dying }, dt);
    if (dying) return;
    const dx = hero.x - previous.x, dz = hero.z - previous.z, moved = Math.hypot(dx, dz);
    camera.follow({ x: hero.x + (moved ? dx / moved * 0.5 : 0), y: 0, z: hero.z + (moved ? dz / moved * 0.5 : 0) });
    camera.update(dt);
  }

  function render(alpha, paused) {
    const { data, projectiles, enemyAttacks, dodge } = threshold ?? session.world ?? idle;
    if (threshold) {
      stage.frame(camera, smoothing.sample(alpha, camera.target, visualTime).time);
      smoothing.snap();
    }
    const target = camera.target, drawn = smoothing.sample(alpha, target, visualTime);
    audio.frame({ x: target.x, z: target.z, yaw: camera.yaw, paused,
      boss: session.active && Boolean(data?.zone?.arenaLocked) && !data.zone.bossDefeated && data.player.hp > 0 });
    const sway = preferences.highEffects && shake.trauma > 0 ? 0.15 : 0;
    camera.setTarget({ x: drawn.target.x + shake.offset.x * sway, y: drawn.target.y + shake.offset.y * sway, z: drawn.target.z + shake.offset.z * sway });
    const shots = projectiles.map((shot) => smoothing.projectile(shot, data?.player.hp > 0 ? drawn.alpha : 1));
    const rolled = smoothing.dodge(dodge, drawn.alpha);
    view.render({ source: camera, data, time: drawn.time, alpha: drawn.alpha, flashes, animations, projectiles: shots, enemyAttacks: smoothing.attacks(enemyAttacks, drawn.alpha),
      dodge: rolled < DODGE.duration * ROLL.fade[2] ? { progress: rolled / DODGE.duration, yaw: Math.atan2(dodge.dx, dodge.dz) } : null,
      drawEffects: (batch) => effects.render(batch, camera.getViewProjection(view.size.width / view.size.height), { alpha: drawn.alpha, projectiles: shots }) });
    camera.setTarget(target);
  }

  return {
    camera, audio, begin, hold: smoothing.hold, pose, render,
    showHero,
    setQuality(high) { effects.setEnabled(high); view.setQuality(high); },
    dispose() { effects.dispose(); audio.dispose(); shake.dispose(); },
  };
}

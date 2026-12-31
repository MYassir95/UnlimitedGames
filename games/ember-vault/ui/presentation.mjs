import { createCharacterMotion } from "../../../template/src/graphics/index.js";
import { createArpgCamera } from "../../../template/src/genres/arpg/index.js";
import { createScreenShake } from "../../../template/src/vfx/index.js";
import { createGameAudio, readAudioSettings } from "../audio.mjs";
import { createDodge, DODGE, isDodging } from "../combat.mjs";
import { createCombatEffects } from "../effects.mjs";
import { createBlast } from "../render/blast.mjs";
import { ROLL } from "../render/figures.mjs";
import { planAlcoves } from "../render/scenery.mjs";
import { createSmoothing } from "../render/smoothing.mjs";
import { generateFloor } from "../rules.mjs";
import { actorSize, HIT_FLASH } from "../visuals.mjs";
import { weighBlows, WEIGHTS } from "../weight.mjs";
import { worldAt } from "../zone.mjs";
import { showDamageNumber } from "./damage-numbers.mjs";
import { createDirector, inTheFight, PLAY_VIEW } from "./director.mjs";
import { createStage } from "./stage.mjs";

/** How each guardian greets whoever steps into its arena, if not with a blow to the ground from overhead. */
const ROARS = { "vault-heart": "pound" };
/** When a guardian draws itself up in a staged moment, and how long that takes. Then it strikes the ground. */
const DRAWN = { guardian: { from: 0.5, takes: 0.9 }, phase: { from: 0.05, takes: 0.4 } };

export function createPresentation({ session, view }) {
  const { bus, preferences } = session;
  const camera = createArpgCamera({ ...PLAY_VIEW, far: 300, smoothing: 7 }), director = createDirector({ camera, bus });
  const smoothing = createSmoothing(), shake = createScreenShake(bus);
  const animations = new Map(), flashes = new Map();
  const blows = weighBlows(bus);
  const idle = { enemyAttacks: new Map(), dodge: createDodge(), projectiles: [] };
  const stage = createStage();
  let visualTime = 0, previousTime = 0, hall = null, threshold = null, roar = null, framed = null;
  const poseOf = (id, alpha = 1) => animations.get(id)?.sample(alpha);
  const actorOf = (id) => session.world?.actors.get(id);
  const effects = createCombatEffects({ bus, poseOf, actorOf, weaponOf: () => view.hero });
  const blast = createBlast({ bus, poseOf, actorOf });
  const audio = createGameAudio({ bus, poseOf, actorOf, stepsOf: () => view.hero?.steps ?? null });
  Object.assign(preferences, readAudioSettings(preferences));

  function enterZone(floor, seed, point) {
    animations.clear();
    flashes.clear();
    effects.reset();
    previousTime = 0;
    blast.reset();
    view.enterZone(floor, seed);
    audio.enterZone(planAlcoves(floor, seed).filter(({ kind }) => kind === "brazier"), floor.floor);
    camera.followImmediately({ x: point.x, y: 0, z: point.z });
    smoothing.snap();
  }

  bus.on("vault:zone:entered", ({ floor, seed }) => {
    stage.leave(camera);
    director.end();
    director.arrive();
    threshold = roar = null;
    enterZone(floor, seed, session.world.hero);
    // A sleeper stands with its face to the camera until it wakes.
    for (const [id, { x, z, asleep }] of session.world.actors) animations.set(id, createCharacterMotion({ x, z, yaw: asleep ? Math.PI : 0 }));
  });
  bus.on("vault:enemy:join", ({ id, x, z }) => {
    const { hero } = session.world;
    animations.set(id, createCharacterMotion({ x, z, yaw: Math.atan2(hero.x - x, hero.z - z) }));
  });
  bus.on("vault:event:start", () => { if (preferences.highEffects) bus.emit("vfx:shake", { magnitude: 0.4, duration: 0.5 }); });
  bus.on("vault:guardian:phase", ({ id, floor }) => {
    director.stage("phase", actorOf(id), { guardian: id, floor });
    prepareRoar(actorOf(id));
  });
  bus.on("vault:arena:sealed", ({ floor }) => {
    const { boss } = session.world.zone;
    director.stage("guardian", boss, { from: session.world.hero, guardian: boss.id, floor });
    prepareRoar(boss);
  });
  bus.on("vault:hazard:strike", ({ points }) => {
    const { hero } = session.world, near = Math.min(...points.map(({ x, z }) => Math.hypot(x - hero.x, z - hero.z)));
    if (preferences.highEffects && near < 7) bus.emit("vfx:shake", { magnitude: 0.16 * (1 - near / 7), duration: 0.25 });
  });
  bus.on("vault:enemy:death", ({ id, x, z }) => { if (actorOf(id)?.boss) director.stage("triumph", { x, z }, { from: session.world.hero, guardian: id, floor: session.world.floor.floor }); });
  bus.on("vault:portal", () => audio.play("portal"));
  bus.on("vault:projectile:spawn", ({ charge, dx, dz }) => {
    if (charge === 1 && preferences.highEffects) director.push({ x: dx, z: dz }, 1.8);
  });
  bus.on("vault:skill:land", ({ slot, aim }) => {
    if (preferences.highEffects) director.push(aim, { secondary: 2.3, skill1: 2.3, skill2: 3.1, ultimate: 4.1 }[slot]);
  });
  bus.on("vault:pinned", ({ dx, dz }) => {
    if (preferences.highEffects) { director.push({ x: dx, z: dz }, 4); bus.emit("vfx:shake", { magnitude: 0.26, duration: 0.22 }); }
  });
  // What the blows leave behind on the floor.
  bus.on("vault:area:burst", (area) => { if (!area.charged || area.lit) view.scars.mark(area.kind, area, visualTime); });
  bus.on("vault:area:created", (area) => {
    if (area.kind !== "burning-ground") return;
    view.scars.mark(area.kind, area, visualTime);
    view.scars.burn(area, visualTime);
  });
  bus.on("vault:area:tick", ({ kind, x, z, shape: { radius } }) => {
    if (kind === "arrow-rain") view.scars.plant({ x, z, radius }, 7, visualTime);
    if (kind !== "starfall") return;
    const turn = Math.random() * Math.PI * 2, far = Math.random() * radius * 0.7;
    view.scars.mark(kind, { x: x + Math.sin(turn) * far, z: z + Math.cos(turn) * far, shape: { type: "circle", radius: 1.1 } }, visualTime);
  });
  bus.on("vault:attack:strike", ({ attackerId, boss, attack, area }) => view.scars.mark(boss ? attackerId : attack, area, visualTime));
  bus.on("vault:enemy:death", ({ id, x, z }) => view.scars.mark("fallen", { x, z, shape: { type: "circle", radius: 0.85 * actorSize(actorOf(id)) } }, visualTime + 0.7));
  bus.on("vault:item", () => audio.play("item"));
  bus.on("vault:outcome", ({ victory }) => { if (victory) audio.play("victory"); });
  bus.on("vault:attack:start", ({ attackerId }) => {
    if (attackerId === "hero") animations.get("hero").trigger("attack");
  });
  bus.on("vault:attack:swing", ({ attackerId }) => animations.get(attackerId)?.trigger("attack"));
  bus.on("vault:impact", ({ targetId, attackerId, amount, attack, killing, direction, overTime, blocked, counter }) => {
    // Behind the shield the hero stands firm, and only what leaks through is told.
    const target = actorOf(targetId), held = blocked === "block" && !killing;
    if (targetId === "hero" && killing) director.stage("defeat", target, { from: actorOf(attackerId) });
    const { push, shake } = WEIGHTS[blows.of({ attack, killing, counter })];
    if (!overTime && preferences.highEffects) {
      const from = targetId === "hero" ? actorOf(attackerId) : null, far = from && Math.hypot(target.x - from.x, target.z - from.z);
      director.push(far ? { x: (target.x - from.x) / far, z: (target.z - from.z) / far } : direction, targetId === "hero" ? held ? 2.2 : 5 : push);
    }
    if (!held) {
      animations.get(targetId)?.trigger("hit");
      flashes.set(targetId, visualTime + HIT_FLASH);
    }
    if (!overTime && preferences.highEffects) bus.emit("vfx:shake", { magnitude: targetId === "hero" ? held ? 0.12 : 0.2
      : shake + (target.boss && !counter ? 0.06 : 0), duration: 0.2 });
    if (preferences.numbers !== false) showDamageNumber({ camera, view, target, amount, kind: targetId === "hero" ? held ? "leaked" : "taken" : counter ? "counter" : overTime ? "lasting" : killing || amount >= 25 ? "heavy" : "dealt" });
  });

  bus.on("vault:shield:timed", ({ dx, dz }) => {
    if (preferences.highEffects) { director.push({ x: dx, z: dz }, 2.6); bus.emit("vfx:shake", { magnitude: 0.24, duration: 0.2 }); }
  });
  bus.on("vault:enemy:open", ({ id }) => {
    if (preferences.numbers !== false) showDamageNumber({ camera, view, target: actorOf(id), kind: "opened", text: "Open" });
  });
  bus.on("vault:shield:break", () => {
    if (preferences.highEffects) bus.emit("vfx:shake", { magnitude: 0.45, duration: 0.4 });
    if (preferences.numbers !== false) showDamageNumber({ camera, view, target: actorOf("hero"), kind: "taken", text: "Broken" });
  });
  bus.on("vault:enemy:block", ({ id, ward }) => {
    animations.get(id)?.trigger("hit");
    if (preferences.highEffects) director.push({ x: -session.world.aim.x, z: -session.world.aim.z }, 1.2);
    if (preferences.numbers !== false) showDamageNumber({ camera, view, target: actorOf(id), kind: "blocked", text: ward ? "Warded" : "Blocked" });
  });
  bus.on("vault:enemy:heal", ({ id, amount }) => {
    if (preferences.numbers !== false) showDamageNumber({ camera, view, target: actorOf(id), kind: "healed", text: `+${Math.ceil(amount)}` });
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

  function prepareRoar({ id, kind }) { roar = director.scene ? { id, swing: ROARS[kind] ?? "smash", landed: false } : null; }

  /** What a guardian does while the game is held for it, as it is met and as it turns: it draws up and strikes the ground. */
  function greet(dt) {
    if (!roar || !DRAWN[director.scene]) return null;
    const { from, takes } = DRAWN[director.scene], drawn = (director.clock - from) / takes;
    if (drawn < 1) return new Map([[roar.id, { swing: roar.swing, progress: Math.max(0, drawn) }]]);
    if (roar.landed === false) {
      roar.landed = 0;
      animations.get(roar.id).trigger("attack");
      if (director.scene === "guardian") audio.play("bosswindup", { gain: 1.3, rate: 0.8 });
    }
    // The blow lands half-way through the swing, as it does in a fight.
    const before = roar.landed;
    roar.landed += dt;
    if (before < 1 / 6 && roar.landed >= 1 / 6) {
      const { x, z } = actorOf(roar.id), yaw = animations.get(roar.id).sample(1).yaw;
      bus.emit("vault:attack:strike", { attackerId: roar.id, boss: true, area: { x, z, dx: Math.sin(yaw), dz: Math.cos(yaw), shape: { type: "circle", radius: 3 } } });
      if (preferences.highEffects) bus.emit("vfx:shake", { magnitude: 0.7, duration: 0.55 });
    }
    return new Map([[roar.id, { swing: roar.swing, progress: 0 }]]);
  }

  /** `dt` is real time and `paced` how much of it the game itself takes. */
  function begin(dt, playing, paced = dt) {
    previousTime = session.world?.time ?? 0;
    smoothing.begin(camera.target, visualTime);
    framed = { distance: camera.distance, pitch: camera.pitch, yaw: camera.yaw };
    visualTime += paced || dt;
    effects.update(paced || dt, threshold ? null : session.world);
    blast.update(paced || dt);
    shake.update(dt);
    for (const [id, until] of flashes) if (until <= visualTime) flashes.delete(id);
    if (playing) smoothing.pose(session.world.enemyAttacks, session.world.dodge);
    else if (threshold) {
      smoothing.pose();
      animations.get("hero").update({ ...worldAt(hall.entrance), yaw: stage.facing() }, dt);
    }
  }

  let gestures = null;
  function pose(dt, previous, dying, paced = dt) {
    const { hero, enemies, enemyAttacks, aim, dodge } = session.world, step = paced || dt;
    gestures = greet(dt);
    for (const enemy of enemies) {
      const state = !dying && enemyAttacks.get(enemy.id), area = state?.area;
      // Knocked open, it cannot follow the hero round.
      const yaw = enemy.asleep ? Math.PI : state?.opened > 0 ? animations.get(enemy.id).sample(1).yaw : area ? Math.atan2(area.dx, area.dz) : state?.yaw ?? Math.atan2(hero.x - enemy.x, hero.z - enemy.z);
      animations.get(enemy.id).update({ x: enemy.x, z: enemy.z, yaw, dead: enemy.hp <= 0 }, step);
    }
    const met = director.scene === "guardian" && actorOf(roar.id);
    const facing = met ? { x: met.x - hero.x, z: met.z - hero.z } : !dying && isDodging(dodge) ? { x: dodge.dx, z: dodge.dz } : session.world.skills.casting?.aim ?? aim;
    animations.get("hero").update({ x: hero.x, z: hero.z, yaw: Math.atan2(facing.x, facing.z), dead: dying }, step);
    const dx = hero.x - previous.x, dz = hero.z - previous.z, moved = Math.hypot(dx, dz) || 1;
    const cut = director.update(dt, { hero, aim: dying ? { x: 0, z: 0 } : aim, moved: { x: dx / moved, z: dz / moved }, foes: dying ? [] : inTheFight(session.world) });
    if (!cut) return;
    smoothing.snap();
    framed = null;
  }

  /** Whether whoever stands here is in the picture, by the camera of the last frame. */
  function seen({ x, z }) {
    const m = camera.getViewProjection(view.size.width / view.size.height), at = (row) => m[row] * x + m[row + 4] + m[row + 8] * z + m[row + 12];
    return at(3) > 0 && Math.abs(at(0)) < at(3) && Math.abs(at(1)) < at(3);
  }

  function render(alpha, paused) {
    const { data, projectiles, enemyAttacks, dodge } = threshold ?? session.world ?? idle;
    if (threshold) {
      stage.frame(camera, smoothing.sample(alpha, camera.target, visualTime).time);
      smoothing.snap();
    }
    const target = camera.target, drawn = smoothing.sample(alpha, target, visualTime);
    const world = !threshold && session.active ? session.world : null;
    audio.frame({ x: target.x, z: target.z, yaw: camera.yaw, paused, world: director.scene ? null : world, seen, scene: director.scene,
      foes: world ? inTheFight(world) : [], health: world ? world.hero.hp / world.stats.health : 1,
      boss: session.active && Boolean(data?.zone?.arenaLocked) && !data.zone.bossDefeated && data.player.hp > 0 });
    // Every tremble and push of the picture passes here, so this is where the player's choice counts.
    const moved = director.still ? 0 : preferences.shake ?? 1, sway = preferences.highEffects && shake.trauma > 0 ? 0.15 * moved : 0;
    const push = threshold ? 0 : moved, kick = { x: director.offset.x * push, z: director.offset.z * push }, now = { distance: camera.distance, pitch: camera.pitch, yaw: camera.yaw };
    camera.setTarget({ x: drawn.target.x + shake.offset.x * sway + kick.x, y: drawn.target.y + shake.offset.y * sway, z: drawn.target.z + shake.offset.z * sway + kick.z });
    if (framed && !threshold) for (const key of ["distance", "pitch", "yaw"]) camera[key] = framed[key] + (now[key] - framed[key]) * drawn.alpha;
    const shots = projectiles.map((shot) => smoothing.projectile(shot, data?.player.hp > 0 ? drawn.alpha : 1));
    const rolled = smoothing.dodge(dodge, drawn.alpha);
    const hazardTime = previousTime + ((session.world?.time ?? 0) - previousTime) * drawn.alpha;
    view.render({ source: camera, data, time: drawn.time, hazardTime, alpha: drawn.alpha, flashes, animations, gestures, staged: !threshold && director.scene !== null, projectiles: shots, enemyAttacks: smoothing.attacks(enemyAttacks, drawn.alpha),
      dodge: rolled < DODGE.duration * ROLL.fade[2] ? { progress: rolled / DODGE.duration, yaw: Math.atan2(dodge.dx, dodge.dz) } : null,
      blast: threshold ? null : blast,
      actionOf: (id, pose) => !threshold && !director.scene && effects.actionOf(session.world, id, pose, drawn.alpha),
      drawEffects: (batch) => effects.render(batch, camera.getViewProjection(view.size.width / view.size.height),
        { world: threshold || director.scene ? null : session.world, alpha: drawn.alpha, projectiles: shots }) });
    camera.setTarget(target);
    Object.assign(camera, now);
  }

  return {
    camera, director, audio, begin, hold: smoothing.hold, pose, render,
    showHero,
    setQuality(high) { effects.setEnabled(high); view.setQuality(high); },
    /** Whether high quality is too much for this machine. Never during a fight, because the change takes a moment. */
    get overwhelmed() { return view.overwhelmed && (Boolean(threshold) || !session.active || !inTheFight(session.world).length); },
    dispose() { effects.dispose(); blast.dispose(); audio.dispose(); shake.dispose(); },
  };
}

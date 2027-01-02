import * as THREE from "../vendor/three/three.module.js";
import { EFFECT_LIMITS } from "../effects.mjs";
import { actorSize, AFFIX_COLORS, crowdLight, hitFlash, projectileHeight, sunkBy, windupState } from "../visuals.mjs";
import { createAssetLoader, loadVaultAssets } from "./assets.mjs";
import { floorModels } from "./library.mjs";
import { createSoftBatch } from "./batch.mjs";
import { buildEnvironment } from "./environment.mjs";
import { createMaterials, createSharedUniforms, SHADOW_ACTORS } from "./materials.mjs";
import { createFigureActor } from "./figure-actor.mjs";
import { FIGURES } from "./figures.mjs";
import { createOverlays } from "./overlays.mjs";
import { createPacer, screenInterval } from "./pacing.mjs";
import { createPost } from "./post.mjs";
import { createArrow, createBolt, createFlames } from "./props.mjs";
import { createScars } from "./scars.mjs";
import { addSilhouette, markEnemy } from "./silhouette.mjs";
import { createSky } from "./sky.mjs";

const HIGH_PIXELS = 3.6e6, LOW_PIXELS = 1.4e6;
const SHADOW_REACH = 21;
/** Seconds until a guardian that turns glows through every crack. */
const TURNS = 0.6;
const restingPose = (actor) => ({ x: actor.x, z: actor.z, yaw: 0, speed: 0, forward: 0, strafe: 0, stride: 0, attack: 0, hit: 0, death: actor.hp <= 0 ? 1 : 0 });

/** A veiled sky with a low sun, so metal and standing water have something to reflect. */
function createSurroundings(renderer) {
  const scene = new THREE.Scene(), generator = new THREE.PMREMGenerator(renderer);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: "varying vec3 vDirection; void main() { vDirection = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `varying vec3 vDirection; void main() {
      vec3 d = normalize(vDirection); vec3 color = mix(vec3(0.045, 0.055, 0.065), vec3(0.25, 0.35, 0.46), smoothstep(-0.25, 0.7, d.y));
      float sun = max(0.0, dot(d, normalize(vec3(17.0, 15.0, 20.0))));
      color += vec3(1.5, 1.05, 0.55) * pow(sun, 5.0) * 0.4 + vec3(6.0, 4.3, 2.4) * pow(sun, 60.0);
      gl_FragColor = vec4(color, 1.0); }`,
  }));
  scene.add(sky);
  const target = generator.fromScene(scene, 0.03);
  generator.dispose();
  sky.geometry.dispose();
  sky.material.dispose();
  return target;
}

/**
 * Draws the vault. Game state goes in through `render`; nothing here writes back to it.
 * The caller's template camera stays authoritative, so picking and damage numbers line up.
 */
export function createVaultView(canvas, { diagnostics, onProgress } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, stencil: true, powerPreference: "high-performance" });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 1, 1, 120), shared = createSharedUniforms();
  scene.background = shared.uFog.value;
  const surroundings = createSurroundings(renderer);
  scene.environment = surroundings.texture;
  scene.environmentIntensity = 0.62;
  const moon = new THREE.DirectionalLight("#ffe3c0", 5.0), hero = new THREE.PointLight("#ffc894", 9, 9, 1.6), feature = new THREE.PointLight("#ffffff", 0, 9, 1.8);
  moon.castShadow = true;
  moon.shadow.mapSize.set(2048, 2048);
  Object.assign(moon.shadow.camera, { left: -SHADOW_REACH, right: SHADOW_REACH, top: SHADOW_REACH, bottom: -SHADOW_REACH, near: 1, far: 80 });
  moon.shadow.bias = -0.0006;
  moon.shadow.normalBias = 0.035;
  moon.shadow.radius = 3;
  scene.add(moon, moon.target, hero, feature);
  const batch = createSoftBatch({ maxQuads: EFFECT_LIMITS.quads, shared }), overlays = createOverlays(shared), scars = createScars({ shared, createArrow, createFlames }), sky = createSky(shared);
  scene.add(scars.object, batch.object, overlays.object, sky.object);
  const arrows = [createArrow()], bolts = [createBolt(shared)], actors = new Map(), size = { width: 1, height: 1 };
  arrows[0].visible = bolts[0].visible = false;
  scene.add(arrows[0], bolts[0]);
  const eye = new THREE.Vector3(), target = new THREE.Vector3(), forward = new THREE.Vector3(), lightRight = new THREE.Vector3(), lightUp = new THREE.Vector3();
  const moonOffset = new THREE.Vector3(17, 21, 20), sphere = new THREE.Sphere(new THREE.Vector3(), 3), frustum = new THREE.Frustum(), clip = new THREE.Matrix4();
  let high = true, density = 1, assets = null, materials = null, environment = null, post = null, current = null, disposed = false, pacer = createPacer(), drawnAt = 0;

  function fit() {
    const budget = Math.sqrt((high ? HIGH_PIXELS : LOW_PIXELS) / (size.width * size.height));
    const ratio = Math.min(high ? density : 1, budget) * pacer.scale;
    renderer.setPixelRatio(ratio);
    renderer.setSize(size.width, size.height, false);
    camera.aspect = size.width / size.height;
    post?.dispose();
    const pixels = renderer.getDrawingBufferSize(new THREE.Vector2());
    post = high ? createPost(renderer, { width: pixels.x, height: pixels.y }) : null;
  }

  function clearActors() {
    for (const view of actors.values()) { view.object.removeFromParent(); view.dispose(); }
    actors.clear();
  }

  function rebuild() {
    clearActors();
    environment?.dispose();
    environment = null;
    if (!assets || !current) return;
    materials?.dispose();
    materials = createMaterials(shared, assets.textures, { high });
    for (const texture of Object.values(assets.textures)) texture.anisotropy = Math.min(high ? 8 : 2, renderer.capabilities.getMaxAnisotropy());
    overlays.setPaving(assets.textures.floor_arh, high);
    environment = buildEnvironment({ ...current, assets, materials, shared, high, moon });
    scene.add(environment.group);
    current.warm = true;
  }

  function actorFor(id, actor, kind, hostile) {
    if (!actors.has(id)) {
      const model = assets.figures[kind], { glow = "#ff6a2a", molten } = FIGURES[kind], { source, toMetres } = model;
      const affix = AFFIX_COLORS[actor?.affix];
      const drawnWith = [materials.figure(source, { hostile, toMetres, affix, molten }), materials.glow(affix?.light ?? glow, { molten, toMetres })];
      const view = createFigureActor({ kind, hostile, actor, model, motion: assets.motion, materials: drawnWith });
      if (hostile) drawnWith.forEach(markEnemy);
      else drawnWith.push(view.silhouette = addSilhouette(view, high ? 1 : 0.55));
      actors.set(id, view);
      scene.add(view.object);
    }
    return actors.get(id);
  }

  /**
   * A shader that has been compiled stays for as long as the game runs. The library frees one with the last material
   * that uses it, so without this every new zone would compile the same shaders again, with the game standing still.
   */
  let kept = 0;
  function keepPrograms(phase) {
    const { programs } = renderer.info;
    for (; kept < programs.length; kept += 1) {
      programs[kept].usedTimes += 1;
      diagnostics?.program(programs[kept], phase);
    }
  }

  /** Upload geometry and maps under the veil. One of each kind suffices, including later waves.
   * Draw into a tiny target with the real lights, so even the first enemy uses an existing shader. */
  function warmFloor(zone, classId) {
    actorFor("hero", null, classId, false);
    const enemies = [zone.boss, ...zone.enemies];
    const needed = new Set(floorModels(current.floor.floor, enemies));
    const hidden = [];
    for (const actor of enemies) {
      const view = actorFor(actor.id, actor, actor.kind, true);
      view.object.visible = needed.delete(actor.kind);
      hidden.push(view);
    }
    for (const kind of needed) hidden.push(actorFor(`warm:${kind}`, { id: kind }, kind, true));
    const target = new THREE.WebGLRenderTarget(1, 1);
    const shadows = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    environment.group.visible = false;
    try {
      overlays.warm(() => {
        // compile traverses even hidden scenery, projectiles and scars. Low draws to
        // the canvas, so its tone mapping and output colour space differ from High.
        renderer.setRenderTarget(high ? target : null);
        renderer.compile(scene, camera);
        renderer.setRenderTarget(target);
        renderer.render(scene, camera);
      });
      keepPrograms("warmup");
    } finally {
      renderer.setRenderTarget(null);
      target.dispose();
      environment.group.visible = true;
      renderer.shadowMap.autoUpdate = shadows;
      for (const view of hidden) view.object.visible = false;
    }
    current.warm = false;
  }

  function placeCamera(source) {
    const flat = Math.cos(source.pitch) * source.distance;
    forward.set(Math.sin(source.yaw), 0, Math.cos(source.yaw));
    target.copy(source.target);
    eye.copy(target).addScaledVector(forward, -flat);
    eye.y += Math.sin(source.pitch) * source.distance;
    camera.position.copy(eye);
    sky.object.position.copy(eye);
    camera.lookAt(target);
    if (camera.fov !== source.fov) camera.fov = source.fov;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    shared.uForward.value.set(forward.x, forward.z);
    shared.uFocus.value.copy(target);
    frustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  }

  /** Moves the shadow area in whole shadow texels, which stops shadow edges crawling as the player walks. */
  function placeMoon() {
    const texel = SHADOW_REACH * 2 / moon.shadow.mapSize.x;
    lightUp.copy(moonOffset).normalize();
    lightRight.set(0, 1, 0).cross(lightUp).normalize();
    lightUp.cross(lightRight);
    const a = Math.round(target.dot(lightRight) / texel) * texel - target.dot(lightRight), b = Math.round(target.dot(lightUp) / texel) * texel - target.dot(lightUp);
    moon.target.position.copy(target).addScaledVector(lightRight, a).addScaledVector(lightUp, b);
    moon.position.copy(moon.target.position).add(moonOffset);
    moon.target.updateMatrixWorld();
  }

  /** Which way a blow drives whoever it hits: away from the one who struck, as far as the picture can tell. */
  const lastBlow = { x: 0, z: 1 };
  function away(from, to) {
    const x = to.x - from.x, z = to.z - from.z, far = Math.hypot(x, z);
    return far > 0.01 ? { x: x / far, z: z / far } : null;
  }

  function drawActor(id, actor, kind, hostile, pose, { flash, crowd = 1, ...state }) {
    sphere.center.set(pose.x, 1, pose.z);
    const known = actors.get(id);
    // A little beyond the screen edge, so shadows do not pop in.
    sphere.radius = 4;
    const seen = pose.death < 1 && frustum.intersectsSphere(sphere);
    if (!seen) { if (known) known.object.visible = false; return false; }
    const view = known ?? actorFor(id, actor, kind, hostile), dissolve = Math.max(0, (pose.death - 0.5) / 0.5);
    if (actor?.boss && actor.phase === 2) view.turnedAt ??= state.time;
    // Eased, so nobody blinks as they step in or strike.
    view.crowd = view.crowd === undefined ? crowd : view.crowd + (crowd - view.crowd) * Math.min(1, Math.max(0, state.time - view.shownAt) * 9);
    view.shownAt = state.time;
    const fury = view.turnedAt === undefined ? 0 : Math.min(1, (state.time - view.turnedAt) / TURNS) * (1 - pose.death);
    for (const { material: { userData: { uniforms } } } of view.meshes) {
      // Low has no sparks or slash trails to mark a hit, so there the figure itself lights up more.
      uniforms.uFlash.value = flash * (high ? 0.65 : 1);
      uniforms.uDissolve.value = dissolve;
      if (uniforms.uCrowd) uniforms.uCrowd.value = view.crowd;
      if (fury) uniforms.uFury?.value.set(FIGURES[kind].glow).multiplyScalar(fury);
    }
    view.update(pose, state);
    return true;
  }

  function drawProjectiles(projectiles) {
    const used = { ranger: 0, bolt: 0 };
    for (const projectile of projectiles) {
      const isArrow = projectile.kind === "ranger", pool = isArrow ? arrows : bolts, index = isArrow ? used.ranger++ : used.bolt++;
      if (!pool[index]) scene.add(pool[index] = isArrow ? createArrow() : createBolt(shared));
      pool[index].visible = true;
      pool[index].position.set(projectile.x, projectileHeight(projectile), projectile.z);
      pool[index].rotation.y = Math.atan2(projectile.dx, projectile.dz);
    }
    for (let i = used.ranger; i < arrows.length; i++) arrows[i].visible = false;
    for (let i = used.bolt; i < bolts.length; i++) bolts[i].visible = false;
  }

  // Nothing is drawn while files load, so this times the screen itself.
  const beats = [];
  requestAnimationFrame(function beat(now) {
    if (assets || disposed || beats.length >= 120) return;
    if (drawnAt) beats.push(now - drawnAt);
    drawnAt = now;
    requestAnimationFrame(beat);
  });

  const ready = loadVaultAssets(createAssetLoader({ onProgress })).then((loaded) => {
    if (disposed) return;
    assets = loaded;
    pacer = createPacer({ interval: screenInterval(beats) });
    rebuild();
  });

  return {
    ready, renderer, scars,
    prepareFloor(level, enemies) { return assets.prepare(floorModels(level, enemies)); },
    get size() { return size; },
    /** Whether high quality is too much for this machine. */
    get overwhelmed() { return high && pacer.overwhelmed; },
    /** The hero as last drawn: `steps` taken, and the held weapon through `reach`, `at` and `bow`. Null until it is on screen. */
    get hero() { return actors.get("hero") ?? null; },
    resize({ width, height, dpr }) {
      Object.assign(size, { width, height });
      density = dpr;
      pacer.reset();
      fit();
    },
    setQuality(value) {
      if (high === value) return;
      high = value;
      moon.castShadow = high;
      pacer.reset();
      fit();
      rebuild();
    },
    /** Another class takes the hero's place without rebuilding the zone. */
    changeHero() {
      const known = actors.get("hero");
      known?.object.removeFromParent();
      known?.dispose();
      actors.delete("hero");
    },
    enterZone(floor, seed) {
      current = { floor, seed };
      scars.clear();
      overlays.setGround(floor);
      if (pacer.enterZone()) fit();
      rebuild();
    },
    render({ source, data = null, time, hazardTime, eventStates, alpha = 1, flashes = new Map(), animations = new Map(), gestures = null, staged = false, projectiles = [], enemyAttacks = new Map(), dodge = null, blast = null, drawEffects = null, actionOf = () => null }) {
      if (!environment) { renderer.setRenderTarget(null); renderer.clear(); return; }
      const now = performance.now();
      if (pacer.frame(now - drawnAt)) fit();
      drawnAt = now;
      placeCamera(source);
      placeMoon();
      shared.uTime.value = time;
      if (blast) blast.write(shared);
      else shared.uBlast.value.w = 0;
      const zone = data?.zone, seen = [], blockers = shared.uActors.value;
      hero.visible = Boolean(zone);
      if (current.warm && zone && zone.boss.id !== "nobody") {
        const start = diagnostics && performance.now();
        warmFloor(zone, data.classId);
        diagnostics?.add("warmup", start);
      }
      let blocked = 0, heroPose = null;
      const block = (pose, actor) => {
        if (blocked < SHADOW_ACTORS) blockers[blocked++].set(pose.x, pose.z, actorSize(actor), 1 - Math.min(1, pose.death * 1.4));
      };
      if (zone) {
        const pose = heroPose = animations.get("hero")?.sample(alpha) ?? restingPose(data.player);
        drawActor("hero", null, data.classId, false, pose, { time, dodge, action: actionOf("hero", pose), blow: lastBlow, flash: hitFlash(flashes.get("hero"), time) });
        const own = actors.get("hero");
        if (own) own.silhouette.visible = pose.death === 0 && !staged;
        block(pose, null);
        hero.position.set(pose.x, 2.5, pose.z);
        const near = [];
        let closest = Infinity;
        for (const enemy of [...zone.enemies, zone.boss]) {
          const enemyPose = animations.get(enemy.id)?.sample(alpha) ?? restingPose(enemy), attack = enemyAttacks.get(enemy.id), gesture = gestures?.get(enemy.id);
          const line = away(pose, enemyPose), gap = Math.hypot(enemyPose.x - pose.x, enemyPose.z - pose.z);
          if (line && enemyPose.attack > 0.2 && enemyPose.attack < 0.65 && gap < closest) {
            closest = gap;
            Object.assign(lastBlow, { x: -line.x, z: -line.z });
          }
          const windup = gesture?.progress ?? windupState(attack).progress;
          if (!drawActor(enemy.id, enemy, enemy.kind, true, enemyPose, { time, blow: line, crowd: enemy.boss ? 1 : crowdLight(gap, windup), action: actionOf(enemy.id, enemyPose), windup, swing: gesture?.swing ?? attack?.attack?.swing, sunk: sunkBy(enemy), flash: hitFlash(flashes.get(enemy.id), time) })) continue;
          seen.push({ enemy, pose: enemyPose, attack });
          near.push({ pose: enemyPose, enemy, distance: Math.hypot(enemyPose.x - target.x, enemyPose.z - target.z) });
        }
        near.sort((a, b) => a.distance - b.distance).forEach((entry) => block(entry.pose, entry.enemy));
      }
      for (let i = blocked; i < SHADOW_ACTORS; i++) blockers[i].w = 0;
      drawProjectiles(projectiles);
      scars.update(time);
      const overlayStart = diagnostics && performance.now();
      overlays.update(seen, camera, zone ? enemyAttacks : [], time, heroPose, zone?.boss.id);
      diagnostics?.add("overlays", overlayStart);
      const pixels = renderer.getPixelRatio() * size.height * camera.projectionMatrix.elements[5];
      const lit = environment.update({ zone, hero: heroPose, staged, time, hazardTime, eventStates, yaw: source.yaw, focus: target, pixels });
      feature.intensity = lit ? 7 : 0;
      if (lit) { feature.position.set(lit.position.x, lit.position.y || 1.3, lit.position.z); feature.color.set(lit.color); }
      shared.uArena.value.w = zone?.bossDefeated ? 0 : zone?.arenaLocked ? 0.75 : 0.16;
      batch.clear();
      drawEffects?.(batch);
      const drawStart = diagnostics && performance.now();
      if (post) post.render(scene, camera, diagnostics);
      else {
        renderer.render(scene, camera);
        diagnostics?.add("scene", drawStart);
      }
      diagnostics?.add("draw", drawStart);
      diagnostics?.resources(renderer.info, Boolean(post));
      keepPrograms("draw");
    },
    dispose() {
      disposed = true;
      clearActors();
      for (const mesh of [...arrows, ...bolts]) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
      environment?.dispose();
      materials?.dispose();
      post?.dispose();
      batch.dispose();
      overlays.dispose();
      scars.dispose();
      sky.dispose();
      surroundings.dispose();
      renderer.dispose();
    },
  };
}

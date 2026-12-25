import { createContourMeshes, createLighting, createSphereMesh, createOrganicRockMesh, createCylinderMesh, createStoneMaterial,
  createUnlitMaterial, mergeScaledMeshes } from "../../template/src/graphics/index.js";
import { TILE_SIZE, blocked, floorField, worldAt } from "./zone.mjs";
import { ENEMY_WINDUP, PLAYER_IMPACT_DELAY } from "./combat.mjs";

const sphere = createSphereMesh({ segments: 18, rings: 12 });
const rockMesh = createOrganicRockMesh({ segments: 16, rings: 10, seed: 3 });
const cylinder = createCylinderMesh({ segments: 16 });
const stone = ["#5d5753", "#514e55", "#5a4d49"].map(createStoneMaterial);
const wall = createStoneMaterial("#49423f");
const rock = createStoneMaterial("#665d56");
const flame = createUnlitMaterial("#ffad50");
const warning = createUnlitMaterial("#ff6548");
const portalLight = createUnlitMaterial("#8be9ef");
const portalDark = createUnlitMaterial("#398f9f");
const sceneMeshes = new WeakMap();

function meshesFor(zone) {
  if (sceneMeshes.has(zone)) return sceneMeshes.get(zone);
  const surfaces = createContourMeshes({ width: zone.width, height: zone.height, cellSize: TILE_SIZE,
    isOpen: (x, y) => !blocked(zone, x, y), wallHeight: 0.9,
    heightAt: (x, z) => 0.8 + 0.18 * Math.sin(x * 0.29) * Math.cos(z * 0.37) });
  const rocks = [], debris = [], torches = [], flames = [];
  for (let z = 1; z < zone.height - 1; z++) for (let x = 1; x < zone.width - 1; x++) {
    if (!blocked(zone, x, z) && (x * 29 + z * 17) % 43 === 0) {
      debris.push({ x: x * TILE_SIZE + 0.3, y: 0.025, z: z * TILE_SIZE - 0.2, sx: 0.25, sy: 0.025, sz: 0.12 });
    }
    if (!blocked(zone, x, z) || (x * 19 + z * 31) % 4 !== 0
      || [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([dx, dz]) => blocked(zone, x + dx, z + dz))) continue;
    const wx = x * TILE_SIZE, wz = z * TILE_SIZE, radius = 0.5;
    if ([[radius, 0], [-radius, 0], [0, radius], [0, -radius]].some(([dx, dz]) => floorField(zone, wx + dx, wz + dz) >= 0.48)) continue;
    const variation = ((x * 17 + z * 23) % 7) / 20;
    rocks.push({ x: wx, y: 0.36, z: wz, sx: 0.45 + variation, sy: 0.38 + variation, sz: 0.45 + variation });
    if ((x * 13 + z * 7) % 19 === 0) {
      torches.push({ x: wx, y: 0.65, z: wz, sx: 0.09, sy: 0.65, sz: 0.09 });
      flames.push({ x: wx, y: 1.4, z: wz, sx: 0.12, sy: 0.24, sz: 0.12 });
    }
  }
  const result = { ...surfaces, rocks: rocks.length ? mergeScaledMeshes(rockMesh, rocks) : null,
    debris: debris.length ? mergeScaledMeshes(sphere, debris) : null,
    torches: torches.length ? mergeScaledMeshes(cylinder, torches) : null,
    flames: flames.length ? mergeScaledMeshes(sphere, flames) : null };
  sceneMeshes.set(zone, result);
  return result;
}

function oval(renderer, position, scale, color, rotation = {}) {
  renderer.drawMesh(sphere, { position, scale, rotation }, color);
}

function rod(renderer, position, scale, color, rotation = {}) {
  renderer.drawMesh(cylinder, { position, scale, rotation }, color);
}

function strikeAmount(pose) {
  return Math.sin((1 - pose.attack) * Math.PI) * Number(pose.attack > 0);
}

function weaponPose(strike) {
  return { x: -0.59, y: 1.05 + strike * 0.2, z: 0.25 + strike * 0.35, angle: 0.4 + strike, half: 0.52 };
}

// World positions along the hero's held weapon; `at` takes a distance from its centre towards the tip.
export function heroWeapon(pose) {
  const weapon = weaponPose(strikeAmount(pose));
  const c = Math.cos(pose.yaw), s = Math.sin(pose.yaw);
  return { half: weapon.half, at(distance) {
    const z = weapon.z + Math.sin(weapon.angle) * distance;
    return { x: pose.x + weapon.x * c + z * s, y: weapon.y + Math.cos(weapon.angle) * distance, z: pose.z - weapon.x * s + z * c };
  } };
}

function figure(renderer, actor, kind, color, pose, time, hostile) {
  if (pose.death >= 1) return;
  const boss = Boolean(actor.boss), size = boss ? 1.65 : actor.elite ? 1.15 : 1;
  const shrink = Math.max(0.01, hostile ? 1 - Math.max(0, pose.death - 0.6) / 0.4 : 1 - pose.death);
  const fall = hostile ? pose.death * 1.3 : 0;
  const yaw = pose.yaw, c = Math.cos(yaw), s = Math.sin(yaw);
  const gait = Math.sin(pose.stride) * Math.min(1, pose.speed / 3);
  const strike = strikeAmount(pose);
  const breathe = Math.sin(time * 2.8) * 0.018;
  const local = (x, y, z) => {
    const tiltedY = y * Math.cos(fall) - z * Math.sin(fall);
    const tiltedZ = y * Math.sin(fall) + z * Math.cos(fall);
    return { x: pose.x + (x * c + tiltedZ * s) * size,
      y: Math.max(0.02, tiltedY + breathe - (hostile ? 0 : pose.death * 0.35)) * size * shrink,
      z: pose.z + (-x * s + tiltedZ * c) * size };
  };
  const part = (x, y, z, sx, sy, sz, material, rotation = {}) => oval(renderer, local(x, y, z),
    { x: sx * size * shrink, y: sy * size * shrink, z: sz * size * shrink }, material,
    { ...rotation, x: (rotation.x ?? 0) + fall, y: yaw + (rotation.y ?? 0) });
  const cloth = hostile ? "#493b3c" : kind === "warden" ? "#394b53" : kind === "arcanist" ? "#4a385c" : "#374b39";
  const skin = hostile ? "#a98772" : "#c0aa97";
  oval(renderer, { x: pose.x, y: 0.012, z: pose.z }, { x: 0.52 * size, y: 0.012, z: 0.38 * size }, "#302b2a");
  part(-0.2 + gait * pose.strafe * 0.16, 0.36, gait * pose.forward * 0.2, 0.17, 0.37, 0.18, "#29282a", { x: gait * pose.forward * 0.35, z: -gait * pose.strafe * 0.25 });
  part(0.2 - gait * pose.strafe * 0.16, 0.36, -gait * pose.forward * 0.2, 0.17, 0.37, 0.18, "#29282a", { x: -gait * pose.forward * 0.35, z: gait * pose.strafe * 0.25 });
  part(0, 0.82, -0.07, 0.43, 0.56, 0.31, cloth);
  part(0, 1.05, 0.02, 0.39, 0.43, 0.27, color, { x: pose.hit * -0.18 });
  part(0, 1.56, 0.02, 0.25, 0.31, 0.24, skin);
  if (!hostile) {
    part(-0.09, 1.6, 0.245, 0.033, 0.035, 0.018, "#252225");
    part(0.09, 1.6, 0.245, 0.033, 0.035, 0.018, "#252225");
    part(0, 1.52, 0.255, 0.055, 0.07, 0.045, skin);
  }
  if (kind === "arcanist" || kind === "ranger") part(0, 1.7, -0.05, 0.3, 0.24, 0.27, cloth);
  part(-0.48, 1.08 + strike * 0.1, -gait * 0.08 + strike * 0.26, 0.16, 0.34, 0.17, color,
    { x: gait * 0.3 - strike + (pose.windup ?? 0) * 0.9 });
  part(0.48, 1.08, gait * 0.08, 0.16, 0.34, 0.17, color, { x: -gait * 0.3 });
  if (hostile) {
    part(-0.1, 1.58, 0.23, 0.045, 0.04, 0.025, flame);
    part(0.1, 1.58, 0.23, 0.045, 0.04, 0.025, flame);
    if (boss || actor.elite) {
      part(-0.25, 1.88, 0, 0.09, 0.35, 0.09, "#bba98a", { z: -0.4 });
      part(0.25, 1.88, 0, 0.09, 0.35, 0.09, "#bba98a", { z: 0.4 });
      part(0, 1.05, -0.2, 0.57, 0.52, 0.17, "#3b282a");
      if (kind === "hollow-king") {
        part(0, 1.88, 0, 0.36, 0.12, 0.3, "#c0a76e");
        part(0, 2.08, 0, 0.09, 0.25, 0.09, "#c0a76e");
      } else if (kind === "vault-heart") {
        part(0, 1.12, 0.28, 0.2, 0.25, 0.07, flame);
        part(-0.57, 1.43, 0, 0.22, 0.36, 0.22, "#956e66");
        part(0.57, 1.43, 0, 0.22, 0.36, 0.22, "#956e66");
      } else if (boss) {
        part(-0.53, 1.35, 0, 0.33, 0.23, 0.3, "#8d7770");
        part(0.53, 1.35, 0, 0.33, 0.23, 0.3, "#8d7770");
      }
    }
  } else {
    if (kind === "warden") {
      part(-0.4, 1.3, 0, 0.27, 0.18, 0.29, "#8d8980");
      part(0.4, 1.3, 0, 0.27, 0.18, 0.29, "#8d8980");
    } else {
      part(0, 0.72, -0.2, 0.43, 0.62, 0.17, cloth);
    }
    const weapon = weaponPose(strike);
    rod(renderer, local(weapon.x, weapon.y, weapon.z), { x: 0.045 * size, y: weapon.half * size * shrink, z: 0.045 * size },
      kind === "arcanist" ? "#a98b62" : "#b8aaa0", { y: yaw, x: weapon.angle });
    if (kind === "arcanist") part(weapon.x, weapon.y + weapon.half * Math.cos(weapon.angle),
      weapon.z + weapon.half * shrink * Math.sin(weapon.angle), 0.11, 0.13, 0.11, flame);
    if (kind === "ranger") part(0.46, 1.05, 0.1, 0.07, 0.55, 0.08, "#ae8c60");
  }
}

function marker(renderer, point, kind, time) {
  oval(renderer, { x: point.x, y: 0.3, z: point.z }, { x: 0.65, y: 0.32, z: 0.45 }, "#624536");
  oval(renderer, { x: point.x, y: 0.58, z: point.z }, { x: 0.67, y: 0.12, z: 0.47 }, kind === "shop" ? "#7ebc9d" : "#d0ad68");
  oval(renderer, { x: point.x, y: 0.95 + Math.sin(time * 2) * 0.1, z: point.z }, { x: 0.13, y: 0.2, z: 0.13 }, flame);
}

function portal(renderer, point, camera, time) {
  const right = { x: -Math.cos(camera.yaw), z: Math.sin(camera.yaw) };
  for (let i = 0; i < 24; i++) {
    const angle = i * Math.PI / 12;
    const radius = 1.1 + 0.06 * Math.sin(time * 3 + angle * 3);
    const offset = Math.sin(angle) * radius;
    oval(renderer, { x: point.x + right.x * offset, y: 1.55 + Math.cos(angle) * 1.4, z: point.z + right.z * offset },
      { x: 0.15, y: 0.16, z: 0.15 }, i % 3 ? portalLight : portalDark);
  }
  for (let i = 0; i < 8; i++) {
    const angle = time * 1.8 + i * Math.PI / 4;
    const offset = Math.sin(angle) * (0.25 + 0.1 * (i % 3));
    oval(renderer, { x: point.x + right.x * offset, y: 1.5 + Math.cos(angle) * 0.75, z: point.z + right.z * offset },
      { x: 0.07, y: 0.12, z: 0.07 }, portalLight);
  }
}

export function drawVault(renderer, camera, data, zone, time, high, flashes, animations, alpha, projectiles = [], enemyAttacks = new Map(), drawEffects = null) {
  const player = data?.player;
  const lighting = createLighting({ ambient: 0.4, direction: [-0.5, 0.8, -0.3], color: "#b9a8a2",
    pointLights: player ? [{ position: [player.x, 3, player.z], color: "#ffad68", range: 12, intensity: 0.8 }] : [] });
  if (!renderer.beginFrame("#100f14", camera, lighting) || !data?.zone || !zone) return;
  const geometry = meshesFor(zone);
  renderer.drawMesh(geometry.floor, {}, stone[(zone.floor - 1) % stone.length]);
  renderer.drawMesh(geometry.walls, {}, wall);
  if (geometry.rocks) renderer.drawMesh(geometry.rocks, {}, rock);
  if (geometry.debris) renderer.drawMesh(geometry.debris, {}, rock);
  if (geometry.torches) renderer.drawMesh(geometry.torches, {}, "#594536");
  if (geometry.flames) renderer.drawMesh(geometry.flames, {}, flame);
  const start = worldAt(zone.entrance);
  oval(renderer, { x: start.x + 1.2, y: 0.25, z: start.z + 1.2 }, { x: 0.4, y: 0.3, z: 0.4 }, "#49382e");
  oval(renderer, { x: start.x + 1.2, y: 0.65 + Math.sin(time * 7) * 0.04, z: start.z + 1.2 }, { x: 0.18, y: 0.33, z: 0.18 }, flame);
  for (const kind of ["treasure", "shop"]) {
    if (!data.zone[kind].claimed && data.zone[kind].item) marker(renderer, worldAt(zone[kind]), kind, time);
  }
  if (data.zone.bossDefeated) portal(renderer, worldAt(zone.arena.center), camera, time);
  const defaultPose = (actor) => ({ x: actor.x, z: actor.z, yaw: 0, speed: 0, forward: 0, strafe: 0, stride: 0, attack: 0, hit: 0, death: actor.hp <= 0 ? 1 : 0 });
  const hero = animations.get("hero")?.sample(alpha) ?? defaultPose(player);
  figure(renderer, player, data.classId, flashes.has("hero") ? "#fff0d6" : ({ warden: "#62727a", arcanist: "#675572", ranger: "#536348" }[data.classId]), hero, time, false);
  for (const projectile of projectiles) {
    const yaw = Math.atan2(projectile.dx, projectile.dz);
    if (projectile.kind === "ranger") {
      rod(renderer, { x: projectile.x, y: 1.05, z: projectile.z }, { x: 0.045, y: 0.38, z: 0.045 }, "#dbc39b",
        { x: Math.PI / 2, y: yaw });
      oval(renderer, { x: projectile.x + projectile.dx * 0.38, y: 1.05, z: projectile.z + projectile.dz * 0.38 },
        { x: 0.09, y: 0.07, z: 0.14 }, "#f4e3bf", { y: yaw });
      oval(renderer, { x: projectile.x - projectile.dx * 0.3, y: 1.05, z: projectile.z - projectile.dz * 0.3 },
        { x: 0.12, y: 0.07, z: 0.12 }, "#98734d", { y: yaw });
    } else {
      oval(renderer, { x: projectile.x, y: 1.05, z: projectile.z }, { x: 0.16, y: 0.16, z: 0.28 }, flame, { y: yaw });
    }
  }
  const warnings = [];
  for (const enemy of [...data.zone.enemies, data.zone.boss]) {
    const attack = enemyAttacks.get(enemy.id);
    const windup = attack?.windup > PLAYER_IMPACT_DELAY
      ? 1 - (attack.windup - PLAYER_IMPACT_DELAY) / (ENEMY_WINDUP - PLAYER_IMPACT_DELAY) : 0;
    const pose = { ...(animations.get(enemy.id)?.sample(alpha) ?? defaultPose(enemy)), windup };
    if (attack?.windup > 0 && enemy.hp > 0) warnings.push({ enemy, pose });
    figure(renderer, enemy, enemy.id, flashes.has(enemy.id) ? "#fff0d6" : enemy.boss ? "#704a42" : enemy.elite ? "#94684e" : "#76574b", pose, time, true);
    if (enemy.hp > 0 && enemy.hp < enemy.maxHp) {
      const y = enemy.boss ? 3.8 : 2.15;
      oval(renderer, { x: pose.x, y, z: pose.z }, { x: enemy.boss ? 0.8 : 0.45, y: 0.07, z: 0.07 }, "#291c1d");
      oval(renderer, { x: pose.x, y: y + 0.01, z: pose.z }, { x: (enemy.boss ? 0.8 : 0.45) * Math.max(0.01, enemy.hp / enemy.maxHp), y: 0.08, z: 0.08 }, "#bd5142");
    }
  }
  // Effects never write depth, so warnings drawn after them cannot be tinted or covered by them.
  drawEffects?.();
  for (const { enemy, pose } of warnings) {
    oval(renderer, { x: pose.x, y: 0.025, z: pose.z }, { x: enemy.boss ? 1.1 : 0.65, y: 0.018, z: enemy.boss ? 1.1 : 0.65 }, "#a94830");
    const y = enemy.boss ? 4.1 : enemy.elite ? 2.65 : 2.25;
    rod(renderer, { x: pose.x, y, z: pose.z }, { x: 0.065, y: 0.17, z: 0.065 }, warning);
    oval(renderer, { x: pose.x, y: y - 0.28, z: pose.z }, { x: 0.07, y: 0.07, z: 0.07 }, warning);
  }
}

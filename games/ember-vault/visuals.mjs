import { createLighting, createStoneMaterial, createUnlitMaterial } from "../../template/src/graphics/index.js";
import { TILE_SIZE, blocked, cellAt, worldAt } from "./zone.mjs";

const flame = createUnlitMaterial("#ff9d39");
const core = createUnlitMaterial("#ffdf88");
const eye = createUnlitMaterial("#ed783b");
const portalGlow = createUnlitMaterial("#72d8e6");
const tiles = ["#514d4d", "#5a5251", "#49494d", "#5b5350", "#504d4d"].map(createStoneMaterial);
const wall = createStoneMaterial("#413c3f");

export function drawVault(renderer, camera, data, zone, time, high, flashes) {
  const player = data?.player;
  const lighting = createLighting({ ambient: 0.38, direction: [-0.5, 0.8, -0.3], color: "#a89da2",
    pointLights: player ? [{ position: [player.x, 3, player.z], color: "#ffad68", range: 12, intensity: 0.8 }] : [] });
  if (!renderer.beginFrame("#100f14", camera, lighting) || !data?.zone || !zone) return;
  const box = (x, y, z, width, height, depth, color) => renderer.drawBox({ x, y, z, width, height, depth }, color);
  const p = data.player;
  const center = cellAt(p.x, p.z);
  const minX = Math.max(0, center.x - 12), maxX = Math.min(zone.width - 1, center.x + 12);
  const minY = Math.max(0, center.y - 12), maxY = Math.min(zone.height - 1, center.y + 12);
  for (let y = minY; y <= maxY; y++) {
    let start = -1;
    for (let x = minX; x <= maxX + 1; x++) {
      const open = x <= maxX && !blocked(zone, x, y);
      if (open && start < 0) start = x;
      if (!open && start >= 0) {
        box((start + x - 1) * TILE_SIZE / 2, -0.1, y * TILE_SIZE, (x - start) * TILE_SIZE, 0.2, TILE_SIZE, tiles[(y + zone.floor) % tiles.length]);
        start = -1;
      }
    }
  }
  for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) {
    if (!blocked(zone, x, y) || [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([dx, dy]) => blocked(zone, x + dx, y + dy))) continue;
    const wx = x * TILE_SIZE, wz = y * TILE_SIZE;
    const vx = wx - p.x, vz = wz - p.z;
    const towardCamera = vx * Math.sin(camera.yaw) + vz * Math.cos(camera.yaw) < 0;
    if (towardCamera && Math.hypot(vx, vz) < 8) continue;
    box(wx, 0.8, wz, TILE_SIZE, 1.6, TILE_SIZE, wall);
  }
  for (const kind of ["treasure", "shop"]) {
    const point = worldAt(zone[kind]);
    if (data.zone[kind].claimed || !data.zone[kind].item || Math.hypot(point.x - p.x, point.z - p.z) > 24) continue;
    box(point.x, 0.3, point.z, 1.1, 0.6, 0.75, "#5a3928");
    box(point.x, 0.64, point.z, 1.15, 0.12, 0.8, kind === "shop" ? "#76b89a" : "#c39755");
    box(point.x, 0.91 + Math.sin(time * 2) * 0.08, point.z, 0.18, 0.28, 0.18, core);
  }
  const entrance = worldAt(zone.entrance);
  if (Math.hypot(entrance.x - p.x, entrance.z - p.z) < 24) {
    box(entrance.x + 2, 0.3, entrance.z + 2, 0.8, 0.6, 0.8, "#49382e");
    box(entrance.x + 2, 0.75 + Math.sin(time * 7) * 0.04, entrance.z + 2, 0.35, 0.55, 0.35, flame);
  }
  if (data.zone.bossDefeated) {
    const portal = worldAt(zone.arena.center);
    if (Math.hypot(portal.x - p.x, portal.z - p.z) < 24) {
      box(portal.x - 1, 1.3, portal.z, 0.3, 2.6, 0.4, portalGlow);
      box(portal.x + 1, 1.3, portal.z, 0.3, 2.6, 0.4, portalGlow);
      box(portal.x, 2.6, portal.z, 2.3, 0.3, 0.4, portalGlow);
      box(portal.x, 0.1, portal.z, 2.2, 0.15, 1.4, portalGlow);
    }
  }
  const heroColor = flashes.has("hero") ? "#fff0d6" : ({ warden: "#62727a", arcanist: "#675572", ranger: "#536348" }[data.classId]);
  figure(box, p.x, p.z, heroColor, data.classId, false, false);
  for (const enemy of [...data.zone.enemies, data.zone.boss]) {
    if (enemy.hp <= 0 || Math.hypot(enemy.x - p.x, enemy.z - p.z) > 24) continue;
    const boss = enemy.boss;
    const color = flashes.has(enemy.id) ? "#fff0d6" : boss ? "#60413f" : enemy.elite ? "#94684e" : "#6b4c46";
    figure(box, enemy.x, enemy.z, color, enemy.id, true, boss);
    const size = boss ? 1.8 : 0.9;
    box(enemy.x, boss ? 2.95 : 1.8, enemy.z, size, 0.14, 0.12, "#1c191b");
    box(enemy.x - size * (1 - enemy.hp / enemy.maxHp) / 2, boss ? 2.96 : 1.81, enemy.z, size * enemy.hp / enemy.maxHp, 0.15, 0.13, "#b54839");
  }
}

function figure(box, x, z, color, kind, hostile, boss) {
  const s = boss ? 1.65 : 1;
  const b = (dx, y, dz, w, h, d, c = color) => box(x + dx * s, y * s, z + dz * s, w * s, h * s, d * s, c);
  b(-0.2, 0.3, 0, 0.27, 0.6, 0.34, "#29282b");
  b(0.2, 0.3, 0, 0.27, 0.6, 0.34, "#29282b");
  b(0, 0.95, 0, 0.75, 0.85, 0.48);
  b(0, 1.57, 0, 0.48, 0.48, 0.44, hostile ? "#aa9381" : "#b9a799");
  b(-0.55, 1.05, 0, 0.25, 0.7, 0.3);
  b(0.55, 1.05, 0, 0.25, 0.7, 0.3);
  if (hostile) {
    b(-0.13, 1.6, -0.23, 0.09, 0.07, 0.04, eye);
    b(0.13, 1.6, -0.23, 0.09, 0.07, 0.04, eye);
    if (boss) {
      b(-0.42, 1.85, 0, 0.18, 0.65, 0.2, "#c0aa8c");
      b(0.42, 1.85, 0, 0.18, 0.65, 0.2, "#c0aa8c");
      b(0, 0.95, 0.28, 1.1, 1.1, 0.18, "#3b282a");
      if (kind === "hollow-king") {
        b(0, 1.92, 0, 0.55, 0.18, 0.48, "#b39960");
        b(0, 2.08, 0, 0.12, 0.3, 0.12, "#b39960");
      } else if (kind === "vault-heart") {
        b(0, 1, -0.27, 0.4, 0.4, 0.12, eye);
        b(-0.72, 1.55, 0, 0.3, 0.55, 0.4, "#a17f77");
        b(0.72, 1.55, 0, 0.3, 0.55, 0.4, "#a17f77");
      } else {
        b(-0.68, 1.4, 0, 0.38, 0.32, 0.6, "#928078");
        b(0.68, 1.4, 0, 0.38, 0.32, 0.6, "#928078");
      }
    } else b(0, 1.7, 0, 0.55, 0.16, 0.5, "#4a3935");
  } else if (kind === "warden") {
    b(-0.5, 1.35, 0, 0.5, 0.3, 0.65, "#8c8881");
    b(0.5, 1.35, 0, 0.5, 0.3, 0.65, "#8c8881");
    b(0.72, 0.85, -0.1, 0.12, 1.2, 0.12, "#b5aaa0");
  } else if (kind === "arcanist") {
    b(0, 0.55, 0.1, 0.9, 0.65, 0.65, "#4a3b50");
    b(0, 1.83, 0, 0.58, 0.18, 0.58, "#49384c");
    b(-0.7, 1.15, 0, 0.1, 1.6, 0.1, "#9a7958");
    b(-0.7, 2, 0, 0.18, 0.18, 0.18, eye);
  } else {
    b(0, 1.72, 0, 0.58, 0.28, 0.55, "#394839");
    b(0, 0.85, 0.3, 0.75, 1.05, 0.14, "#344238");
    b(0.65, 1, 0, 0.1, 1.15, 0.1, "#a68a62");
  }
}

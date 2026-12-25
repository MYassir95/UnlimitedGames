import { createLighting, createStoneMaterial, createUnlitMaterial } from "../../template/src/graphics/index.js";

const lighting = createLighting({ ambient: 0.35, direction: [-0.5, 0.8, -0.3], color: "#a89da2",
  pointLights: [-4, 4].map((x) => ({ position: [x, 1.2, -4], color: "#ff963f", range: 6, intensity: 1.8 })) });
const flame = createUnlitMaterial("#ff9d39");
const core = createUnlitMaterial("#ffdf88");
const eye = createUnlitMaterial("#ed783b");
const tiles = ["#514d4d", "#5a5251", "#49494d", "#5b5350", "#504d4d"].map(createStoneMaterial);
const wall = createStoneMaterial("#413c3f");

export function drawVault(renderer, camera, data, room, time, high, flashes) {
  if (!renderer.beginFrame("#100f14", camera, lighting) || !data || !room) return;
  const box = (x, y, z, width, height, depth, color) => renderer.drawBox({ x, y, z, width, height, depth }, color);
  box(0, -0.34, 0, 14, 0.55, 14, "#201f23");
  for (let x = 0; x < 7; x++) for (let z = 0; z < 7; z++) {
    const px = x * 2 - 6, pz = z * 2 - 6;
    box(px, -0.045, pz, 1.94, 0.08, 1.94, tiles[(x * 17 + z * 11 + x * z) % tiles.length]);
    if (high && (x * 7 + z * 3) % 8 === 0) {
      box(px + 0.3, 0.002, pz, 0.025, 0.012, 0.8, "#242326");
      box(px + 0.46, 0.004, pz + 0.38, 0.35, 0.012, 0.025, "#242326");
    }
  }
  for (let i = -6; i <= 6; i += 2) {
    for (const [x, z, w, d] of [[i, -7, 1.94, 0.5], [i, 7, 1.94, 0.5], [-7, i, 0.5, 1.94], [7, i, 0.5, 1.94]]) {
      box(x, 0.65, z, w, 1.3, d, wall);
      box(x, 1.34, z, w, 0.12, d, "#534943");
    }
  }
  for (const x of [-5.8, 5.8]) for (const z of [-5.8, 5.8]) {
    box(x, 0.15, z, 1.15, 0.3, 1.15, "#4b4140");
    box(x, 1.15, z, 0.65, 2, 0.65, "#373336");
    box(x, 2.2, z, 1.05, 0.2, 1.05, "#514641");
  }
  for (const x of [-4, 4]) {
    box(x, 0.006, -4, 2.4, 0.015, 2.4, "#604333");
    box(x, 0.28, -4, 0.65, 0.55, 0.65, "#2b2627");
    box(x, 0.63, -4, 0.9, 0.18, 0.9, "#574237");
    const flicker = 0.08 * Math.sin(time * 8 + x);
    box(x, 0.94 + flicker / 2, -4, 0.35, 0.5 + flicker, 0.35, flame);
    box(x, 0.87, -4, 0.17, 0.25, 0.17, core);
  }
  if (high) {
    for (const x of [-3.8, 3.8]) {
      for (let y = 0.5; y < 1.9; y += 0.28) box(x, y, -6.68, 0.08, 0.18, 0.08, "#81776a");
    }
    for (const [x, z] of [[-4, 2], [4, 4], [-2, -4]]) {
      box(x, 0.05, z, 0.65, 0.08, 0.09, "#b4a893");
      box(x + 0.2, 0.06, z + 0.2, 0.1, 0.1, 0.5, "#a99c87");
    }
  }
  const p = data.player;
  const heroColor = flashes.has("hero") ? "#fff0d6" : ({ warden: "#62727a", arcanist: "#675572", ranger: "#536348" }[data.classId]);
  figure(box, p.x, p.z, heroColor, data.classId, false, false);
  for (const enemy of data.rooms[data.current].enemies) {
    if (enemy.hp <= 0) continue;
    const boss = room.type === "boss";
    const color = flashes.has(enemy.id) ? "#fff0d6" : boss ? "#60413f" : "#6b4c46";
    figure(box, enemy.x, enemy.z, color, enemy.id, true, boss);
    const size = boss ? 1.8 : 0.9;
    box(enemy.x, boss ? 2.95 : 1.8, enemy.z, size, 0.14, 0.12, "#1c191b");
    box(enemy.x - size * (1 - enemy.hp / enemy.maxHp) / 2, boss ? 2.96 : 1.81, enemy.z, size * enemy.hp / enemy.maxHp, 0.15, 0.13, "#b54839");
  }
  if (["treasure", "shop"].includes(room.type) && !data.rooms[data.current].claimed && data.rooms[data.current].item) {
    box(0, 0.3, -2, 1.1, 0.6, 0.75, "#5a3928");
    box(0, 0.64, -2, 1.15, 0.12, 0.8, "#c39755");
    box(0, 0.91 + Math.sin(time * 2) * 0.08, -2, 0.18, 0.28, 0.18, core);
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

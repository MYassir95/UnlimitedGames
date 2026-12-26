import { cameraGroundBasis } from "../../template/src/graphics/camera.js";
import { TILE_SIZE } from "./zone.mjs";

export function getMinimapTransform(floor, yaw, width, height) {
  const { right, forward } = cameraGroundBasis(yaw);
  // Fit the entire floor and objective markers at every camera angle.
  const scale = Math.min(width, height) / (Math.hypot(floor.width, floor.height) + 4);
  const a = right.x * scale, b = -forward.x * scale;
  const c = right.z * scale, d = -forward.z * scale;
  const x = (floor.width - 1) / 2, y = (floor.height - 1) / 2;
  return [a, b, c, d, width / 2 - a * x - c * y, height / 2 - b * x - d * y];
}

const plans = new WeakMap();

/** One pixel per cell; scaling it up with smoothing gives rounded walls instead of blocks. */
function planFor(floor, explored) {
  let plan = plans.get(floor);
  if (!plan) {
    const image = document.createElement("canvas");
    image.width = floor.width;
    image.height = floor.height;
    plans.set(floor, plan = { image, drawn: -1 });
  }
  if (plan.drawn === explored.length) return plan.image;
  plan.drawn = explored.length;
  const ctx = plan.image.getContext("2d");
  ctx.clearRect(0, 0, floor.width, floor.height);
  for (const index of explored) {
    if (floor.layers[0].data[index] !== 1) continue;
    ctx.fillStyle = "#b8a78d";
    ctx.fillRect(index % floor.width, Math.floor(index / floor.width), 1, 1);
  }
  return plan.image;
}

export function drawMinimap(canvas, { floor, yaw, explored, bossDefeated, player, aim }) {
  const width = canvas.clientWidth || 190, height = canvas.clientHeight || 170, density = Math.min(2, globalThis.devicePixelRatio || 1);
  if (canvas.width !== Math.round(width * density) || canvas.height !== Math.round(height * density)) {
    canvas.width = Math.round(width * density);
    canvas.height = Math.round(height * density);
  }
  const ctx = canvas.getContext("2d"), [a, b, c, d, e, f] = getMinimapTransform(floor, yaw, width, height);
  const at = (x, y) => [a * x + c * y + e, b * x + d * y + f];
  ctx.setTransform(density, 0, 0, density, 0, 0);
  ctx.clearRect(0, 0, width, height);
  ctx.save();
  ctx.transform(a, b, c, d, e, f);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  // A soft dark edge keeps the plan readable over sunlit paving. Drawn twice, as one pass is too faint.
  ctx.shadowColor = "#050506";
  ctx.shadowBlur = 5 * density;
  for (let pass = 0; pass < 2; pass++) ctx.drawImage(planFor(floor, explored), -0.5, -0.5);
  ctx.restore();
  const found = new Set(explored);
  const spot = (cell, color, radius) => {
    if (!found.has(cell.y * floor.width + cell.x)) return;
    ctx.beginPath();
    ctx.arc(...at(cell.x, cell.y), radius, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "#0b090a";
    ctx.stroke();
  };
  spot(floor.treasure, "#f5c65c", 3.6);
  spot(floor.shop, "#6fcf9d", 3.6);
  spot(floor.arena.center, bossDefeated ? "#7edcf2" : "#e2583e", 4.6);
  const [x, y] = at(player.x / TILE_SIZE, player.z / TILE_SIZE);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.atan2(b * aim.x + d * aim.z, a * aim.x + c * aim.z));
  ctx.beginPath();
  ctx.moveTo(6.5, 0); ctx.lineTo(-4.5, 4.3); ctx.lineTo(-2.4, 0); ctx.lineTo(-4.5, -4.3);
  ctx.closePath();
  ctx.fillStyle = "#fff6e6";
  ctx.strokeStyle = "#0b090a";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fill();
  ctx.restore();
}

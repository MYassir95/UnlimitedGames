import { cameraGroundBasis } from "../../template/src/graphics/camera.js";
import { TILE_SIZE, hazardPhase } from "./zone.mjs";

export function getMinimapTransform(floor, yaw, width, height, bounds = floor) {
  const { right, forward } = cameraGroundBasis(yaw);
  // Fit everything the player has found, at any yaw. Leave space around the
  // entrance so discovering the first bend doesn't immediately shrink the map.
  const across = Math.abs(right.x) * bounds.width + Math.abs(right.z) * bounds.height;
  const deep = Math.abs(forward.x) * bounds.width + Math.abs(forward.z) * bounds.height;
  const scale = Math.min((width - 10) / (across + 3), (height - 10) / (deep + 3));
  const a = right.x * scale, b = -forward.x * scale;
  const c = right.z * scale, d = -forward.z * scale;
  const x = bounds.cx ?? (floor.width - 1) / 2, y = bounds.cy ?? (floor.height - 1) / 2;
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
  if (plan.drawn === explored.length) return plan;
  plan.drawn = explored.length;
  plan.found = new Set(explored);
  const ctx = plan.image.getContext("2d");
  ctx.clearRect(0, 0, floor.width, floor.height);
  let left = floor.width, top = floor.height, right = -1, bottom = -1;
  for (const index of explored) {
    if (floor.layers[0].data[index] !== 1) continue;
    const x = index % floor.width, y = Math.floor(index / floor.width);
    left = Math.min(left, x); right = Math.max(right, x);
    top = Math.min(top, y); bottom = Math.max(bottom, y);
    ctx.fillStyle = "#b8a78d";
    ctx.fillRect(x, y, 1, 1);
  }
  plan.bounds = right < 0 ? floor : { cx: (left + right) / 2, cy: (top + bottom) / 2,
    width: Math.max(17, right - left + 1), height: Math.max(17, bottom - top + 1) };
  return plan;
}

const HAZARD_COLOR = { idle: "#d67a3a", warn: "#ffde77", active: "#ff4634" };
const EVENT_MARK = {
  shrine: { color: "#74e8fa", points: [[0, -5], [4, 0], [0, 5], [-4, 0]] },
  ambush: { color: "#d0a1ff", points: [[-4, -3.5], [4, -3.5], [4, 3.5], [-4, 3.5]] },
  champion: { color: "#ffe19c", points: [[-5, -3], [-2, -1], [0, -5], [2, -1], [5, -3], [3, 3], [-3, 3]] },
};

function drawSites(ctx, floor, found, at, scale, hazardTime, eventStates) {
  const known = (p) => found.has(p.y * floor.width + p.x);
  const size = Math.max(2.4, scale);
  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  for (const hazard of floor.hazards ?? []) {
    const cells = hazard.cells.filter(known);
    if (!cells.length) continue;
    // Draw only discovered cells, so finding one end never gives away the rest of the bank.
    ctx.beginPath();
    for (const cell of cells) {
      const [x, y] = at(cell.x, cell.y);
      ctx.moveTo(x, y);
      ctx.lineTo(x + 0.1, y);
    }
    ctx.strokeStyle = "#2c130e";
    ctx.lineWidth = size + 1.6;
    ctx.stroke();
    ctx.strokeStyle = HAZARD_COLOR[hazardPhase(hazard, hazardTime).phase];
    ctx.lineWidth = size;
    ctx.stroke();
  }
  for (const { id, kind, cell } of floor.events ?? []) {
    if (!known(cell)) continue;
    const [x, y] = at(cell.x, cell.y), { color, points } = EVENT_MARK[kind];
    const state = eventStates?.[id];
    ctx.beginPath();
    for (const [dx, dy] of points) ctx.lineTo(x + dx, y + dy);
    ctx.closePath();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = state === "active" ? "#fff6e6" : "#110d12";
    ctx.fillStyle = state === "used" ? "#746b62" : color;
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

export function drawMinimap(canvas, { floor, yaw, explored, bossDefeated, player, aim, hazardTime = 0, eventStates }) {
  const width = canvas.clientWidth || 190, height = canvas.clientHeight || 170, density = Math.min(2, globalThis.devicePixelRatio || 1);
  if (canvas.width !== Math.round(width * density) || canvas.height !== Math.round(height * density)) {
    canvas.width = Math.round(width * density);
    canvas.height = Math.round(height * density);
  }
  const { image, found, bounds } = planFor(floor, explored);
  const ctx = canvas.getContext("2d"), [a, b, c, d, e, f] = getMinimapTransform(floor, yaw, width, height, bounds);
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
  for (let pass = 0; pass < 2; pass++) ctx.drawImage(image, -0.5, -0.5);
  ctx.restore();
  drawSites(ctx, floor, found, at, Math.hypot(a, b), hazardTime, eventStates);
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

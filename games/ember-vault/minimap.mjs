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

/** The four sides of a cell, walked with the cell on the right, and the neighbour behind each. */
const SIDES = [[0, 0, 1, 0, 0, -1], [1, 0, 1, 1, 1, 0], [1, 1, 0, 1, 0, 1], [0, 1, 0, 0, -1, 0]];
const between = (a, b, share) => [a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share];

/**
 * The edge of the ground the player has found, as closed rounded loops in cells. `walls[i]` says whether the line from
 * `points[i]` to the next point is a wall. Elsewhere the ground goes on and is not found yet.
 */
export function outlineOf(floor, found) {
  const { width, layers: [{ data }] } = floor, ground = (x, y) => x >= 0 && y >= 0 && x < width && y < floor.height && data[y * width + x] === 1;
  const from = new Map();
  for (const index of found) {
    const x = index % width, y = Math.floor(index / width);
    if (!ground(x, y)) continue;
    SIDES.forEach(([ax, ay, bx, by, nx, ny], turn) => {
      const beyond = ground(x + nx, y + ny);
      if (beyond && found.has((y + ny) * width + x + nx)) return;
      const key = (y + ay) * (width + 1) + x + ax;
      if (!from.has(key)) from.set(key, []);
      from.get(key).push({ point: [x + ax - 0.5, y + ay - 0.5], end: (y + by) * (width + 1) + x + bx, turn, wall: !beyond });
    });
  }
  const loops = [];
  for (const [start, starts] of from) {
    while (starts.length) {
      const sides = [];
      let side = starts.pop();
      while (side) {
        sides.push(side);
        const next = from.get(side.end), around = next.findIndex(({ turn }) => turn === (side.turn + 1) % 4);
        // Two cells that only touch at a corner stay two shapes.
        side = around < 0 && side.end === start ? null : next.splice(Math.max(0, around), 1)[0];
      }
      loops.push(rounded(sides));
    }
  }
  return loops;
}

/** Joining the middles of the sides turns steps into slopes. Cutting the corners once more rounds them. */
function rounded(sides) {
  const after = (list, i) => list[(i + 1) % list.length];
  const middles = sides.map(({ point }, i) => between(point, after(sides, i).point, 0.5));
  const slopes = sides.map(({ wall }, i) => wall && after(sides, i).wall);
  return {
    points: middles.flatMap((point, i) => [between(point, after(middles, i), 0.25), between(point, after(middles, i), 0.75)]),
    walls: slopes.flatMap((wall, i) => [wall, wall || after(slopes, i)]),
  };
}

function planFor(floor, explored) {
  let plan = plans.get(floor);
  if (!plan) plans.set(floor, plan = { drawn: -1 });
  if (plan.drawn === explored.length) return plan;
  plan.drawn = explored.length;
  plan.found = new Set(explored);
  plan.ground = new Path2D();
  plan.walls = new Path2D();
  plan.unknown = new Path2D();
  for (const { points, walls } of outlineOf(floor, plan.found)) {
    points.forEach((point, i) => {
      if (i) plan.ground.lineTo(...point);
      else plan.ground.moveTo(...point);
      const line = walls[i] ? plan.walls : plan.unknown;
      if (i === 0 || walls[i - 1] !== walls[i]) line.moveTo(...point);
      line.lineTo(...points[(i + 1) % points.length]);
    });
    plan.ground.closePath();
  }
  let left = floor.width, top = floor.height, right = -1, bottom = -1;
  for (const index of explored) {
    if (floor.layers[0].data[index] !== 1) continue;
    const x = index % floor.width, y = Math.floor(index / floor.width);
    left = Math.min(left, x); right = Math.max(right, x);
    top = Math.min(top, y); bottom = Math.max(bottom, y);
  }
  plan.bounds = right < 0 ? floor : { cx: (left + right) / 2, cy: (top + bottom) / 2,
    width: Math.max(17, right - left + 1), height: Math.max(17, bottom - top + 1) };
  return plan;
}

const HAZARD_COLOR = { idle: "#d67a3a", warn: "#ffde77", active: "#ff4634" };
const EVENT_MARK = {
  shrine: { color: "#74e8fa", points: [[0, -5], [4, 0], [0, 5], [-4, 0]] },
  ambush: { color: "#d0a1ff", points: [[-4, -3.5], [4, -3.5], [4, 3.5], [-4, 3.5]] },
  // A ring with a gap, a flame and a bell.
  ring: { color: "#e9e2d2", points: [[-4, -2], [-2, -4], [2, -4], [4, -2], [4, 2], [2, 4], [-2, 4], [-4, 2]] },
  vigil: { color: "#ffab5c", points: [[0, -6], [3, -1], [3, 2], [0, 4], [-3, 2], [-3, -1]] },
  bell: { color: "#9fc6a4", points: [[-1.5, -5], [1.5, -5], [2.6, 0], [4.5, 3.5], [-4.5, 3.5], [-2.6, 0]] },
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

export function drawMinimap(canvas, { floor, leader, yaw, explored, bossDefeated, player, aim, hazardTime = 0, eventStates }) {
  const width = canvas.clientWidth || 190, height = canvas.clientHeight || 170, density = Math.min(2, globalThis.devicePixelRatio || 1);
  if (canvas.width !== Math.round(width * density) || canvas.height !== Math.round(height * density)) {
    canvas.width = Math.round(width * density);
    canvas.height = Math.round(height * density);
  }
  const { ground, walls, unknown, found, bounds } = planFor(floor, explored);
  const ctx = canvas.getContext("2d"), [a, b, c, d, e, f] = getMinimapTransform(floor, yaw, width, height, bounds);
  const at = (x, y) => [a * x + c * y + e, b * x + d * y + f];
  ctx.setTransform(density, 0, 0, density, 0, 0);
  ctx.clearRect(0, 0, width, height);
  ctx.save();
  ctx.transform(a, b, c, d, e, f);
  // A soft dark ground keeps the plan readable over sunlit paving.
  const cell = Math.hypot(a, b);
  ctx.shadowColor = "#050506";
  ctx.shadowBlur = 7 * density;
  ctx.fillStyle = "#0b0a09c8";
  ctx.fill(ground, "evenodd");
  ctx.shadowBlur = 0;
  ctx.fillStyle = "#c9b48c38";
  ctx.fill(ground, "evenodd");
  ctx.lineJoin = ctx.lineCap = "round";
  // Where the ground goes on, it fades into the dark.
  ctx.globalCompositeOperation = "destination-out";
  ctx.strokeStyle = "#0005";
  for (const reach of [0.6, 1.3, 2.1, 3]) {
    ctx.lineWidth = reach;
    ctx.stroke(unknown);
  }
  ctx.globalCompositeOperation = "source-over";
  ctx.strokeStyle = "#0b0a09";
  ctx.lineWidth = 3.4 / cell;
  ctx.stroke(walls);
  ctx.strokeStyle = "#d8c59c";
  ctx.lineWidth = 1.4 / cell;
  ctx.stroke(walls);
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
  // Point toward a distant leader without revealing unexplored rooms.
  if (leader) {
    const [tx, ty] = at(leader.x / TILE_SIZE, leader.z / TILE_SIZE);
    ctx.save();
    ctx.rotate(Math.atan2(ty - y, tx - x));
    ctx.translate(Math.min(16, Math.max(10, Math.hypot(tx - x, ty - y))), 0);
    ctx.beginPath();
    ctx.moveTo(4, 0); ctx.lineTo(-3, 4); ctx.lineTo(-1, 0); ctx.lineTo(-3, -4);
    ctx.closePath();
    ctx.fillStyle = "#98ffac";
    ctx.strokeStyle = "#0b090a";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fill();
    ctx.restore();
  }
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

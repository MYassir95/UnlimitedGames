/**
 * What a tree says, apart from how it is drawn. Nodes have `id`, `requires`, `x`, `y`, and may have `cost`, `kind`,
 * `exclusive` (one per group) and `skill`. Prerequisites are all needed, not one of them.
 */
export const costOf = (node) => node.cost ?? 1;

/** The owned node that shuts this one out, if any. */
export const rivalOf = (tree, owned, node) => node.exclusive
  ? tree.find((other) => other.id !== node.id && other.exclusive === node.exclusive && owned.includes(other.id)) ?? null : null;

/** Every node still to be learnt to get here, in an order that works, ending with the node itself. */
export function pathTo(tree, owned, id) {
  const path = [], seen = new Set();
  (function visit(next) {
    const node = tree.find((entry) => entry.id === next);
    if (!node || owned.includes(next) || seen.has(next)) return;
    seen.add(next);
    node.requires.forEach(visit);
    path.push(node);
  })(id);
  return path;
}

/**
 * "owned", "available", "expensive" (open, but short of points), "locked" (something before it is missing) or
 * "excluded" (its rival, or the rival of something before it, was chosen). `can` is the session's own verdict.
 */
export function stateOf(tree, owned, node, can) {
  if (owned.includes(node.id)) return { state: "owned", path: [], rival: null };
  const path = pathTo(tree, owned, node.id), shut = path.find((step) => rivalOf(tree, owned, step));
  if (shut) return { state: "excluded", path: [], rival: rivalOf(tree, owned, shut) };
  if (can(node)) return { state: "available", path, rival: null };
  return { state: path.length === 1 ? "expensive" : "locked", path, rival: null };
}

/** The smallest box around every node, in the tree's own units, and where each node sits in it. */
export function boundsOf(tree) {
  const xs = tree.map(({ x }) => x), ys = tree.map(({ y }) => y);
  const left = Math.min(...xs), top = Math.min(...ys);
  return { left, top, columns: Math.max(...xs) - left + 1, rows: Math.max(...ys) - top + 1 };
}

/**
 * A link from one node to the next as an SVG path. When another node stands on the straight line, the link bends
 * around it, so it never seems to join the two. `clear` is how much room a node needs.
 */
export function linkPath(from, to, others, clear) {
  const dx = to.x - from.x, dy = to.y - from.y, length = Math.hypot(dx, dy) || 1;
  const across = { x: -dy / length, y: dx / length };
  let side = 0;
  for (const other of others) {
    const along = ((other.x - from.x) * dx + (other.y - from.y) * dy) / length;
    const off = (other.x - from.x) * across.x + (other.y - from.y) * across.y;
    if (along > clear * 0.5 && along < length - clear * 0.5 && Math.abs(off) < clear) side += off > 0 ? -1 : 1;
  }
  if (!side) return `M${from.x} ${from.y}L${to.x} ${to.y}`;
  // Bend toward the emptier side; a curve passes halfway to its control point.
  const bend = Math.sign(side) * clear * 3.2;
  return `M${from.x} ${from.y}Q${from.x + dx / 2 + across.x * bend} ${from.y + dy / 2 + across.y * bend} ${to.x} ${to.y}`;
}

/**
 * How wide to draw a column, in the units of `row`. A tall tree has to be drawn small to fit, which would leave its names
 * no room, so it spreads into the width it does not need, up to `widest` as seen on the screen.
 */
export function columnFor({ columns, rows }, window, { column, row, margin, widest, most = 1.15 }) {
  const scale = Math.min(most, window.height / (rows * row + margin * 2));
  return Math.max(column, Math.min(widest / scale, (window.width / scale - margin * 2) / columns));
}

/** The scale and offset that show the whole box in the window, no larger than `most`. */
export function fitView({ width, height }, window, { least = 0.3, most = 1.15 } = {}) {
  const scale = Math.max(least, Math.min(most, window.width / width, window.height / height));
  return { scale, x: (window.width - width * scale) / 2, y: (window.height - height * scale) / 2 };
}

/** Keeps at least `keep` pixels of the box in the window, so the tree cannot be lost by dragging. */
export function clampView({ scale, x, y }, { width, height }, window, keep = 120) {
  const limit = (value, size, room) => Math.min(room - keep, Math.max(keep - size * scale, value));
  return { scale, x: limit(x, width, window.width), y: limit(y, height, window.height) };
}

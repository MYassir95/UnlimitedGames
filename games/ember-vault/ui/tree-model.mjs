/**
 * What a tree says, apart from how it is drawn. Nodes have `id`, `x`, `y`, and may have `cost`, `kind`, `exclusive` (one
 * per group) and `skill`. In a tree they have `requires`, and all of it is needed. In a web they have `links` instead: one
 * owned neighbour is enough, and a `start` needs none.
 */
export const costOf = (node) => node.cost ?? 1;
export const isWeb = (tree) => tree.some(({ links }) => links);

/** The owned node that shuts this one out, if any. */
export const rivalOf = (tree, owned, node) => node.exclusive
  ? tree.find((other) => other.id !== node.id && other.exclusive === node.exclusive && owned.includes(other.id)) ?? null : null;

/** Embers that a way round a hardship may cost more. Nobody should be led into one for a small saving. */
const DETOUR = 4;
const effort = (node) => costOf(node) + (node.kind === "hardship" ? DETOUR : 0);

/**
 * The cheapest way through a web to every node that is not owned, worked out once for all of them. A way that takes more
 * than the `room` left is only the answer when none takes less, so what is shown can also be bought.
 */
function waysThrough(web, owned, room) {
  const byId = new Map(web.map((node) => [node.id, node])), have = new Set(owned), found = new Map(), waiting = [];
  const offer = (node, before) => {
    if (have.has(node.id)) return;
    const cost = (before?.cost ?? 0) + effort(node), places = (before?.places ?? 0) + (node.kind === "hardship" ? 0 : 1);
    (waiting[cost] ??= []).push({ node, before, cost, places });
  };
  for (const node of web) if (node.start || node.links.some((id) => have.has(id))) offer(node, null);
  // Cheapest first, so a later way to the same node only matters if it takes fewer places.
  for (let cost = 0; cost < waiting.length; cost++) for (const way of waiting[cost] ?? []) {
    const ways = found.get(way.node.id) ?? [];
    if (ways.length && ways.at(-1).places <= way.places) continue;
    found.set(way.node.id, [...ways, way]);
    for (const id of way.node.links) offer(byId.get(id), way);
  }
  return (id) => {
    const path = [], ways = found.get(id) ?? [];
    for (let at = ways.find(({ places }) => places <= room) ?? ways[0]; at; at = at.before) path.unshift(at.node);
    return path;
  };
}

/**
 * Returns a function that lists what is still to be learnt for a node, in an order that works, ending with the node itself.
 * `room` is how many more nodes a web can hold.
 */
export const waysTo = (tree, owned, room = Infinity) => isWeb(tree) ? waysThrough(tree, owned, room) : (id) => pathThrough(tree, owned, id);
export const pathTo = (tree, owned, id) => waysTo(tree, owned)(id);
function pathThrough(tree, owned, id) {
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
 * "excluded" (its rival, or the rival of something before it, was chosen). `can` is the session's own verdict, and `way`
 * what `waysTo` returned, for whoever asks about a whole tree.
 */
export function stateOf(tree, owned, node, can, way = waysTo(tree, owned)) {
  if (owned.includes(node.id)) return { state: "owned", path: [], rival: null };
  const path = way(node.id), shut = path.find((step) => rivalOf(tree, owned, step));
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

/** Every link once, as pairs of nodes, from the one that comes first. */
export function linksOf(tree) {
  const byId = new Map(tree.map((node) => [node.id, node])), web = isWeb(tree);
  return tree.flatMap((node) => web ? node.links.filter((id) => node.id < id).map((id) => [node, byId.get(id)])
    : node.requires.filter((id) => byId.has(id)).map((id) => [byId.get(id), node]));
}

/** The nodes that a search finds: every word in what `textOf` says about them. Null when nothing is searched for. */
export function matching(tree, search, textOf) {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return null;
  return tree.filter((node) => { const text = textOf(node).toLowerCase(); return words.every((word) => text.includes(word)); });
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

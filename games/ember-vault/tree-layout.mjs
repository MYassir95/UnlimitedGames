/** Where every passive goes, and how to reach it. Nothing here draws or knows the buying rules. */

/** Distance between rings, and the least room between two nodes on one ring, in tree units. */
const RING = 150, ROOM = 158;
/** Screens are wide, so the fan is stretched sideways. */
const STRETCH = 1.14;

/** The usual length of a link in a web, in tree units. */
const LINK = 96;

/** True for a web, where one owned neighbour is enough; false for a tree, where every entry in `requires` is needed. */
export const isWeb = (tree) => tree.some((node) => node.links?.length);

/** Each node's neighbours. A link counts both ways even when only one end lists it. */
export function neighbours(tree) {
  const map = new Map(tree.map(({ id }) => [id, new Set()]));
  for (const node of tree) for (const id of node.links ?? node.requires ?? []) {
    if (!map.has(id)) continue;
    map.get(node.id).add(id);
    map.get(id).add(node.id);
  }
  return map;
}

/** Finds a place for every node and a line for every link. `scale` turns the coordinates of the data into tree units. */
export function layoutTree(tree) {
  return isWeb(tree) ? layoutWeb(tree) : layoutFan(tree);
}

const boundsOf = (points) => {
  const xs = points.map(({ x }) => x), ys = points.map(({ y }) => y);
  return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
};

/** A web keeps the coordinates of its data, scaled so that a typical link always has the same length. */
function layoutWeb(tree) {
  const byId = new Map(tree.map((node) => [node.id, node])), pairs = [];
  for (const [from, near] of neighbours(tree)) for (const to of near) if (from < to) pairs.push([byId.get(from), byId.get(to)]);
  const lengths = pairs.map(([a, b]) => Math.hypot(a.x - b.x, a.y - b.y)).sort((a, b) => a - b);
  const scale = LINK / (lengths[lengths.length >> 1] || 1);
  const nodes = new Map(tree.map(({ id, x, y }) => [id, { x: x * scale, y: y * scale }]));
  const links = pairs.map(([{ id: from }, { id: to }]) => {
    const a = nodes.get(from), b = nodes.get(to);
    return { from, to, d: `M${a.x.toFixed(1)} ${a.y.toFixed(1)}L${b.x.toFixed(1)} ${b.y.toFixed(1)}` };
  });
  return { nodes, links, scale, rings: [], stretch: 1, bounds: boundsOf([...nodes.values()]) };
}

/**
 * Places a passive tree as a fan that opens upwards from its first node.
 * Only the links decide where a node goes; its `x` just orders it among its neighbours. New nodes therefore need no positions.
 */
function layoutFan(tree) {
  const byId = new Map(tree.map((node) => [node.id, node])), depths = new Map(), children = new Map(tree.map(({ id }) => [id, []]));
  const needs = (node) => (node.requires ?? []).filter((id) => byId.has(id));
  const depthOf = (node, trail = []) => {
    if (depths.has(node.id)) return depths.get(node.id);
    if (trail.includes(node.id)) throw new Error(`Passive "${node.id}" requires itself`);
    const depth = Math.max(-1, ...needs(node).map((id) => depthOf(byId.get(id), [...trail, node.id]))) + 1;
    depths.set(node.id, depth);
    return depth;
  };
  tree.forEach((node) => depthOf(node));
  const parents = new Map(), roots = [];
  for (const node of tree) {
    const parent = needs(node).sort((a, b) => depths.get(b) - depths.get(a))[0];
    if (parent === undefined) roots.push(node);
    else { parents.set(node.id, parent); children.get(parent).push(node); }
  }
  const order = (list) => list.sort((a, b) => (a.x ?? 0) - (b.x ?? 0));
  const leaves = (node) => Math.max(1, children.get(node.id).reduce((sum, child) => sum + leaves(child), 0));
  const total = roots.reduce((sum, node) => sum + leaves(node), 0), spread = Math.min(172, 62 + total * 20) * Math.PI / 180;
  // Several starting nodes share the first ring; a single one is the foot of the fan.
  const inner = roots.length > 1 ? 1 : 0, angles = new Map();
  const place = (list, from) => {
    for (const node of order(list)) {
      const width = leaves(node) / total * spread, below = children.get(node.id);
      place(below, from);
      const ends = below.map(({ id }) => angles.get(id));
      angles.set(node.id, below.length ? (Math.min(...ends) + Math.max(...ends)) / 2 : from + width / 2);
      from += width;
    }
  };
  place(roots, -spread / 2);
  const rings = [];
  for (let depth = 0; depth <= Math.max(0, ...depths.values()); depth++) {
    const ring = tree.filter(({ id }) => depths.get(id) === depth).map(({ id }) => angles.get(id)).sort((a, b) => a - b);
    const gap = Math.min(Math.PI, ...ring.slice(1).map((angle, i) => angle - ring[i]));
    const least = ring.length > 1 ? ROOM / (2 * Math.sin(gap / 2)) : 0;
    rings.push(depth + inner === 0 ? 0 : Math.max((rings.at(-1) ?? 0) + RING, least));
  }
  const at = (angle, radius) => ({ x: Math.sin(angle) * radius * STRETCH, y: -Math.cos(angle) * radius });
  const nodes = new Map(tree.map(({ id }) => [id, { ...at(angles.get(id), rings[depths.get(id)]), angle: angles.get(id), depth: depths.get(id), parent: parents.get(id) ?? null }]));
  const links = tree.flatMap((node) => needs(node).map((id) => {
    const a = nodes.get(id), b = nodes.get(node.id), bend = at(a.depth + inner ? a.angle : b.angle * 0.6, (rings[a.depth] + rings[b.depth]) / 2);
    return { from: id, to: node.id, d: `M${a.x.toFixed(1)} ${a.y.toFixed(1)}Q${bend.x.toFixed(1)} ${bend.y.toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}` };
  }));
  return { nodes, links, scale: 1, rings: rings.filter(Boolean), stretch: STRETCH, bounds: boundsOf([...nodes.values()]) };
}

/**
 * Works out what is still missing before each node can be owned, and returns a function that gives that list for one node:
 * nearest first, ending with the node itself, and empty when it is owned or out of reach. In a web this is the cheapest way there.
 */
export function routes(tree, owned) {
  const byId = new Map(tree.map((node) => [node.id, node])), have = new Set(owned);
  if (!isWeb(tree)) return (id) => {
    const path = [], visit = (wanted) => {
      const node = byId.get(wanted);
      if (!node || have.has(wanted) || path.includes(node)) return;
      for (const needed of node.requires ?? []) visit(needed);
      path.push(node);
    };
    visit(id);
    return path;
  };
  const near = neighbours(tree), best = new Map(), open = new Set();
  const offer = (node, cost, before) => {
    if (have.has(node.id) || cost >= (best.get(node.id)?.cost ?? Infinity)) return;
    best.set(node.id, { cost, before });
    open.add(node.id);
  };
  for (const node of tree) if (node.start || [...near.get(node.id)].some((id) => have.has(id))) offer(node, node.cost ?? 1, null);
  while (open.size) {
    const id = [...open].reduce((a, b) => (best.get(b).cost < best.get(a).cost ? b : a));
    open.delete(id);
    for (const next of near.get(id)) offer(byId.get(next), best.get(id).cost + (byId.get(next).cost ?? 1), id);
  }
  return (id) => {
    const path = [];
    for (let at = best.has(id) ? id : null; at; at = best.get(at).before) path.unshift(byId.get(at));
    return path;
  };
}

/** The node an arrow key moves to: the nearest one in that direction, preferring neighbours. `dx` and `dy` give the direction. */
export function stepTo(nodes, from, { dx, dy }, near = new Set()) {
  const start = nodes.get(from);
  let found = null, least = Infinity;
  for (const [id, { x, y }] of nodes) {
    const distance = Math.hypot(x - start.x, y - start.y);
    if (id === from || !distance) continue;
    const along = ((x - start.x) * dx + (y - start.y) * dy) / distance;
    if (along < 0.35) continue;
    const score = distance / along ** 2 * (near.has(id) ? 0.45 : 1);
    if (score < least) { least = score; found = id; }
  }
  return found;
}

/** Which nodes match a search, by name, description, kind or region. An empty search matches nothing. */
export function searchTree(tree, regions, text) {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const names = new Map(regions.map(({ id, name }) => [id, name]));
  return tree.filter((node) => {
    const all = [node.name, node.description, node.play, node.kind, playLine(node), names.get(node.region)].join(" ").toLowerCase();
    return words.every((word) => all.includes(word));
  }).map(({ id }) => id);
}

const WORDS = {
  damage: ["hit harder", "hit softer"], health: ["survive more blows", "survive fewer blows"],
  range: ["strike from further away", "strike from closer"], speed: ["move faster", "move slower"],
  rewardMultiplier: ["earn more embers", "earn fewer embers"], enemyMultiplier: ["face weaker enemies", "face stronger enemies"],
};

/** What a node means for the way you play, in words. A node can say it better itself with `play`. */
export function playLine(node) {
  if (node.play) return node.play;
  // Other effects say it in their description already, and half a summary would mislead.
  if (Object.keys(node.effects ?? {}).some((key) => !WORDS[key])) return "";
  const gains = [], losses = [];
  for (const [key, value] of Object.entries(node.effects ?? {})) {
    if (!WORDS[key] || !value) continue;
    const good = key === "enemyMultiplier" ? value < 0 : value > 0;
    (good ? gains : losses).push(WORDS[key][good ? 0 : 1]);
  }
  const text = [gains.join(" and "), losses.join(" and ")].filter(Boolean).join(", but ");
  return text && `${text[0].toUpperCase()}${text.slice(1)}.`;
}

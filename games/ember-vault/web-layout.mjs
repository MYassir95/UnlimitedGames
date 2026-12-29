/**
 * Places the permanent web. A region is described in its own frame, `u` units outward from the middle and `v` across,
 * then turned to its angle, so every region fills an equal slice and none overlap.
 *
 *   start → path → two inner clusters → two bridges → outer cluster → crown keystone
 *                  left cluster → side keystone      right cluster → trial (hardship) → outer cluster
 *
 * Cluster shapes: `wheel` is a closed ring round its notable, `loop` a closed ring with the notable on its far side, so
 * two routes lead to it, and `spiral` an open ring that has to be followed to its end.
 */
export const SLICE = Math.PI * 2 / 7;
const START_AT = 150, BORDER_AT = 490;

export function polar(angle, distance) {
  return { x: Math.round(Math.cos(angle) * distance), y: Math.round(Math.sin(angle) * distance) };
}

export function link(nodes, a, b) {
  const [first, second] = [a, b].map((id) => nodes.find((node) => node.id === id));
  if (!first || !second) throw new Error(`Cannot link ${a} to ${b}`);
  if (!first.links.includes(b)) first.links.push(b);
  if (!second.links.includes(a)) second.links.push(a);
}

const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export function layRegion(spec) {
  const nodes = [], { angle } = spec;
  const put = (id, name, cost, effects, u, v, kind, extra) => {
    const node = { id, name, cost, ...(kind && { kind }), effects, region: spec.id, links: [], ...extra,
      x: Math.round(u * Math.cos(angle) - v * Math.sin(angle)), y: Math.round(u * Math.sin(angle) + v * Math.cos(angle)) };
    nodes.push(node);
    return node;
  };
  const join = (node, cluster) => {
    const [near] = [...cluster].sort((a, b) => gap(a, node) - gap(b, node));
    link(nodes, node.id, near.id);
  };
  const cluster = ({ id, name, shape, count, effects, notable, kind }, u, v, radius, gate, smallCost, notableCost) => {
    const ring = [], rim = shape === "loop" ? Math.floor(count / 2) : -1;
    const special = (atU, atV) => put(notable[0], notable[1], notableCost, notable[2], atU, atV, kind ?? "notable");
    let small = 0;
    for (let i = 0; i < count; i++) {
      const turn = gate + i / count * Math.PI * 2, atU = u + Math.cos(turn) * radius, atV = v + Math.sin(turn) * radius;
      ring.push(i === rim ? special(atU, atV)
        : put(`${id}-${small + 1}`, name, smallCost, effects[small++ % effects.length], atU, atV, kind));
      if (i) link(nodes, ring[i - 1].id, ring[i].id);
    }
    if (shape !== "spiral") link(nodes, ring[0].id, ring[count - 1].id);
    if (shape !== "loop") {
      special(u, v);
      link(nodes, notable[0], ring[count - 1].id);
      if (shape === "wheel") link(nodes, notable[0], ring[1].id);
    }
    return ring;
  };

  const start = put(spec.start[0], spec.start[1], 2, spec.start[2], START_AT, 0, undefined, { start: true });
  const path = [[218, 0], [275, -58], [275, 58]].map(([u, v], i) => put(`${spec.id}-path-${i + 1}`, spec.pathName, 2, spec.path[i], u, v));
  link(nodes, start.id, path[0].id);
  link(nodes, path[0].id, path[1].id);
  link(nodes, path[0].id, path[2].id);
  const left = cluster(spec.left, 405, -96, 56, Math.atan2(38, -130), spec.left.kind ? 3 : 2, 5);
  const right = cluster(spec.right, 405, 96, 56, Math.atan2(-38, -130), spec.right.kind ? 3 : 2, 5);
  link(nodes, path[1].id, left[0].id);
  link(nodes, path[2].id, right[0].id);
  const far = cluster(spec.far, 625, 0, 66, Math.PI, 3, 8);
  for (const [i, side] of [left, right].entries()) {
    const bridge = put(`${spec.id}-bridge-${i + 1}`, spec.pathName, 3, spec.bridge[i], 503, i ? 53 : -53);
    join(bridge, side);
    join(bridge, far);
  }
  const step = put(`${spec.id}-side`, spec.pathName, 3, spec.side[0], 500, -165);
  join(step, left);
  put(...spec.side[1].slice(0, 2), 12, spec.side[1][2], 580, -200, "keystone");
  link(nodes, step.id, spec.side[1][0]);
  const trial = put(spec.trial[0], spec.trial[1], 4, spec.trial[2], 525, 145, "hardship");
  join(trial, right);
  join(trial, far);
  const crown = put(spec.crown[0], spec.crown[1], spec.crown[3] === "hardship" ? 8 : 12, spec.crown[2], 760, 0, spec.crown[3] ?? "keystone");
  join(crown, far);
  // Beyond the shared shape: a branch of the region's own, one node after another, off the outer cluster.
  for (const { v, nodes: own, cost, kind } of spec.branches ?? []) {
    for (const [i, [id, name, effects]] of own.entries()) {
      const node = put(id, name, cost, effects, 662 + i * 66, v * (1 + i * 0.12), kind);
      if (i) link(nodes, own[i - 1][0], id);
      else join(node, far);
    }
  }
  return nodes;
}

/** Joins two neighbouring regions: a small node between their starts, and a hardship between their inner clusters. */
export function joinRegions(nodes, before, after, small, hardship) {
  const angle = before.angle + SLICE / 2;
  const add = (id, name, cost, effects, distance, kind) => {
    const node = { id, name, cost, ...(kind && { kind }), effects, region: before.id, links: [], ...polar(angle, distance) };
    nodes.push(node);
    return node;
  };
  const hub = add(small[0], small[1], 2, small[2], 165);
  link(nodes, before.start[0], hub.id);
  link(nodes, hub.id, after.start[0]);
  const border = add(hardship[0], hardship[1], 3, hardship[2], BORDER_AT, "hardship");
  for (const cluster of [before.right, after.left]) {
    const ids = nodes.filter((node) => node.id === cluster.notable[0] || node.id.startsWith(`${cluster.id}-`));
    link(nodes, border.id, ids.sort((a, b) => gap(a, border) - gap(b, border))[0].id);
  }
}

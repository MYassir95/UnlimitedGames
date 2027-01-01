import { createRng } from "../../template/src/procgen/index.js";
import { cell, planZone } from "./zone-plan.mjs";

/** Two routes around the shaft meet on the last island, outside the dome's lock. */
export function vault(options) {
  const rng = createRng(`${options.seed}:pit`), wide = options.layoutVersion > 3 ? 2 : 0;
  const expanded = options.layoutVersion === 5, axis = 25 + wide + (expanded ? 5 : 0);
  const start = cell(axis, 5), join = cell(axis, rng.int(30, 32)), arena = cell(axis, join.y + 13);
  const { zone, rect, room, pack, hazard, reward } = planZone(options, "vault", 2 * axis + 1, start, arena);
  zone.metadata.ways = [];
  const island = (point, r = 4) => {
    const cut = rng.int(2, Math.min(3, r - 1));
    room(point, r, (x, y) => Math.abs(x) + Math.abs(y) <= 2 * r - cut);
  };
  // Three stones abreast. A landing can be offset by a few cells from the other end.
  const bridge = (a, b, horizontal) => {
    const n = Math.abs(horizontal ? b.x - a.x : b.y - a.y);
    for (let i = 0; i <= n; i++) {
      const x = Math.round(a.x + (b.x - a.x) * i / n), y = Math.round(a.y + (b.y - a.y) * i / n);
      rect(x, y, horizontal ? 0 : 1, horizontal ? 1 : 0);
    }
  };
  island(start, 3);
  island(join);
  const rewards = rng.shuffle(["treasure", wide ? "" : "shop"]), mids = [];
  let outer;
  for (const side of [-1, 1]) {
    const at = (out, y) => cell(axis + side * out, y);
    const head = at(rng.int(11, 13) + wide, rng.int(5, 6)), mid = at(rng.int(9, 10) + wide, rng.int(17, 18));
    const tail = at(rng.int(11, 13) + wide, join.y + rng.int(-1, 1)), spur = at(20 + wide, mid.y + rng.int(-2, 2));
    if (side === 1) outer = { spur, tail };
    for (const point of [head, mid, tail]) island(point);
    island(spur, 3);
    mids.push(mid);
    bridge(start, head, true);
    bridge(head, mid, false);
    bridge(mid, spur, true);
    bridge(mid, tail, false);
    bridge(tail, join, true);
    pack(head, "guard", side, 0);
    pack(mid, "path", 0, 1);
    pack(tail, "pocket", 0, 1);
    // At the outer edge, clear of the vents and of the way through.
    const kind = rewards.pop();
    if (kind) reward(kind, cell(tail.x + side * 3, tail.y));
    reward("event", spur);
    // Vents put pressure on a retreat. The old iron tracks skirt the hot
    // side of each landing, then rejoin the centre of the next bridge.
    const way = [start];
    for (const p of [head, mid, tail]) {
      way.push(p);
      const turn = p === head ? -side : side;
      const offset = rng.pick([0, 1]);
      const x = p.x - turn * offset;
      hazard("vent", [cell(x, p.y + 3), cell(x - turn, p.y + 3)], 5, 1.25, 1.25, rng.int(0, 4));
      if (p !== tail) way.push(cell(p.x + turn * (1 - offset), p.y + 3));
    }
    zone.metadata.ways.push([...way, join, arena]);
  }
  if (wide) {
    // An island hangs in the middle of the shaft, in sight from the first step. It joins both routes, so nobody has to
    // go all the way back for what lies on the other.
    const heart = cell(axis, 18);
    island(heart);
    bridge(start, heart, false);
    for (const mid of mids) bridge(heart, mid, true);
    reward("trial", heart);
    // The trader waits where both routes meet again, before the last bridge.
    const turn = rng.pick([-1, 1]), nook = cell(axis + turn * 5, join.y + 2);
    room(nook, 2, (x, y) => Math.abs(x) + Math.abs(y) <= 3);
    reward("shop", cell(nook.x, nook.y + 1));
    // One more vent beside the elite, off both ways in.
    hazard("vent", [cell(axis - turn, join.y - 3), cell(axis - turn * 2, join.y - 3)], 5, 1.25, 1.25, rng.int(0, 4));
  }
  bridge(join, arena, false);
  pack(join, "guard", rng.pick([-1, 1]), 0, true);
  if (expanded) {
    // Two narrow spans reach a detached island around the rim of the shaft.
    const { spur, tail } = outer, ledge = cell(axis + 25, tail.y + 1);
    island(ledge, 6);
    bridge(cell(spur.x + 2, spur.y), cell(ledge.x - 1, ledge.y), false);
    bridge(cell(tail.x, tail.y + 2), cell(ledge.x, ledge.y + 1), true);
    pack(cell(ledge.x - 1, ledge.y - 1), "guard", 0, 1, true);
    const kind = ["shrine", "ambush", "champion"].find((kind) => !zone.events.some((event) => event.kind === kind));
    zone.events.push({ id: "event-2", kind, cell: cell(ledge.x + 3, ledge.y + 2), radius: 3 });
  }
  return zone;
}

import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { canStandInZone, DODGE } from "./combat.mjs";
import { TILE_IDS } from "../../template/src/procgen/index.js";
import { floorForRun } from "./session.mjs";
import { TILE_SIZE, blocked, generateZone, hazardPhase, insideArena, worldAt } from "./zone.mjs";

const themes = ["gate", "court", "vault"], dangers = ["ledge", "blades", "vent"];
const run = (seed, floor, layoutVersion) => generateZone({ seed: `${seed}:floor:${floor}`, floor, layoutVersion }), trials = ["ring", "vigil", "bell"];
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const directions = [[1, 0], [0, 1], [-1, 0], [0, -1]];

test("only the saved floor retains its layout, new runs and descents use layout 4", () => {
  const first = { seed: "before:floor:1", floor: 1 };
  assert.equal(floorForRun(first).layoutVersion, 4);
  for (const version of [undefined, 1, 2, 3, 4]) {
    const data = { floorNumber: 1, zone: { layoutVersion: version } };
    assert.deepEqual(floorForRun(first, data), generateZone({ ...first, layoutVersion: version ?? 1 }));
    assert.equal(floorForRun({ seed: "before:floor:2", floor: 2 }, data).layoutVersion, 4);
  }
});

test("hazards count progress within a phase and strike exactly on the boundary", () => {
  for (const floor of [1, 2, 3]) for (const h of run("clock", floor).hazards) {
    const { period, warn, active, offset } = h, idle = period - warn - active;
    assert.ok(idle > 0 && warn >= 0.4 && active > 0);
    for (const cycle of [-1, 0, 1, 60]) {
      const start = cycle * period - offset;
      for (const [phase, at, duration] of [["idle", 0, idle], ["warn", idle, warn], ["active", idle + warn, active]]) {
        for (const progress of [0, 0.25, 0.5, 0.75]) {
          assert.deepEqual(hazardPhase(h, start + at + duration * progress), { phase, progress });
        }
      }
    }
  }
});

test("runs draw different event pairs even when floors are regenerated independently", () => {
  const first = new Set();
  for (let seed = 0; seed < 300; seed++) {
    const pairs = new Set(), tried = [];
    for (const floor of [1, 2, 3]) {
      const { events } = run(seed, floor), kinds = events.filter(({ id }) => id !== "trial").map((e) => e.kind);
      tried.push(...events.filter(({ id }) => id === "trial").map((e) => e.kind));
      assert.ok(kinds.length >= 1 && kinds.length <= 2);
      assert.ok(kinds.every((kind) => ["shrine", "ambush", "champion"].includes(kind)));
      assert.equal(new Set(kinds).size, kinds.length);
      assert.ok(events.every((e) => e.radius > 0 && e.radius <= 6));
      assert.equal(new Set(events.map((e) => e.id)).size, events.length);
      if (floor === 1) first.add(kinds[0]);
      pairs.add(kinds.sort().join(","));
    }
    assert.equal(pairs.size, 3);
    assert.deepEqual([...tried].sort(), [...trials].sort(), "each trial once in a run");
    assert.notEqual(tried[1], "bell", "no pack is left behind the Court's");
  }
  assert.equal(first.size, 3);
});

function checkGround(zone, label) {
  const { floor, width, entrance, arena, treasure, shop, hazards, events, encounters } = zone;
  const key = ({ x, y }) => y * width + x, danger = new Set();
  assert.ok(hazards.length > 0);
  assert.equal(new Set(hazards.map((h) => h.id)).size, hazards.length);
  for (const { cells, kind } of hazards) {
    assert.equal(kind, dangers[floor - 1]);
    assert.ok(cells.length > 0);
    for (const cell of cells) {
      assert.ok(!blocked(zone, cell.x, cell.y) && !danger.has(key(cell)), label);
      assert.ok(!insideArena(zone, worldAt(cell)) && distance(cell, entrance) > 8, label);
      if (floor === 1) {
        assert.ok(cell.y > arena.center.y * 0.55);
        assert.ok(directions.some(([dx, dy]) => blocked(zone, cell.x + dx, cell.y + dy)), label);
      }
      danger.add(key(cell));
    }
  }
  const ground = zone.layers[0].data, steps = new Int16Array(ground.length).fill(-1);
  // Remove all dangerous tiles at once, including those on different beats.
  const queue = [key(entrance)];
  steps[queue[0]] = 0;
  let reflected = 0, wide = 0;
  for (const at of queue) {
    const x = at % width, y = Math.floor(at / width);
    if (!blocked(zone, width - x - 1, y)) reflected++;
    if (directions.every(([dx, dy]) => !blocked(zone, x + dx * 3, y + dy * 3))) wide++;
    let exits = 0;
    for (const [dx, dy] of directions) {
      if (blocked(zone, x + dx, y + dy)) continue;
      exits++;
      const next = at + dy * width + dx;
      if (steps[next] !== -1 || danger.has(next)) continue;
      steps[next] = steps[at] + 1;
      queue.push(next);
    }
    assert.ok(exits >= 2, label);
  }
  assert.equal(queue.length + danger.size, ground.filter((t) => t === 1).length, label);
  const length = steps[key(arena.center)];
  assert.ok(length >= 40 && length <= 80, `${label}: ${length} steps`);
  // Follow the worn line a player sees, including the turns at both ends of a bridge.
  for (const way of zone.metadata.ways ?? []) {
    assert.deepEqual(way[0], entrance);
    assert.deepEqual(way.at(-1), arena.center);
    for (let k = 1; k < way.length; k++) {
      const a = way[k - 1], b = way[k], count = Math.ceil(distance(a, b) * 4);
      for (let i = 0; i < count; i++) {
        const x = a.x + (b.x - a.x) * i / count, y = a.y + (b.y - a.y) * i / count;
        assert.ok(canStandInZone(zone, x * TILE_SIZE, y * TILE_SIZE), label);
        assert.ok(!danger.has(Math.round(y) * width + Math.round(x)), label);
      }
    }
  }
  if (floor === 1) assert.ok(reflected / queue.length < (zone.layoutVersion > 3 ? 0.45 : 0.4) && wide < (zone.layoutVersion > 3 ? 220 : 180), label);
  if (floor === 2) assert.ok(reflected / queue.length > (zone.layoutVersion > 3 ? 0.85 : 0.95) && wide > 200, label);
  if (floor === 3) {
    // An unbroken shaft, with both routes open. Since layout 4 one island hangs in it, with a bridge from the entrance and from each side.
    const axis = (width - 1) / 2, alone = zone.layoutVersion > 3 && events.find(({ id }) => id === "trial").cell;
    for (let y = 12; y <= 23; y++) for (let x = axis - 4 - (alone ? 2 : 0); x <= axis + 4 + (alone ? 2 : 0); x++) {
      assert.ok(blocked(zone, x, y) || (alone && (distance({ x, y }, alone) <= 5 || (Math.abs(x - axis) <= 1 && y < alone.y) || Math.abs(y - alone.y) <= 2)), label);
    }
    for (const side of [-1, 1]) assert.ok(queue.some((i) => Math.floor(i / width) === 18 && (i % width - axis) * side > 5));
  }
  const points = [treasure, shop, ...events.map((event) => event.cell), ...encounters.flatMap((p) => p.cells)];
  assert.equal(new Set(points.map(key)).size, points.length);
  // Chests, a shrine and the stall stand on their cells, with room to walk all the way round. A champion only stands guard, and a ring is empty.
  const standing = [treasure, shop, ...events.filter(({ kind }) => kind !== "champion" && kind !== "ring").map(({ cell }) => cell)], around = [-1, 0, 1].flatMap((x) => [-1, 0, 1].map((y) => [x, y]));
  for (const cell of standing) for (const [dx, dy] of around) {
    const { x, z } = worldAt({ x: cell.x + dx, y: cell.y + dy });
    assert.equal(canStandInZone(zone, x, z), Boolean(dx || dy), label);
  }
  for (const cell of points.filter((point) => !standing.includes(point))) {
    assert.ok(steps[key(cell)] > 0 && distance(cell, entrance) > 8, label);
    assert.ok(distance(cell, arena.center) > arena.radius + 1, label);
    const { x, z } = worldAt(cell);
    assert.ok(canStandInZone(zone, x, z), label);
    // Two perpendicular escapes even from a rear-rank or flank position.
    const rolls = directions.map(([dx, dy]) => [0.25, 0.5, 0.75, 1].every((t) => {
      const travel = DODGE.distance * t;
      return canStandInZone(zone, x + dx * travel, z + dy * travel);
    }));
    assert.ok((rolls[0] || rolls[2]) && (rolls[1] || rolls[3]), label);
  }
  for (const cell of standing) assert.ok(steps[key(cell)] > 0 && distance(cell, entrance) > 8 && distance(cell, arena.center) > arena.radius + 1, label);
  assert.ok(encounters.length >= 5 && encounters.length <= 7);
  assert.equal(encounters.filter((p) => p.elite).length, 1);
  assert.equal(new Set(encounters.map((p) => p.id)).size, encounters.length);
  assert.deepEqual(new Set(encounters.map((p) => p.role)), new Set(["path", "pocket", "guard"]));
  for (const { cells } of encounters) {
    assert.equal(cells.length, 2 + floor);
    const [front, back] = cells, dx = (back.x - front.x) / 3, dy = (back.y - front.y) / 3;
    // A straight firing lane of 10 m and clear space to get round the front rank.
    for (let i = -2; i <= 3; i++) for (let j = -2; j <= 2; j++) {
      const x = front.x + dx * i - dy * j, y = front.y + dy * i + dx * j;
      assert.ok(!blocked(zone, x, y), label);
    }
  }
  const center = worldAt(arena.center), radius = arena.radius * TILE_SIZE;
  assert.ok(radius >= 12 && canStandInZone(zone, center.x, center.z));
  for (let i = 0; i < 128; i++) {
    const angle = i * Math.PI / 64;
    assert.ok(canStandInZone(zone, center.x + radius * Math.cos(angle), center.z + radius * Math.sin(angle)), label);
  }
}

for (const floor of [1, 2, 3]) test(`${themes[floor - 1]} has a distinct, reproducible layout with safe routes and dodge space`, () => {
  for (const version of [3, 4]) {
    const shapes = new Set();
    for (let seed = 0; seed < 300; seed++) {
      const zone = run(seed, floor, version);
      assert.equal(zone.layoutVersion, version);
      assert.equal(zone.theme, themes[floor - 1]);
      assert.deepEqual(zone, run(seed, floor, version));
      shapes.add(zone.layers[0].data.join(""));
      checkGround(zone, zone.metadata.seed);
    }
    assert.ok(shapes.size > 200);
  }
});

test("the floors of older saves are the same to the last tile", () => {
  // Written down before layout 4 was added.
  const known = ["d4034044a81fd762", "1e0c8c1666894344", "fa90a4f9247d46e0"];
  for (const floor of [1, 2, 3]) {
    const hash = createHash("sha256");
    for (let seed = 0; seed < 100; seed++) hash.update(JSON.stringify(run(seed, floor, 3)));
    assert.equal(hash.digest("hex").slice(0, 16), known[floor - 1]);
  }
});

test("a new layout stands cover beside its packs, and never closes a way round it", () => {
  for (const floor of [1, 2, 3]) {
    let covered = 0, packs = 0;
    for (let seed = 0; seed < 40; seed++) {
      const at = { seed: `cover-${seed}`, floor }, zone = generateZone(at), { width } = zone, ground = zone.layers[0].data;
      const alone = (x, y) => ground[y * width + x] !== TILE_IDS.floor && [-1, 0, 1].every((dy) => [-1, 0, 1].every((dx) => (!dx && !dy) || ground[(y + dy) * width + x + dx] === TILE_IDS.floor));
      for (const { cells } of zone.encounters) {
        packs++;
        let near = false;
        for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) {
          near ||= alone(cells[0].x + x, cells[0].y + y) && cells.some((cell) => Math.hypot(cell.x - cells[0].x - x, cell.y - cells[0].y - y) < 2.7);
        }
        covered += near;
      }
      assert.deepEqual(generateZone(at), zone);
    }
    assert.ok(covered / packs > 0.4, `floor ${floor}: ${covered} of ${packs}`);
  }
});

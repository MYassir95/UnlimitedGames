import assert from "node:assert/strict";
import test from "node:test";
import { META_TREE, RUN_TREE } from "../data.mjs";
import { nextInDirection } from "./navigation.mjs";
import { boundsOf, clampView, columnFor, fitView, isWeb, linkPath, linksOf, matching, pathTo, stateOf, waysTo } from "./tree-model.mjs";

const tree = [
  { id: "root", requires: [], x: 0, y: 0 },
  { id: "left", requires: ["root"], x: -1, y: 1, cost: 2, exclusive: "vow" },
  { id: "right", requires: ["root"], x: 1, y: 1, exclusive: "vow" },
  { id: "crown", requires: ["left", "root"], x: -1, y: 2, cost: 3 },
];
const node = (id) => tree.find((entry) => entry.id === id);
const ids = (nodes) => nodes.map(({ id }) => id);
const state = (id, owned = [], points = 0) => stateOf(tree, owned, node(id), (entry) => points >= (entry.cost ?? 1) && entry.requires.every((need) => owned.includes(need)));

test("a path lists every missing node once, in an order that can be bought", () => {
  assert.deepEqual(ids(pathTo(tree, [], "crown")), ["root", "left", "crown"]);
  assert.deepEqual(ids(pathTo(tree, ["root"], "crown")), ["left", "crown"]);
  assert.deepEqual(pathTo(tree, ["root", "left", "crown"], "crown"), []);
});

test("a node is learned, available, too expensive, locked or excluded", () => {
  assert.equal(state("root", ["root"]).state, "owned");
  assert.equal(state("root", [], 1).state, "available");
  assert.equal(state("root", [], 0).state, "expensive");
  assert.equal(state("left", ["root"], 1).state, "expensive");
  assert.deepEqual(ids(state("crown", ["root"], 9).path), ["left", "crown"]);
  assert.equal(state("crown", ["root"], 9).state, "locked");
});

test("choosing a rival shuts out a node and everything that needs it", () => {
  assert.equal(state("left", ["root", "right"], 9).state, "excluded");
  assert.equal(state("left", ["root", "right"], 9).rival.id, "right");
  assert.equal(state("crown", ["root", "right"], 9).state, "excluded");
  assert.equal(state("right", ["root", "right"], 9).state, "owned");
});

const web = [
  { id: "dawn", links: ["mid", "hard"], start: true, cost: 2 },
  { id: "dusk", links: ["far"], start: true, cost: 2 },
  { id: "mid", links: ["dawn", "end"], cost: 5 },
  { id: "hard", links: ["dawn", "end"], cost: 3, kind: "hardship" },
  { id: "far", links: ["dusk", "end"], cost: 9 },
  { id: "end", links: ["mid", "hard", "far"], cost: 1 },
];

test("in a web one owned neighbour is enough, and the way is the cheapest that takes no detour through a hardship", () => {
  assert.deepEqual([isWeb(web), isWeb(tree)], [true, false]);
  assert.deepEqual(ids(pathTo(web, [], "end")), ["dawn", "mid", "end"]);
  assert.deepEqual(ids(pathTo(web, ["dawn", "hard"], "end")), ["end"], "a hardship that is owned costs nothing more");
  assert.deepEqual(ids(pathTo(web, ["dusk", "far"], "mid")), ["end", "mid"]);
  assert.deepEqual(ids(pathTo(web, [], "hard")), ["dawn", "hard"]);
  assert.deepEqual(pathTo(web, ["dusk"], "dusk"), []);
  const at = (id, owned, points) => stateOf(web, owned, web.find((entry) => entry.id === id), (entry) => points >= entry.cost && (entry.start || entry.links.some((next) => owned.includes(next)))).state;
  assert.deepEqual([at("dawn", [], 2), at("dawn", [], 1), at("end", ["dawn"], 9), at("end", ["hard"], 9)], ["available", "expensive", "locked", "available"]);
  assert.deepEqual(linksOf(web).map((pair) => ids(pair).join("-")).sort(), ["dawn-hard", "dawn-mid", "dusk-far", "end-far", "end-hard", "end-mid"]);
  assert.equal(linksOf(tree).length, 4);
});

test("when places run short, the way shown is one that fits, and the cheapest only when none does", () => {
  const long = [
    { id: "a", links: ["b", "wide"], start: true, cost: 1 }, { id: "b", links: ["a", "c"], cost: 1 }, { id: "c", links: ["b", "goal"], cost: 1 },
    { id: "wide", links: ["a", "goal"], cost: 5 }, { id: "goal", links: ["c", "wide"], cost: 1 },
  ];
  const way = (room) => ids(waysTo(long, [], room)("goal"));
  assert.deepEqual([way(undefined), way(4), way(3), way(2)], [["a", "b", "c", "goal"], ["a", "b", "c", "goal"], ["a", "wide", "goal"], ["a", "b", "c", "goal"]]);
});

test("every way through the game's web can be bought step by step", () => {
  for (const owned of [[], ["counterstep"], ["raised-shield", "shield-step"]]) {
    const way = waysTo(META_TREE, owned);
    for (const { id } of META_TREE) {
      const have = new Set(owned), path = way(id);
      assert.equal(path.length === 0, have.has(id), id);
      for (const step of path) {
        assert.ok(step.start || step.links.some((next) => have.has(next)), `${id} by ${step.id}`);
        have.add(step.id);
      }
    }
  }
});

test("a search finds nodes by all of its words, in any order", () => {
  const words = { dawn: "Health and more", dusk: "Damage while low on health", mid: "Speed" }, text = ({ id }) => words[id] ?? "";
  assert.deepEqual(ids(matching(web, "health", text)), ["dawn", "dusk"]);
  assert.deepEqual(ids(matching(web, " HEALTH  dam", text)), ["dusk"]);
  assert.deepEqual(matching(web, "nothing", text), []);
  assert.equal(matching(web, "  ", text), null);
});

test("the whole tree fits its window, centred, and dragging cannot lose it", () => {
  assert.deepEqual(boundsOf(tree), { left: -1, top: 0, columns: 3, rows: 3 });
  const box = { width: 1000, height: 500 }, window = { width: 800, height: 600 }, view = fitView(box, window);
  assert.equal(view.scale, 0.8);
  assert.deepEqual([view.x, view.y], [0, 100]);
  const lost = clampView({ scale: 1, x: -5000, y: 5000 }, box, window);
  assert.ok(lost.x + box.width > 0 && lost.y < window.height);
});

test("a tall tree spreads into the width it leaves free, and never past its window", () => {
  const sizes = { column: 7.6, row: 6.7, margin: 1.6, widest: 9.4 }, window = { width: 59, height: 37 };
  const wide = columnFor({ columns: 7, rows: 8 }, window, sizes), scale = window.height / (8 * 6.7 + 3.2);
  assert.ok(wide > 7.6 && (7 * wide + 3.2) * scale <= window.width + 1e-9);
  assert.equal(columnFor({ columns: 12, rows: 4 }, window, sizes), 7.6);
  assert.ok(columnFor({ columns: 1, rows: 8 }, window, sizes) * scale <= 9.4 + 1e-9);
});

test("a link bends around a node that stands between its ends", () => {
  const from = { x: 0, y: 0 }, to = { x: 0, y: 10 };
  assert.match(linkPath(from, to, [{ x: 8, y: 5 }], 2), /L0 10$/);
  assert.match(linkPath(from, to, [{ x: 0, y: 5 }], 2), /Q/);
});

test("arrow keys reach every node of the game's trees and of one with forty", () => {
  const grid = Array.from({ length: 40 }, (_, index) => ({ id: `n${index}`, x: (index % 9) + (index % 2) * 0.5, y: Math.floor(index / 9) * 1.2 }));
  for (const nodes of [RUN_TREE, META_TREE, grid]) {
    const spots = [...new Map(nodes.map((entry) => [`${entry.x},${entry.y}`, entry])).values()];
    const rect = ({ x, y }) => ({ left: x * 120 - 16, right: x * 120 + 16, top: y * 107 - 16, bottom: y * 107 + 16 });
    const seen = new Set([spots[0]]), queue = [spots[0]];
    while (queue.length) {
      const from = queue.shift(), others = spots.filter((entry) => entry !== from);
      for (const way of ["up", "down", "left", "right"]) {
        const next = others[nextInDirection(rect(from), others.map(rect), way)];
        if (next && !seen.has(next)) { seen.add(next); queue.push(next); }
      }
    }
    assert.equal(seen.size, spots.length);
  }
});

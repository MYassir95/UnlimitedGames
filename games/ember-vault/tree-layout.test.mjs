import assert from "node:assert/strict";
import test from "node:test";
import { CLASSES, META_TREE } from "./data.mjs";
import { runTreeFor } from "./rules.mjs";
import { layoutTree, neighbours, routes, searchTree, stepTo } from "./tree-layout.mjs";

const web = [
  { id: "a", name: "A", description: "", cost: 1, x: 0, y: 0, links: ["b", "d"], start: true },
  { id: "b", name: "B", description: "", cost: 5, x: 10, y: 0, links: ["c"] },
  { id: "c", name: "C", description: "Parry", cost: 1, x: 20, y: 0, links: [] },
  { id: "d", name: "D", description: "", cost: 1, x: 0, y: 10, links: ["e"] },
  { id: "e", name: "E", description: "", cost: 1, x: 20, y: 10, links: ["c"] },
];

test("no two passives of a real tree touch each other", () => {
  for (const tree of [META_TREE, ...CLASSES.flatMap(({ id }) => [runTreeFor(id, false), runTreeFor(id, true)])]) {
    if (tree.some((node) => node.links)) continue;
    const spots = [...layoutTree(tree).nodes];
    assert.equal(spots.length, tree.length);
    spots.forEach(([id, a], i) => spots.slice(i + 1).forEach(([other, b]) => assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 75, `${id} touches ${other}`)));
  }
});

test("a link in a web counts both ways when only one end lists it", () => {
  assert.deepEqual([...neighbours(web).get("c")].sort(), ["b", "e"]);
});

test("the route through a web is the cheapest, and starts from what is owned", () => {
  assert.deepEqual(new Set(routes(web, [])("c").map(({ id }) => id)), new Set(["a", "d", "e", "c"]));
  assert.deepEqual(routes(web, ["a", "b"])("c").map(({ id }) => id), ["c"]);
});

test("the route through a tree holds everything the passive requires", () => {
  const tree = [{ id: "a", requires: [] }, { id: "b", requires: [] }, { id: "c", requires: ["a", "b"] }].map((node) => ({ cost: 1, x: 0, y: 0, ...node }));
  assert.deepEqual(new Set(routes(tree, [])("c").map(({ id }) => id)), new Set(["a", "b", "c"]));
  assert.deepEqual(new Set(routes(tree, ["a"])("c").map(({ id }) => id)), new Set(["b", "c"]));
});

test("arrow keys go to the passive that lies that way", () => {
  const { nodes } = layoutTree(web), near = neighbours(web);
  assert.equal(stepTo(nodes, "a", { dx: 1, dy: 0 }, near.get("a")), "b");
  assert.equal(stepTo(nodes, "a", { dx: 0, dy: 1 }, near.get("a")), "d");
});

test("search looks in names and descriptions", () => {
  assert.deepEqual(searchTree(web, [], "parry"), ["c"]);
  assert.deepEqual(searchTree(web, [], "  "), []);
});

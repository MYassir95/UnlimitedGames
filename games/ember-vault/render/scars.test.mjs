import test from "node:test";
import assert from "node:assert/strict";
import { BOSSES, ITEMS, RUN_TREE } from "../data.mjs";
import { SKILLS } from "../sim/skills.mjs";
import * as THREE from "../vendor/three/three.module.js";
import { createScars, SCAR_LIMIT, SCARS, SHAFT_LIMIT } from "./scars.mjs";

const shared = { uTime: { value: 0 }, uFocus: { value: new THREE.Vector3() } };
const createArrow = () => new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial());
const createFlames = (points) => {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("place", new THREE.InstancedBufferAttribute(new Float32Array(points.length * 4), 4));
  return new THREE.Group().add(new THREE.Mesh(geometry, new THREE.MeshBasicMaterial()));
};
const circle = (x, z, radius = 2) => ({ x, z, dx: 0, dz: 1, shape: { type: "circle", radius } });

function setUp() {
  let seed = 1;
  const scars = createScars({ shared, createArrow, createFlames, random: () => (seed = seed * 16807 % 2147483647) / 2147483647 });
  const [marks, shafts, fires] = scars.object.children;
  const row = (name, i) => [...marks.geometry.attributes[name].array.slice(i * 4, i * 4 + 4)];
  const planted = () => Array.from({ length: SHAFT_LIMIT }, (_, i) => shafts.instanceMatrix.array[i * 16 + 15] && shafts.instanceMatrix.array[i * 16 + 5] !== 0).filter(Boolean).length;
  return { scars, row, shafts, fires, planted };
}

test("a mark lies where the blow fell and turns the way it was struck", () => {
  const { scars, row } = setUp();
  scars.mark("earthsplitter", { x: 1, z: 2, dx: 1, dz: 0, shape: { type: "line", width: 2.8, length: 8 } }, 3);
  assert.equal(scars.size, 1);
  assert.deepEqual(row("place", 0), [5, 2, 1, 0], "its middle is half its length ahead of the hero");
  assert.equal(row("size", 0)[1], 4);
  assert.equal(row("look", 0)[2], 3, "it dates from the blow");
});

test("a blow in several places leaves a mark in each of them", () => {
  const { scars, row } = setUp();
  scars.mark("gatekeeper", { x: 10, z: 10, dx: 0, dz: 1, shape: { type: "circle", radius: 1, points: [[0, 2], [3, 0]] } }, 0);
  assert.deepEqual([row("place", 0).slice(0, 2), row("place", 1).slice(0, 2)], [[10, 12], [13, 10]]);
  scars.mark("gatekeeper", { x: 0, z: 0, dx: 0, dz: 1, shape: { type: "line", width: 1, length: 4, turns: [0, Math.PI / 2] } }, 0);
  assert.deepEqual(row("place", 3).slice(0, 2).map(Math.round), [2, 0]);
});

test("a guardian's next blow on the same spot clears its last mark, and nobody else's", () => {
  const { scars, row } = setUp(), ends = (i) => row("look", i)[2] + row("look", i)[3];
  for (const kind of ["vault-heart", "shockwave"]) scars.mark(kind, circle(0, 0), 0);
  const [own, other] = [ends(0), ends(1)];
  scars.mark("vault-heart", circle(1, 0), 1);
  assert.ok(ends(0) < own - 2 && ends(0) > 1);
  assert.equal(ends(1), other);
});

test("the floor never holds more than its limit, and a new floor is clean", () => {
  const { scars, planted } = setUp();
  for (let i = 0; i < SCAR_LIMIT * 2; i++) scars.mark("shockwave", circle(i, 0), i);
  scars.plant({ x: 0, z: 0, radius: 3 }, SHAFT_LIMIT * 2, 0);
  scars.update(0);
  assert.deepEqual([scars.size, planted()], [SCAR_LIMIT, SHAFT_LIMIT]);
  scars.clear();
  scars.update(0);
  assert.deepEqual([scars.size, planted()], [0, 0]);
});

test("spent arrows stand for a while, also when the picture runs behind the game", () => {
  const { scars, planted, shafts } = setUp();
  scars.plant({ x: 0, z: 0, radius: 3 }, 5, 10, { life: 4 });
  scars.update(9.98);
  assert.equal(planted(), 5);
  scars.update(12);
  assert.equal(planted(), 5);
  scars.update(16);
  assert.equal(planted(), 0);
  assert.equal(shafts.visible, false);
});

test("ground burns for as long as it hurts", () => {
  const { scars, fires } = setUp();
  const at = (time) => { scars.update(time); return fires.visible; };
  scars.burn({ ...circle(0, 0, 1.5), duration: 2.5 }, 5);
  assert.deepEqual([at(5.1), at(7.4), at(7.6)], [true, true, false]);
});

test("ground that was already burning when the game was left burns only for what is left", () => {
  const { scars, fires } = setUp();
  scars.burn({ ...circle(0, 0), duration: 2.5, remaining: 0.1 }, 1);
  scars.update(1.05);
  assert.equal(fires.visible, true);
  scars.update(1.2);
  assert.equal(fires.visible, false);
});

test("every blow that breaks the ground has its mark, and an unknown one leaves none", () => {
  const { scars } = setUp();
  const kinds = [...ITEMS, ...RUN_TREE].flatMap(({ triggers = [], synergies = [] }) => [...triggers, ...synergies.flatMap((synergy) => synergy.triggers ?? [])])
    .filter((entry) => entry.do === "area").map(({ kind }) => kind);
  for (const kind of [...kinds, ...BOSSES.map(({ id }) => id)]) assert.ok(SCARS[kind], kind);
  for (const id of ["earthsplitter", "rift-step", "hollow-star", "starfall"]) {
    assert.ok(Object.values(SKILLS).some((table) => Object.values(table).some((skill) => skill.id === id)) && SCARS[id], id);
  }
  scars.mark("cleave", circle(0, 0), 0);
  assert.equal(scars.size, 0);
});

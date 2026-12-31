import test from "node:test";
import assert from "node:assert/strict";
import { createEventBus } from "../../../template/src/core/event-bus.js";
import * as THREE from "../vendor/three/three.module.js";
import { createBlast } from "./blast.mjs";

const blow = { targetId: "foe", x: 1, z: 2, killing: false, overTime: false };

function setUp() {
  const bus = createEventBus(), poses = new Map([["foe", { x: 3, z: 4 }], ["hero", { x: 7, z: 8 }]]);
  const blast = createBlast({ bus, poseOf: (id) => poses.get(id), actorOf: () => null });
  const lit = () => {
    const uniforms = { uBlast: { value: new THREE.Vector4() }, uBlastColor: { value: new THREE.Color() } };
    blast.write(uniforms);
    return uniforms.uBlast.value;
  };
  return { bus, blast, lit };
}

test("a blow lights its surroundings where it is seen to land, and is soon gone", () => {
  const { bus, blast, lit } = setUp();
  assert.equal(lit().w, 0);
  bus.emit("vault:impact", blow);
  const first = lit();
  assert.deepEqual([first.x, first.z], [3, 4]);
  assert.ok(first.w > 0);
  blast.update(0.05);
  assert.ok(lit().w < first.w);
  blast.update(0.5);
  assert.equal(lit().w, 0, "no glow stays behind to be read as a warning");
});

test("a small blow does not put out the light of a great one", () => {
  const { bus, lit } = setUp();
  bus.emit("vault:impact", { ...blow, killing: true });
  const great = lit().w;
  bus.emit("vault:impact", blow);
  assert.equal(lit().w, great);
});

test("a level lights the hero's surroundings, whatever blow brought it", () => {
  const { bus, lit } = setUp();
  bus.emit("vault:impact", { ...blow, killing: true });
  const kill = lit().w;
  bus.emit("rpg:level:up", { ownerId: "hero", level: 2 });
  const level = lit();
  assert.deepEqual([level.x, level.z], [7, 8]);
  assert.ok(level.w > kill);
});

test("damage over time does not flicker, and a new zone starts dark", () => {
  const { bus, blast, lit } = setUp();
  bus.emit("vault:impact", { ...blow, overTime: true });
  assert.equal(lit().w, 0);
  bus.emit("vault:impact", blow);
  blast.reset();
  assert.equal(lit().w, 0);
});

test("the light of a blow follows its weight", () => {
  const { bus, blast, lit } = setUp();
  const light = (extra) => { blast.reset(); bus.emit("vault:impact", { ...blow, ...extra }); return lit().w; };
  const steps = [light({}), light({ attack: "piercing-shot" }), light({ killing: true }), light({ counter: true })];
  assert.deepEqual(steps, steps.toSorted((a, b) => a - b));
  assert.equal(new Set(steps).size, 4);
});

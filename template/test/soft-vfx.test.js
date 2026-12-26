import test from "node:test";
import assert from "node:assert/strict";
import { createSoftBatch, createSoftParticles, createSweepTrail, defineSoftStyle } from "../src/vfx/index.js";

function fakeGl() {
  const calls = [], listeners = {}, state = { blend: false, depthMask: true };
  const canvas = { addEventListener: (type, handle) => { listeners[type] = handle; }, removeEventListener: (type) => { delete listeners[type]; } };
  const special = { canvas, BLEND: "blend",
    getProgramParameter: () => true, createProgram: () => ({}), createShader: () => ({}), createBuffer: () => ({}),
    getAttribLocation: () => 0, enable: (name) => { state[name] = true; }, disable: (name) => { state[name] = false; },
    depthMask: (value) => { state.depthMask = value; }, drawElements: (_mode, count) => calls.push({ count, ...state }) };
  return { calls, listeners, state, gl: new Proxy(special, { get: (target, key) => (key in target ? target[key]
    : /^[A-Z_]+$/.test(String(key)) ? String(key) : () => {}) }) };
}
const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

test("soft batch draws once, blended without depth writes, and restores GL state", () => {
  const { gl, calls, state } = fakeGl();
  const batch = createSoftBatch(gl, { maxQuads: 2 });
  batch.begin(identity);
  for (let i = 0; i < 5; i += 1) batch.sprite(i, 0, 0, 1, 1, [1, 1, 1], 1);
  assert.equal(batch.flush(), 2);
  assert.deepEqual(calls, [{ count: 12, blend: true, depthMask: false }]);
  assert.deepEqual(state, { blend: false, depthMask: true });
  assert.equal(batch.flush(), 0);
  assert.equal(calls.length, 1);
});

test("soft batch skips drawing while the context is lost and resumes after restore", () => {
  const { gl, calls, listeners } = fakeGl();
  const batch = createSoftBatch(gl);
  const draw = () => { batch.begin(identity); batch.sprite(0, 0, 0, 1, 1, [1, 1, 1], 1); batch.flush(); };
  listeners.webglcontextlost();
  draw();
  assert.equal(calls.length, 0);
  listeners.webglcontextrestored();
  draw();
  assert.equal(calls.length, 1);
  batch.dispose();
  assert.deepEqual(listeners, {});
});

test("soft particles stay bounded and replace the oldest", () => {
  const particles = createSoftParticles({ capacity: 3 });
  const style = defineSoftStyle({ speed: [0, 0] });
  for (let x = 1; x <= 5; x += 1) particles.emit(style, { x, y: 0, z: 0 });
  const seen = [];
  particles.write({ sprite: (x) => seen.push(x) });
  assert.deepEqual(seen.sort(), [3, 4, 5]);
  particles.update(1);
  assert.equal(particles.size, 0);
  assert.throws(() => defineSoftStyle({ colour: "#ffffff" }), RangeError);
});

test("soft particles draw debris under sparks and cool towards their end colour", () => {
  const particles = createSoftParticles({ capacity: 4 });
  particles.emit(defineSoftStyle({ color: "#ffffff", cool: "#000000", life: [1, 1], size: [1, 1] }), { x: 1, y: 0, z: 0 });
  particles.emit(defineSoftStyle({ form: "smoke", life: [1, 1], size: [1, 1] }), { x: 2, y: 0, z: 0 });
  particles.update(0.5);
  const drawn = [];
  particles.write({ sprite: (x, _y, _z, _w, _l, color, _o, _s, _axis, form, _seed, age) => drawn.push({ x, shade: color[0], form, age }) });
  assert.deepEqual(drawn, [{ x: 2, shade: 1, form: 1, age: 0.5 }, { x: 1, shade: 0.5, form: 0, age: 0.5 }]);
  assert.throws(() => defineSoftStyle({ form: "blob" }), RangeError);
  assert.throws(() => defineSoftStyle({ cool: "red" }), TypeError);
});

test("sweep trail expires, skips bunched samples and ignores a single sample", () => {
  const trail = createSweepTrail({ capacity: 4, life: 0.2, minStep: 0.1 });
  const bands = [];
  const batch = { forward: [0, 0, -1], band: (...band) => bands.push(band) };
  const push = (x) => trail.push({ x, y: 0, z: 0 }, { x, y: 1, z: 0 });
  push(0);
  trail.write(batch, { color: "#ffffff" });
  assert.equal(bands.length, 0);
  push(0.05);
  assert.equal(trail.size, 1);
  for (let x = 1; x < 9; x += 1) push(x);
  assert.equal(trail.size, 4);
  trail.write(batch, { color: "#ffffff" });
  assert.ok(bands.length > 3 && bands.flat().every((value) => typeof value !== "number" || Number.isFinite(value)));
  trail.update(0.2);
  assert.equal(trail.size, 0);
});

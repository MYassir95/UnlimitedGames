import test from "node:test";
import assert from "node:assert/strict";
import { createTopDownDemoRenderer } from "../src/demo/top-down-renderer.js";

test("top-down demo renderer maps world boxes into a centered 2D viewport", () => {
  const rectangles = [];
  const context = {
    setTransform() {},
    save() {},
    restore() {},
    clearRect() {},
    fillRect(...args) {
      rectangles.push([...args, context.fillStyle]);
    },
  };
  const canvas = {
    width: 200,
    height: 100,
    clientWidth: 200,
    clientHeight: 100,
    getContext: () => context,
  };
  const renderer = createTopDownDemoRenderer(canvas);

  renderer.setWorldBounds({ x: -10, z: -5, width: 20, depth: 10 });
  renderer.beginFrame("#000000");
  renderer.drawBox({ x: 0, z: 0, width: 2, depth: 2 }, "#ffffff");

  const [x, y, width, height, color] = rectangles.at(-1);
  assert.ok(Math.abs(x - 91.6) < 1e-10);
  assert.ok(Math.abs(y - 41.6) < 1e-10);
  assert.ok(Math.abs(width - 16.8) < 1e-10);
  assert.ok(Math.abs(height - 16.8) < 1e-10);
  assert.equal(color, "#ffffff");
  renderer.dispose();
  assert.throws(() => renderer.beginFrame("#000000"), /disposed/);
});

test("top-down demo renderer requires valid world bounds before drawing", () => {
  const context = {
    setTransform() {},
    save() {},
    restore() {},
    clearRect() {},
    fillRect() {},
  };
  const canvas = {
    width: 100,
    height: 100,
    clientWidth: 100,
    clientHeight: 100,
    getContext: () => context,
  };
  const renderer = createTopDownDemoRenderer(canvas);

  assert.throws(
    () => renderer.setWorldBounds({ x: 0, z: 0, width: 0, depth: 10 }),
    /positive dimensions/,
  );
  assert.throws(
    () => renderer.drawBox({ x: 0, z: 0, width: 1, depth: 1 }, "#ffffff"),
    /Set world bounds/,
  );
  renderer.dispose();
});

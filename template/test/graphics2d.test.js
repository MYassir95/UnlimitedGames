import test from "node:test";
import assert from "node:assert/strict";
import {
  createAnimation,
  createCamera,
  createPlaceholderSprite,
  createRenderer,
  createRhythmTrack,
  createSprite,
  createSpritesheet,
  drawDarknessOverlay,
  drawSprite,
  drawTilemap,
  drawUiButton,
  drawUiBar,
  drawUiPanel,
  projectIsometric,
  updateAnimation,
  validateTilemap,
} from "../src/graphics2d/index.js";

function createContext() {
  const calls = [];
  const context = {
    calls,
    globalAlpha: 1,
    canvas: { width: 320, height: 180, clientWidth: 320, clientHeight: 180 },
    save() { calls.push(["save"]); },
    restore() { calls.push(["restore"]); },
    setTransform(...args) { calls.push(["setTransform", ...args]); },
    clearRect(...args) { calls.push(["clearRect", ...args]); },
    fillRect(...args) { calls.push(["fillRect", ...args]); },
    strokeRect(...args) { calls.push(["strokeRect", ...args]); },
    beginPath() { calls.push(["beginPath"]); },
    closePath() { calls.push(["closePath"]); },
    arc(...args) { calls.push(["arc", ...args]); },
    arcTo(...args) { calls.push(["arcTo", ...args]); },
    moveTo(...args) { calls.push(["moveTo", ...args]); },
    lineTo(...args) { calls.push(["lineTo", ...args]); },
    fill() { calls.push(["fill"]); },
    stroke() { calls.push(["stroke"]); },
    fillText(...args) { calls.push(["fillText", ...args]); },
    drawImage(...args) { calls.push(["drawImage", ...args]); },
    translate(...args) { calls.push(["translate", ...args]); },
    scale(...args) { calls.push(["scale", ...args]); },
    rotate(...args) { calls.push(["rotate", ...args]); },
    createRadialGradient(...args) {
      calls.push(["createRadialGradient", ...args]);
      return { addColorStop(...stop) { calls.push(["addColorStop", ...stop]); } };
    },
  };
  return context;
}

function createCanvas(context) {
  return {
    width: 320,
    height: 180,
    clientWidth: 320,
    clientHeight: 180,
    getContext: () => context,
  };
}

test("2D renderer caps backing DPR, frames camera transforms, and disposes consistently", () => {
  const originalDpr = Object.getOwnPropertyDescriptor(globalThis, "devicePixelRatio");
  Object.defineProperty(globalThis, "devicePixelRatio", { configurable: true, value: 3 });
  try {
    const context = createContext();
    const canvas = createCanvas(context);
    const renderer = createRenderer(canvas, context, { maxDpr: 2 });
    assert.deepEqual(renderer.size, { width: 320, height: 180, dpr: 2 });
    assert.equal(canvas.width, 640);
    assert.equal(canvas.height, 360);
    assert.deepEqual(renderer.resize({ width: 100, height: 50, dpr: 3 }), { width: 100, height: 50, dpr: 2 });
    assert.equal(canvas.width, 200);
    assert.equal(canvas.height, 100);

    const camera = createCamera({ x: 4, y: 5, zoom: 2 });
    assert.equal(renderer.beginFrame("#000000", camera), true);
    assert.ok(context.calls.some(([name, ...args]) => name === "clearRect" && args[2] === 100 && args[3] === 50));
    assert.ok(context.calls.some(([name, ...args]) => name === "translate" && args[0] === 50 && args[1] === 25));
    renderer.endFrame();
    renderer.dispose();
    renderer.dispose();
    assert.equal(renderer.ready, false);
    assert.throws(() => renderer.drawCircle(0, 0, 1, "white"), /disposed/);
    assert.throws(() => renderer.resize({ width: -1, height: 2 }), /disposed/);
  } finally {
    if (originalDpr) Object.defineProperty(globalThis, "devicePixelRatio", originalDpr);
    else delete globalThis.devicePixelRatio;
  }
});

test("2D camera follows with smoothing, clamps to bounds, and exposes shake and isometric projection", () => {
  const camera = createCamera({
    x: 5,
    y: 5,
    zoom: 1,
    smoothing: 2,
    bounds: { x: 0, y: 0, width: 20, height: 10 },
    shakeOffset: () => ({ x: 3, y: -2 }),
  });
  camera.follow({ x: 20, y: 10 });
  camera.update(0.5, { width: 10, height: 4 });
  assert.ok(camera.target.x > 5 && camera.target.x < 15);
  camera.followImmediately({ x: 40, y: -10 });
  assert.deepEqual(camera.target, { x: 15, y: 2 });
  assert.deepEqual(camera.worldToScreen({ x: 15, y: 2 }, 10, 4), { x: 8, y: 0 });
  assert.deepEqual(projectIsometric(2, 1, 32, 16), { x: 16, y: 24 });
  assert.throws(() => projectIsometric(0, 0, 0), RangeError);
});

test("spritesheets resolve frames, animations advance deterministically, and sprites draw with transforms", () => {
  const image = { width: 64, height: 32 };
  const sheet = createSpritesheet(image, { frameWidth: 16, frameHeight: 16 });
  assert.equal(sheet.frameCount, 8);
  assert.deepEqual(sheet.frame(5).source, { x: 16, y: 16, width: 16, height: 16 });
  assert.throws(() => sheet.frame(8), RangeError);

  const animation = createAnimation(sheet, { frames: [1, 3], framesPerSecond: 2, loop: false });
  updateAnimation(animation, 0.6);
  assert.equal(animation.frameIndex, 1);
  updateAnimation(animation, 0.6);
  assert.equal(animation.done, true);
  assert.equal(animation.frameIndex, 1);
  assert.throws(() => createAnimation(sheet, { framesPerSecond: 0 }), RangeError);

  const context = createContext();
  const sprite = createSprite(image, { source: { x: 0, y: 0, width: 16, height: 16 } });
  drawSprite(context, sprite, 10, 20, { flipX: true, alpha: 0.5 });
  assert.ok(context.calls.some(([name, ...args]) => name === "drawImage" && args.length === 9));
  assert.ok(context.calls.some(([name, ...args]) => name === "scale" && args[0] === -1));
});

test("procedural placeholder art is generated from a local canvas without external assets", () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, "OffscreenCanvas");
  class FakeOffscreenCanvas {
    constructor(width, height) {
      this.width = width;
      this.height = height;
      this.context = createContext();
    }
    getContext() {
      return this.context;
    }
  }
  Object.defineProperty(globalThis, "OffscreenCanvas", { configurable: true, value: FakeOffscreenCanvas });
  try {
    const sprite = createPlaceholderSprite({ width: 32, height: 32, seed: 10 });
    assert.equal(sprite.image.width, 32);
    assert.ok(sprite.image.context.calls.filter(([name]) => name === "fillRect").length >= 6);
    assert.throws(() => createPlaceholderSprite({ width: 4 }), TypeError);
  } finally {
    if (original) Object.defineProperty(globalThis, "OffscreenCanvas", original);
    else delete globalThis.OffscreenCanvas;
  }
});

test("tilemaps skip empty IDs, render layer data, and reject malformed contracts", () => {
  const context = createContext();
  const image = { width: 32, height: 16 };
  const map = {
    width: 3,
    height: 1,
    tileSize: 16,
    tileset: { image, tileWidth: 16, tileHeight: 16, columns: 2 },
    layers: [
      { name: "ground", data: [1, 0, 2] },
      { name: "objects", data: [0, 1, 0] },
    ],
  };
  assert.equal(validateTilemap(map).columns, 2);
  assert.equal(drawTilemap(context, map), 3);
  assert.equal(context.calls.filter(([name]) => name === "drawImage").length, 3);
  assert.equal(drawTilemap(context, map, { layer: "ground" }), 2);
  assert.throws(() => drawTilemap(context, map, { layer: "missing" }), /Unknown tilemap layer/);
  assert.throws(() => validateTilemap({ ...map, layers: [{ name: "bad", data: [1] }] }), /width \* height/);
});

test("vector UI, dungeon lights, stable layered sorting, and rhythm lanes draw", () => {
  const context = createContext();
  drawUiPanel(context, { x: 0, y: 0, width: 80, height: 40 });
  drawUiButton(context, { x: 4, y: 4, width: 72, height: 28, label: "Play" });
  assert.equal(drawUiBar(context, { x: 0, y: 0, width: 100, height: 8, value: 30, max: 60 }), 0.5);
  drawDarknessOverlay(context, {
    width: 100,
    height: 80,
    ambient: 0.2,
    lights: [{ x: 20, y: 30, radius: 40 }],
  });
  assert.ok(context.calls.some(([name]) => name === "createRadialGradient"));

  const canvasContext = createContext();
  const renderer = createRenderer(createCanvas(canvasContext), canvasContext);
  const ordered = [];
  renderer.drawOrdered([
    { id: "front", layer: 2, y: 4 },
    { id: "lower", layer: 1, y: 8 },
    { id: "back", layer: 1, y: 2 },
    { id: "same-depth", layer: 1, y: 2 },
  ], (item) => ordered.push(item.id));
  assert.deepEqual(ordered, ["back", "same-depth", "lower", "front"]);

  const track = createRhythmTrack({ x: 0, y: 0, width: 160, height: 100, laneCount: 4, hitLineY: 80 });
  assert.equal(track.draw(context, {
    currentTime: 1,
    travelTime: 2,
    notes: [{ lane: 2, time: 2 }],
  }), 1);
  assert.throws(() => track.draw(context, { notes: [{ lane: 4, time: 2 }] }), /valid lane/);
  renderer.dispose();
});

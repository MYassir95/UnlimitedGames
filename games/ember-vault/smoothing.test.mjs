import test from "node:test";
import assert from "node:assert/strict";
import { createSmoothing } from "./render/smoothing.mjs";
import { createPacer, screenInterval } from "./render/pacing.mjs";

const at = (x) => ({ x, y: 0, z: 0 });
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} is not ${expected}`);

test("camera, clock and figures are drawn at the same point between two steps", () => {
  const smoothing = createSmoothing();
  smoothing.begin(at(2), 1);
  smoothing.pose();
  const drawn = smoothing.sample(0.25, at(4), 1.2);
  near(drawn.target.x, 2.5);
  near(drawn.time, 1.05);
  assert.equal(drawn.alpha, 0.25);
});

test("nothing moves during a hit-stop, and figures rest behind an open menu while the clock runs on", () => {
  const smoothing = createSmoothing();
  smoothing.begin(at(2), 1);
  smoothing.pose();
  smoothing.hold();
  for (const alpha of [0, 0.5, 0.9]) assert.deepEqual(smoothing.sample(alpha, at(4), 1.2), { alpha: 1, time: 1.2, target: at(4) });
  smoothing.begin(at(4), 1.2);
  const behindMenu = smoothing.sample(0.5, at(4), 1.4);
  assert.equal(behindMenu.alpha, 1);
  near(behindMenu.time, 1.3);
});

test("a camera that was placed does not glide in from the old zone", () => {
  const smoothing = createSmoothing();
  smoothing.begin(at(2), 1);
  smoothing.snap();
  assert.equal(smoothing.sample(0.1, at(90), 1).target.x, 90);
  smoothing.begin(at(90), 1);
  assert.equal(smoothing.sample(0.5, at(92), 1).target.x, 91);
});

test("a shot is drawn back along its path without changing the real one", () => {
  const smoothing = createSmoothing({ step: 0.1 }), shot = { x: 5, z: 1, dx: 1, dz: 0, speed: 10 };
  near(smoothing.projectile(shot, 0.25).x, 4.25);
  near(smoothing.projectile(shot, 1).x, 5);
  assert.equal(shot.x, 5);
});

const slam = { id: "slam", windup: 1 };
const winding = (windup, area, attack = slam) => new Map([["boss", { attack, windup, area: { x: 0, z: 0, dx: 0, dz: 1, ...area } }]]);

test("a warning moves, turns and fills between steps, and lands exactly on the real area", () => {
  const smoothing = createSmoothing(), now = winding(0.4, { x: 2, dx: Math.sin(-3), dz: Math.cos(-3) });
  smoothing.pose(winding(0.5, { x: 1, dx: Math.sin(3), dz: Math.cos(3) }));
  const { windup, area } = smoothing.attacks(now, 0.5).get("boss");
  near(windup, 0.45);
  near(area.x, 1.5);
  near(area.dz, -1); // The short way round, through straight behind.
  const landed = smoothing.attacks(now, 1).get("boss"), real = now.get("boss");
  for (const key of ["x", "z", "dx", "dz"]) near(landed.area[key], real.area[key]);
  assert.equal(real.windup, 0.4);
});

test("a warning stays until its blow lands on screen, then goes", () => {
  const smoothing = createSmoothing(), struck = winding(0);
  smoothing.pose(winding(0.01));
  assert.ok(smoothing.attacks(struck, 0.5).get("boss").windup > 0);
  assert.equal(smoothing.attacks(struck, 1).get("boss").windup, 0);
  smoothing.pose(struck);
  assert.equal(smoothing.attacks(struck, 0.5).get("boss").windup, 0);
});

test("a new warning appears in place instead of sliding from the last one", () => {
  const smoothing = createSmoothing();
  smoothing.pose(winding(0.01, { x: 1 }));
  for (const next of [winding(1, { x: 9 }), winding(0.005, { x: 9 }, { id: "wave", windup: 1 })])
    assert.equal(smoothing.attacks(next, 0.1).get("boss").area.x, 9);
  smoothing.snap();
  assert.equal(smoothing.attacks(winding(0.005, { x: 9 }), 0.1).get("boss").area.x, 9);
});

test("a dodge roll advances between steps and a second one starts from the beginning", () => {
  const smoothing = createSmoothing();
  assert.equal(smoothing.dodge({ elapsed: Infinity }, 0.5), Infinity);
  smoothing.pose(new Map(), { elapsed: Infinity });
  near(smoothing.dodge({ elapsed: 0.1 }, 0.5), 0.05);
  smoothing.pose(new Map(), { elapsed: 0.1 });
  near(smoothing.dodge({ elapsed: 0.2 }, 0.5), 0.15);
  smoothing.pose(new Map(), { elapsed: 0.9 });
  near(smoothing.dodge({ elapsed: 0.1 }, 0.5), 0.05);
});

/** Plays `seconds` of frames whose length depends on the current scale; returns how often it changed. */
function play(pacer, cost, seconds) {
  let changes = 0;
  for (let ms = 0; ms < seconds * 1000;) {
    const frame = cost(pacer.scale);
    ms += frame;
    if (pacer.frame(frame)) changes += 1;
  }
  return changes;
}

test("resolution stays full while frames arrive on time", () => {
  const pacer = createPacer({ interval: 1000 / 120 });
  assert.equal(play(pacer, () => 1000 / 120, 20), 0);
  assert.equal(pacer.scale, 1);
});

test("resolution drops until frames arrive on time, then holds still", () => {
  const pacer = createPacer(), cost = (scale) => Math.max(1000 / 60, 28 * scale * scale);
  play(pacer, cost, 10);
  assert.ok(pacer.scale < 1);
  assert.ok(cost(pacer.scale) < 18);
  assert.equal(play(pacer, cost, 30), 0);
});

test("resolution returns to full when fewer pixels do not help, and does not keep retrying", () => {
  const pacer = createPacer();
  assert.ok(play(pacer, () => 30, 20) > 0);
  assert.equal(pacer.scale, 1);
  assert.equal(play(pacer, () => 30, 20), 0);
  pacer.enterZone();
  assert.equal(play(pacer, () => 30, 20), 0);
});

test("only a machine that keeps crawling is overwhelmed by the picture", () => {
  const steady = createPacer(), capped = createPacer(), slow = createPacer(), slowest = createPacer(), soft = createPacer();
  play(steady, () => 1000 / 60, 60);
  play(capped, () => 1000 / 30, 60);
  play(soft, (scale) => 45 * scale * scale, 60);
  for (const pacer of [steady, capped, soft]) assert.equal(pacer.overwhelmed, false);
  play(slow, () => 50, 5);
  assert.equal(slow.overwhelmed, false);
  play(slow, () => 50, 10);
  play(slowest, () => 1700, 12);
  for (const pacer of [slow, slowest]) assert.equal(pacer.overwhelmed, true);
  slow.reset();
  assert.equal(slow.overwhelmed, false);
  // A tab left and found again, however often, is not a slow machine.
  for (let i = 0; i < 20; i++) { steady.frame(60000); play(steady, () => 1000 / 60, 3); }
  assert.equal(steady.overwhelmed, false);
});

test("a new zone tries one step sharper, once", () => {
  const pacer = createPacer(), cost = (scale) => Math.max(1000 / 60, 28 * scale * scale);
  play(pacer, cost, 10);
  const settled = pacer.scale;
  assert.equal(pacer.enterZone(), true);
  assert.ok(pacer.scale > settled);
  play(pacer, cost, 10);
  assert.equal(pacer.scale, settled);
  assert.equal(pacer.enterZone(), false);
});

test("long pauses are ignored and a new window size starts from full", () => {
  const pacer = createPacer();
  assert.equal(play(pacer, () => 400, 20), 0);
  play(pacer, (scale) => 28 * scale * scale, 10);
  pacer.reset();
  assert.equal(pacer.scale, 1);
});

test("the screen's pace is read past slow frames, with 60 a second as the fallback", () => {
  near(screenInterval([...Array(12).fill(8), ...Array(12).fill(30)]), 8);
  near(screenInterval([8, 8, 8]), 1000 / 60);
  near(screenInterval(Array(40).fill(1)), 1000 / 60);
});

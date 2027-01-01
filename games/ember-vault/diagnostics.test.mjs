import test from "node:test";
import assert from "node:assert/strict";
import { createRecorder } from "./diagnostics.mjs";

test("the frame before a stall owns the nested timings and nearby attack", () => {
  let time = 0;
  const recorder = createRecorder(() => time);
  recorder.begin(true);
  recorder.attack("start", { attackerId: "hero" });
  recorder.attack("start", { attackerId: "1", attack: "rake", windup: 1, x: 42 });
  time = 5;
  recorder.add("save", 2);
  recorder.add("update", 0);
  time = 9;
  recorder.add("update", 5);
  time = 1009;
  recorder.add("draw", 9);
  recorder.add("render", 9);
  recorder.end();
  time = 1020;
  recorder.begin(true);
  recorder.resetInterval();
  const [stall] = recorder.report().stalls;
  assert.deepEqual(recorder.report().recentAttacks, stall.nearAttacks);
  assert.equal(stall.update, 9);
  assert.equal(stall.save, 3);
  assert.equal(stall.draw, 1000);
  assert.equal(stall.outsideCallback, 11);
  assert.deepEqual(stall.nearAttacks, [{ time: 0, phase: "start", attack: "rake", windupSeconds: 1 }]);
});

test("pause, loss of focus and normal frames do not count as stalls", () => {
  let time = 0;
  const recorder = createRecorder(() => time);
  for (const active of [true, false, false, true]) {
    time += 2000;
    recorder.begin(active);
  }
  recorder.resetInterval();
  time += 5000;
  recorder.begin(true);
  time += 99;
  recorder.begin(true);
  assert.equal(recorder.count, 0);
  for (let i = 0; i < 80; i++) {
    recorder.attack("strike", { attack: "rake" });
    recorder.end();
    time += 100;
    recorder.begin(true);
  }
  const report = recorder.report();
  assert.equal(report.count, 80);
  assert.equal(report.stalls.length, 60);
  assert.equal(report.recentAttacks.length, 24);
  assert.equal(report.worst, 100);
});

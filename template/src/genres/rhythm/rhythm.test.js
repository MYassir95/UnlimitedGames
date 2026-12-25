import test from "node:test";
import assert from "node:assert/strict";
import { createRhythmRenderer, loadChart } from "./index.js";

const chart = {
  bpmMap: [{ beat: 0, bpm: 120 }],
  lanes: ["left", "right"],
  notes: [{ id: "n1", type: "tap", beat: 1, lane: "left" }],
};

test("chart loading validates data and reports failed HTTP responses", async () => {
  assert.equal(await loadChart(chart), chart);
  const loaded = await loadChart("/chart.json", {
    fetchImpl: async () => ({ ok: true, json: async () => chart }),
  });
  assert.equal(loaded, chart);
  await assert.rejects(loadChart("/missing.json", {
    fetchImpl: async () => ({ ok: false, status: 404 }),
  }), /HTTP 404/);
  await assert.rejects(loadChart({ ...chart, lanes: [] }), /lanes/);
});

test("renderer maps named lanes to the graphics2d track and flashes feedback", () => {
  const calls = [];
  const context = {
    save() {},
    restore() {},
    fillRect(...args) { calls.push({ type: "fill", args, color: this.fillStyle }); },
    beginPath() {},
    moveTo() {},
    lineTo() {},
    stroke() {},
  };
  let time = 10;
  const renderer = createRhythmRenderer(context, chart, {
    width: 200,
    height: 300,
    now: () => time,
  });
  assert.equal(renderer.draw({
    notes: [{ lane: "right", time: 1 }],
    currentTime: 0,
  }), 1);
  renderer.flashLane("left", "hit", 50);
  renderer.draw();
  assert.equal(calls.some(({ color }) => color === "rgba(34, 197, 94, 0.24)"), true);
  time = 100;
  renderer.draw();
  assert.throws(() => renderer.flashLane("invalid", "hit"), /Unknown rhythm lane/);
});

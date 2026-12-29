import assert from "node:assert/strict";
import test from "node:test";
import { createArpgCamera } from "../../template/src/genres/arpg/camera.js";
import { ENEMY_ATTACKS } from "./attacks.mjs";
import { ARENA, VIEW, createFraming } from "./framing.mjs";

const BOSSES = ["gatekeeper", "hollow-king", "vault-heart"];
/** Metres between a guardian and a hero right in front of it. */
const CLOSE = 1.3;
/** The guardian's health bar ends above this share of the window's height. */
const BAR = 0.1;

test("in a sealed arena every guardian's line fits the view, from every side", () => {
  const framing = createFraming();
  framing.place(true);
  const camera = createArpgCamera({ yaw: VIEW.yaw, pitch: VIEW.pitch, distance: framing.distance(0) });
  camera.setTarget({ x: 0, y: 0, z: -framing.lower(0) });
  const lines = BOSSES.flatMap((boss) => ENEMY_ATTACKS[boss].attacks).filter(({ shape }) => shape.type === "line");
  assert.ok(lines.length);
  for (const aspect of [16 / 10, 16 / 9]) {
    const m = camera.getViewProjection(aspect);
    for (const { id, shape } of lines) for (let degrees = 0; degrees < 360; degrees += 15) for (const side of [-0.5, 0.5]) {
      const turn = degrees * Math.PI / 180, s = Math.sin(turn), c = Math.cos(turn), ahead = shape.length - CLOSE, across = side * shape.width;
      const x = s * ahead + c * across, z = c * ahead - s * across, w = m[3] * x + m[11] * z + m[15];
      const right = (1 + (m[0] * x + m[8] * z + m[12]) / w) / 2, down = (1 - (m[1] * x + m[9] * z + m[13]) / w) / 2;
      assert.ok(right > 0 && right < 1 && down > BAR && down < 0.97, `${id} at ${degrees} degrees ends at ${right.toFixed(2)}, ${down.toFixed(2)}`);
    }
  }
});

test("the arena's framing eases in and out without a jump, even when it turns back halfway", () => {
  const framing = createFraming();
  let last = framing.distance(0);
  assert.equal(last, VIEW.distance);
  for (let time = 0; time < 5; time += 1 / 60) {
    framing.seal(time > 1 && time < 1.8, time);
    const now = framing.distance(time);
    assert.ok(Math.abs(now - last) < 0.08, `jumped ${now - last} m at ${time}`);
    last = now;
  }
  assert.equal(last, VIEW.distance);
});

test("the wheel keeps its range and still works in a sealed arena", () => {
  const framing = createFraming();
  framing.place(true);
  framing.zoom(-100);
  assert.equal(framing.distance(0), VIEW.nearest + ARENA.back);
  framing.zoom(100);
  assert.equal(framing.distance(0), VIEW.farthest + ARENA.back);
});

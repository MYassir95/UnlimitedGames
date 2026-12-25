import test from "node:test";
import assert from "node:assert/strict";
import { createArpgCamera } from "../../template/src/genres/arpg/index.js";
import { groundUnderPointer, enemiesInNova } from "./aim.mjs";

test("aim follows the current camera and damages only live enemies near the cursor", () => {
  const camera = createArpgCamera();
  camera.followImmediately({ x: 8, y: 0, z: -4 });
  const point = groundUnderPointer({ x: 0.5, y: 0.5 }, camera, { width: 800, height: 600 });
  assert.ok(Math.abs(point.x - 8) < 0.001 && Math.abs(point.z + 4) < 0.001);
  const near = { x: 8, z: -3, alive: true };
  const far = { x: 0, z: 0, alive: true };
  const dead = { x: 8, z: -4, alive: false };
  assert.deepEqual(enemiesInNova([near, far, dead], point), [near]);
  assert.equal(groundUnderPointer(null, camera, { width: 800, height: 600 }), null);
});

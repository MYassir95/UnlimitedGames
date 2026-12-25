import test from "node:test";
import assert from "node:assert/strict";
import { movementDirection } from "./movement.mjs";

test("keyboard movement follows camera orientation and normalizes diagonals", () => {
  const held = new Set(["moveUp"]);
  const input = { isActionDown: (action) => held.has(action), getBindings: () => ({ moveUp: [] }) };
  assert.deepEqual(movementDirection(input, 0), { x: 0, z: 1 });
  held.add("moveRight");
  const diagonal = movementDirection(input, Math.PI / 4);
  assert.ok(Math.abs(diagonal.x) < 1e-10);
  assert.ok(Math.abs(diagonal.z - 1) < 1e-10);
  held.add("moveDown");
  held.add("moveLeft");
  assert.deepEqual(movementDirection(input, 0), { x: 0, z: 0 });
});

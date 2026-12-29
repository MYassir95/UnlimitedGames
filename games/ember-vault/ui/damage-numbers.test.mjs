import test from "node:test";
import assert from "node:assert/strict";
import { clearPlace } from "./damage-numbers.mjs";

const number = { x: 100, y: 100, width: 40, height: 20 };
const covers = (a, b) => Math.abs(a.x - b.x) < (a.width + b.width) / 2 - 1 && Math.abs(a.y - b.y) < (a.height + b.height) / 2 - 1;

test("a lone number stands on its target", () => {
  const { x, y, aside } = clearPlace(number, []);
  assert.deepEqual([x, y, aside], [100, 100, 0]);
});

test("numbers of one blow into a crowd never cover each other", () => {
  const standing = [];
  for (let i = 0; i < 6; i += 1) standing.push(clearPlace({ ...number, x: 100 + i * 4, y: 100 - i * 3 }, standing));
  for (const a of standing) for (const b of standing) assert.ok(a === b || !covers(a, b));
});

test("in a crush too thick to sort, a number stays with its target", () => {
  const wall = [{ x: 100, y: 100, width: 2000, height: 2000 }];
  const { x, y } = clearPlace(number, wall);
  assert.deepEqual([x, y], [100, 100]);
});

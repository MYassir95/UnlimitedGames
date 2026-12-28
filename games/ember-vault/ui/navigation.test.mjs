import assert from "node:assert/strict";
import test from "node:test";
import { nextInDirection } from "./navigation.mjs";

const box = (left, top, width = 100, height = 40) => ({ left, top, right: left + width, bottom: top + height });

test("a direction leads to the nearest control on that side", () => {
  const from = box(200, 200), others = [box(200, 300), box(200, 400), box(400, 200), box(0, 200)];
  assert.equal(nextInDirection(from, others, "down"), 0);
  assert.equal(nextInDirection(from, others, "right"), 2);
  assert.equal(nextInDirection(from, others, "left"), 3);
  assert.equal(nextInDirection(from, others, "up"), -1);
});

test("straight ahead beats nearer but off to the side", () => {
  assert.equal(nextInDirection(box(0, 0), [box(260, 60), box(0, 120)], "down"), 1);
});

test("a wide control counts as ahead of everything it spans", () => {
  assert.equal(nextInDirection(box(600, 300), [box(0, 100, 900), box(600, 20)], "up"), 0);
});

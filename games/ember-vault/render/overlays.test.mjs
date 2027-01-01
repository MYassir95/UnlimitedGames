import test from "node:test";
import assert from "node:assert/strict";
import { createOverlays } from "./overlays.mjs";

test("offscreen and detached warnings retain impact order and boss emphasis without mutating attacks", () => {
  const view = createOverlays();
  const attack = { windup: 1, track: 0 };
  const warning = (x, windup) => Object.freeze({ attack, windup, area: { x, z: 2, dx: 0, dz: 1, shape: { type: "circle", radius: 2 } } });
  const attacks = new Map([["king", warning(1, 0.1)], ["idle", { windup: 0 }], ["loose:foe", warning(2, 0.6)]]);
  view.update([], null, attacks, 0, null, "king");
  const groups = view.object.children;
  assert.deepEqual(groups.map(group => group.position.x), [2, 1]);
  assert.deepEqual(groups.map(group => group.children[0].material.uniforms.uCalm.value), [1, 0]);
  attacks.clear();
  view.update([], null, attacks);
  assert.ok(groups.every(group => !group.visible));
  view.dispose();
});

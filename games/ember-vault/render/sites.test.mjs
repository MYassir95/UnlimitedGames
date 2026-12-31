import assert from "node:assert/strict";
import test from "node:test";
import { VIGIL } from "../sim/trials.mjs";
import * as module from "node:module";

// The vendored geometry add-on uses the browser's import map.
const three = new URL("../vendor/three/three.module.js", import.meta.url).href;
if (module.registerHooks) module.registerHooks({ resolve: (id, context, next) => next(id === "three" ? three : id, context) });
else module.register("data:text/javascript," + encodeURIComponent(`
  export const resolve = (id, context, next) => next(id === "three" ? ${JSON.stringify(three)} : id, context);
`));
const { createSite } = await import("./sites.mjs");

for (const high of [false, true]) test(`the vigil dims above the coals on ${high ? "high" : "low"} quality`, () => {
  const site = createSite({ id: "vigil", kind: "vigil", cell: { x: 1, y: 1 } }, "test", { high, shared: {} });
  const { flames: [fire], update } = site.userData;
  const { uPower, uHeight } = fire.children[0].material.uniforms;
  function light(flame) {
    update(0, { state: "active", trial: { flame } });
    site.updateMatrixWorld();
    return [...fire.children[0].matrixWorld.elements];
  }
  const anchor = light(VIGIL.alone), full = uPower.value;
  assert.equal(uHeight.value, 1);
  assert.deepEqual(light(VIGIL.alone - VIGIL.blow), anchor);
  assert.ok(uHeight.value > 0 && uHeight.value < 1);
  assert.ok(uPower.value > 0 && uPower.value < full);
  light(VIGIL.alone);
  assert.equal(uPower.value, full);
  update(0, { state: "used", trial: { lost: 1 } });
  assert.equal(fire.visible, false);
});

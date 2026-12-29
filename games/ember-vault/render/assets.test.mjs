import test from "node:test";
import assert from "node:assert/strict";
import { figureLibrary, floorModels } from "./library.mjs";
import { waitForFiles } from "../ui/elements.mjs";

test("each floor loads only its ranks, reinforcements, guardian and extra saved figures", () => {
  const floors = [
    ["husk", "archer", "cultist", "elite", "gatekeeper"],
    ["husk", "archer", "bulwark", "acolyte", "elite", "hollow-king"],
    ["bulwark", "acolyte", "stalker", "bearer", "elite", "vault-heart"],
  ];
  for (const [i, kinds] of floors.entries()) {
    assert.deepEqual(new Set(floorModels(i + 1)), new Set(kinds));
    assert.deepEqual(new Set(floorModels(i + 1, [{ kind: "cultist" }])), new Set([...kinds, "cultist"]));
  }
});

test("entry waits for an unfinished prefetch, shares models, and retries a failed background request", async () => {
  const requests = [], { figures, prepare } = figureLibrary(async (kind) => {
    requests.push(kind);
    if (kind === "stalker" && requests.indexOf(kind) === requests.length - 1) throw Error("offline");
    return { kind };
  });
  await prepare(floorModels(1));
  assert.equal(prepare(floorModels(1)), undefined);
  const ahead = prepare(floorModels(2)), enter = prepare(floorModels(2));
  assert.equal(figures.bulwark, undefined);
  await Promise.all([ahead, enter]);
  assert.equal(figures.bulwark.kind, "bulwark");
  assert.deepEqual(requests, [...new Set(requests)]);
  await assert.rejects(prepare(floorModels(3)), /offline/);
  await prepare(floorModels(3));
  assert.equal(figures.stalker.kind, "stalker");
  assert.equal(requests.filter((kind) => kind === "stalker").length, 2);
});

test("a missing guardian or restored figure shows the load error and prevents entry until retry", async () => {
  for (const missing of ["hollow-king", "cultist"]) {
    let offline = true;
    const errors = [], { figures, prepare } = figureLibrary(async (kind) => {
      if (offline && kind === missing) throw new Error("offline");
      return { kind };
    });
    const enter = () => waitForFiles(prepare(floorModels(2, [{ kind: "cultist" }])), (error) => errors.push(error));
    assert.equal(await enter(), false);
    assert.match(errors[0], /check your connection and reload/i);
    assert.equal(figures[missing], undefined);
    offline = false;
    assert.equal(await enter(), true);
    assert.equal(figures[missing].kind, missing);
    assert.equal(errors.length, 1);
  }
});

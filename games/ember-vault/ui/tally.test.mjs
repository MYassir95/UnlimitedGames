import assert from "node:assert/strict";
import test from "node:test";
import { createTally } from "./tally.mjs";

function setup() {
  const heard = new Map(), bus = { on: (name, listener) => heard.set(name, listener) }, tally = createTally(bus);
  return { tally, say: (name, event = {}) => heard.get(name)(event) };
}

test("a run is counted over all its floors, and the next one starts from nothing", () => {
  const { tally, say } = setup();
  say("vault:zone:entered", { floor: { floor: 1 }, resumed: false });
  say("vault:impact", { targetId: "husk-1", attackerId: "hero", amount: 12 });
  say("vault:impact", { targetId: "hero", attackerId: "husk-1", amount: 5 });
  say("vault:dodge:evade", { blocked: true });
  say("vault:dodge:evade");
  say("vault:zone:entered", { floor: { floor: 2 }, resumed: false });
  say("vault:enemy:death");
  say("vault:impact", { targetId: "husk-2", attackerId: "hero", amount: 30 });
  assert.equal(tally.whole, true);
  assert.deepEqual(tally.counts, { kills: 1, dealt: 42, best: 30, taken: 5, evaded: 1, skills: 0 });
  say("vault:zone:entered", { floor: { floor: 1 }, resumed: false });
  assert.equal(tally.counts.dealt, 0);
});

test("a run picked up from a save has no total, not even on later floors", () => {
  const { tally, say } = setup();
  say("vault:zone:entered", { floor: { floor: 1 }, resumed: true });
  say("vault:zone:entered", { floor: { floor: 2 }, resumed: false });
  assert.equal(tally.whole, false);
});

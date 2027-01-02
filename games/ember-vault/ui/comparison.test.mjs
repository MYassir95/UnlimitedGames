import { bondsOf } from "./moments.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { ITEMS } from "../data.mjs";
import { synergyChanges } from "./comparison.mjs";
import { createSaveStore } from "../../../template/src/core/save-store.js";
import { createSession } from "../session.mjs";
import { buildWith } from "./entries.mjs";
import { measuresOf } from "./character-sheet.mjs";

test("equipment comparison includes gains and losses from items already in the build", () => {
  const pairings = ["stride", "backbiter"].map((id) => ITEMS.find((item) => item.id === id).synergies[0]);
  const before = { entries: pairings }, after = { entries: [] };
  const lost = synergyChanges(before, after).lost;
  assert.equal(lost.length, 2);
  assert.match(lost[0], /Windstep \+ .*: .+/);
  assert.match(lost[1], /Backbiter \+ .*: .+/);
  assert.deepEqual(synergyChanges(after, before), { gained: lost, lost: [] });
  assert.deepEqual(synergyChanges(before, before), { gained: [], lost: [] });
});


test("the sheet and previews use active gear and learned keystones without mutating the run", () => {
  for (const [classId, node, item] of [
    ["warden", "warden-bastion", "ward"], ["warden", "warden-vanguard", "ram"],
    ["arcanist", "arcanist-riftweaver", "lodestone"], ["ranger", "ranger-trapper", "piton"],
  ]) {
    const session = createSession({ store: createSaveStore({ storage: null }) });
    session.start({ seed: "comparison", classId });
    const { world } = session;
    const sheet = measuresOf(world);
    assert.equal(sheet.Defense.some(([name]) => name === "Guard"), classId === "warden");
    assert.equal(sheet.Offense[0][1], String(world.stats.damage));
    const before = buildWith(session, { item }), after = buildWith(session, { item, node });
    const { gained, lost } = synergyChanges(before, after);
    assert.equal(gained.length, 1, node);
    assert.ok(gained[0].includes(ITEMS.find(entry => entry.id === item).name));
    assert.deepEqual(lost, []);
    assert.deepEqual(world.hero.items, []);
    session.dispose();
  }
});

test("a knife that slows on evade supplies its own slow condition", () => {
  const session = createSession({ store: createSaveStore({ storage: null }) });
  session.start({ seed: "comparison", classId: "warden" });
  const after = buildWith(session, { item: "gallows" });
  const bonds = bondsOf(after.items[0], after, session.world.data);
  assert.ok(!bonds.some(({ text }) => text.includes("Nothing you have")));
  session.dispose();
});

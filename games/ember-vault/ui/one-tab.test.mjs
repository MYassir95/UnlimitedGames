import test from "node:test";
import assert from "node:assert/strict";
import { createSaveStore } from "../../../template/src/core/save-store.js";
import { createSession } from "../session.mjs";
import { STEP } from "../sim/world.mjs";
import { onlyOneTab } from "./one-tab.mjs";

const KEY = "unlimitedgames:ember-vault";

/** One browser: every tab hears what the others write, never its own. */
function browser() {
  const tabs = [];
  let text = null;
  return {
    read: () => JSON.parse(text).slots,
    open() {
      const tab = { heard: null, taken: 0 };
      const storage = { getItem: () => text, setItem(key, value) { text = value; for (const other of tabs) if (other !== tab) other.heard?.({ key }); } };
      tabs.push(tab);
      tab.store = onlyOneTab(createSaveStore({ key: KEY, storage }), { key: KEY, target: { addEventListener: (_type, listen) => { tab.heard = listen; } }, onTaken: () => { tab.taken++; } });
      tab.session = createSession({ store: tab.store });
      return tab;
    },
  };
}

test("the tab opened last plays on, and an older one can no longer undo what it did", () => {
  const { open, read } = browser(), older = open();
  older.session.restore();
  older.session.start({ classId: "warden", seed: "same", floor: 2 });
  const newer = open();
  // The older one is still visible and saves while the newer one loads.
  older.session.update(STEP, {});
  older.session.checkpoint();
  assert.equal(newer.taken, 0);
  newer.session.restore();
  assert.deepEqual([older.taken, newer.taken], [1, 0]);
  newer.session.abandon();
  newer.session.start({ classId: "ranger", seed: "same" });
  const embers = newer.session.meta.getCurrency("embers");
  assert.ok(embers > 0);
  for (let i = 0; i < 90; i++) older.session.update(STEP, {});
  older.session.checkpoint();
  older.session.abandon();
  assert.deepEqual([read()["roguelike:run"].data.classId, read()["roguelike:run"].status, read()["roguelike:meta"].currencies.embers], ["ranger", "active", embers]);
  assert.deepEqual([older.taken, newer.taken], [1, 0]);
  assert.equal(newer.store.persistent, true, "the rest of the store is still there");
});

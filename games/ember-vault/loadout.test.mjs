import assert from "node:assert/strict";
import test from "node:test";
import { createSaveStore } from "../../template/src/core/save-store.js";
import { createSession } from "./session.mjs";
import { activeItems } from "./equipment.mjs";

function setup() {
  const store = createSaveStore({ storage: null });
  const session = createSession({ store });
  session.start({ seed: "loadout", classId: "warden" });
  return { session, store };
}

function offerItem(session, id, offerId) {
  const { world } = session;
  world.zone.offers.push({ id: offerId, kind: "treasure", x: world.hero.x, z: world.hero.z,
    closed: false, choices: [{ id, price: 0, taken: false }] });
  assert.equal(session.takeOffer(offerId, id), true);
}

test("offers acquire competing weapons, keeping the backup inactive until the player swaps", () => {
  const { session } = setup();
  offerItem(session, "cinder", "weapon-one");
  offerItem(session, "hammer", "weapon-two");

  assert.deepEqual(session.world.hero.items, ["cinder", "hammer"]);
  assert.deepEqual(session.world.hero.equipment, { weapon: "cinder" });
  assert.deepEqual(activeItems(session.world.hero), ["cinder"]);
  assert.equal(session.canEquip, true);
  assert.equal(session.equipItem("hammer"), true);
  assert.deepEqual(session.world.hero.equipment, { weapon: "hammer" });
  assert.deepEqual(activeItems(session.world.hero), ["hammer"]);
  assert.equal(session.world.hero.items.includes("cinder"), true);
  session.dispose();
});

test("equipped loadout survives saving and restoring a run", () => {
  const { session, store } = setup();
  offerItem(session, "cinder", "weapon-one");
  offerItem(session, "hammer", "weapon-two");
  assert.equal(session.equipItem("hammer"), true);
  session.checkpoint();

  const restored = createSession({ store });
  restored.restore();
  assert.deepEqual(restored.world.hero.equipment, { weapon: "hammer" });
  assert.deepEqual(activeItems(restored.world.hero), ["hammer"]);
  assert.equal(restored.canEquip, true);
  restored.dispose();
  session.dispose();
});

test("loadout changes are rejected during combat", () => {
  const { session } = setup();
  offerItem(session, "cinder", "weapon-one");
  offerItem(session, "hammer", "weapon-two");
  const before = structuredClone(session.world.hero.equipment);
  const enemy = session.world.enemies.find(({ boss }) => !boss);
  assert.ok(enemy);
  enemy.x = session.world.hero.x + 1;
  enemy.z = session.world.hero.z;
  session.world.update(1 / 60, {});

  assert.equal(session.canEquip, false);
  assert.equal(session.equipItem("hammer"), false);
  assert.deepEqual(session.world.hero.equipment, before);
  session.dispose();
});

test("legacy saves without equipment keep all existing items active and can still use the API safely", () => {
  const { session, store } = setup();
  offerItem(session, "cinder", "weapon-one");
  offerItem(session, "hammer", "weapon-two");
  session.checkpoint();
  const save = store.load("roguelike:run");
  delete save.data.player.equipment;
  store.save("roguelike:run", save);

  session.restore();
  assert.equal(Object.hasOwn(session.world.hero, "equipment"), false);
  assert.deepEqual(activeItems(session.world.hero), ["cinder", "hammer"]);
  assert.equal(session.canEquip, false);
  assert.equal(session.equipItem("hammer"), false);
  assert.equal(Object.hasOwn(session.world.hero, "equipment"), false);
  session.dispose();
});

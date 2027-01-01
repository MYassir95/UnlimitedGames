import test from "node:test";
import assert from "node:assert/strict";
import { createSaveStore } from "../../template/src/core/save-store.js";
import { createSession } from "./session.mjs";
import { enemyKind } from "./attacks.mjs";
import { generateClassicZone, generateZone, worldAt } from "./zone.mjs";
import { STEP } from "./sim/world.mjs";
import { META_TREE } from "./data.mjs";
import { pathTo } from "./ui/tree-model.mjs";

function setup(expedition = false) {
  const store = createSaveStore({ storage: null });
  const session = createSession({ store });
  if (expedition) {
    session.meta.unlock("floor:3");
    session.selectMode("expedition");
  }
  session.start({ seed: "before", classId: "ranger" });
  return { session, store };
}

test("softened blows cost half the health, at once and in every later run, and change nothing that is earned", () => {
  const { session, store } = setup(), blow = () => {
    const { world } = session, before = world.hero.hp;
    world.hit({ targetId: "hero", attackerId: "enemy-1", attack: "slash", amount: 20 });
    world.update(STEP, {});
    return Math.round((before - world.hero.hp) * 10) / 10;
  };
  const { rewardMultiplier, enemyMultiplier } = session.world.stats;
  assert.equal(blow(), 20);
  session.soften(true);
  assert.equal(blow(), 10);
  assert.deepEqual([session.world.stats.rewardMultiplier, session.world.stats.enemyMultiplier], [rewardMultiplier, enemyMultiplier]);
  const later = createSession({ store });
  later.restore();
  assert.equal(later.world.data.softened, true);
  later.dispose();
  session.start({ seed: "again", classId: "ranger" });
  assert.equal(blow(), 10);
  session.soften(false);
  assert.equal(blow(), 20);
  session.dispose();
});

test("an explicit saved kind wins, missing kinds migrate once and what is in the air stays there", () => {
  const { session, store } = setup();
  const save = store.load("roguelike:run");
  delete save.data.player.focus;
  const { enemies, boss } = save.data.zone;
  for (const actor of [...enemies, boss]) assert.ok(actor.kind);
  enemies[0].kind = enemyKind(enemies[0]) === "husk" ? "cultist" : "husk";
  delete enemies[1].kind;
  delete boss.kind;
  enemies[1].waypoint = { x: 0, z: 0 };
  store.save("roguelike:run", save);
  session.restore();
  const { world } = session;
  assert.equal(world.hero.focus, 0);
  world.addFocus(37);
  world.statuses.apply("hero", { kind: "slow", duration: 10 });
  world.area({ team: "enemy", attackerId: boss.id, kind: "pulse", x: 8, z: 8, shape: { type: "circle", radius: 2 }, duration: 3 });
  assert.equal(world.enemies[0].kind, enemies[0].kind);
  assert.equal(world.enemies[1].kind, enemyKind(enemies[1]));
  assert.equal(world.zone.boss.kind, boss.id);
  assert.equal(store.load("roguelike:run").data.zone.enemies[1].kind, enemyKind(enemies[1]));
  world.shoot({ team: "hero", attackerId: "hero", kind: "ranger", x: 1, z: 2, dx: 1, dz: 0, speed: 5, range: 5, damage: 1 });
  world.update(STEP, { dodge: true });
  session.checkpoint();
  const copy = store.load("roguelike:run").data;
  assert.equal(copy.zone.enemies[1].waypoint, undefined);
  assert.deepEqual(copy, world.data);
  session.restore();
  assert.notEqual(session.world, world);
  assert.deepEqual(session.world.projectiles, world.projectiles);
  assert.equal(session.world.areas.length, 1);
  assert.equal(session.world.statuses.get("hero", "slow").remaining, world.statuses.get("hero", "slow").remaining);
  assert.equal(session.world.hero.focus, 37);
  assert.equal(session.world.dodge.cooldown, world.dodge.cooldown);
  assert.deepEqual(session.world.hero, copy.player);
});

test("leaving a fight mends no shield, readies no skill and ends no silence, but the next floor does", () => {
  const { session, store } = setup();
  session.start({ seed: "fight", classId: "warden" });
  const { world } = session, left = () => { const { shield, bonuses, skills, time } = session.world; return [shield.points, shield.broken, bonuses.shaken, Math.round((time - bonuses.struckAt) * 100) / 100, { ...skills.cooldowns }]; };
  assert.deepEqual(left(), [50, 0, false, Infinity, {}]);
  for (let i = 0; i < 30; i++) world.update(STEP, {});
  world.hit({ targetId: "hero", attackerId: "enemy-1", attack: "slash", amount: 5 });
  Object.assign(world.shield, { points: 12, broken: 1.5 });
  world.skills.cooldowns.skill1 = 3;
  session.checkpoint();
  const before = left();
  assert.equal(before[2], true);
  session.restore();
  assert.notEqual(session.world, world);
  assert.deepEqual(left(), before);
  const { floor, zone, hero } = session.world;
  Object.assign(zone, { bossDefeated: true, arenaLocked: false });
  zone.boss.hp = 0;
  Object.assign(hero, worldAt(floor.arena.center));
  session.nextFloor();
  assert.deepEqual([session.state.floor, ...left()], [2, 50, 0, false, Infinity, {}]);
});

test("layout 1 (including an absent version) and 2 regenerate their exact tiles and retain permanent progress", () => {
  for (const version of [undefined, 1, 2]) {
    const { session, store } = setup();
    const save = store.load("roguelike:run");
    delete save.data.mode;
    save.maxFloors = 2;
    const options = { floor: 1, seed: "before:floor:1", layoutVersion: version ?? 1 };
    const original = version === 2 ? generateZone(options) : generateClassicZone(options);
    if (version) save.data.zone.layoutVersion = version;
    else delete save.data.zone.layoutVersion;
    Object.assign(save.data.player, worldAt(original.entrance), { gold: 9 });
    store.save("roguelike:run", save);
    store.save("roguelike:meta", { currencies: { embers: 42 }, unlocks: ["meta:kindle", "floor:3"] });
    session.restore();
    assert.equal(session.world.floor.layoutVersion, version ?? 1);
    assert.deepEqual(session.world.floor.layers, original.layers);
    assert.equal(session.world.hero.gold, 9);
    assert.equal(session.meta.getCurrency("embers"), 42);
    assert.deepEqual(session.world.build.sources.meta.map(({ id }) => id), ["kindle"]);
    assert.equal(session.maxFloors, 3);
    assert.equal(session.state.data.mode, "legacy");
    assert.equal(session.state.maxFloors, 2);
  }
});

test("treasure, passive purchases, reset and death use the same headless session and save slots", () => {
  const { session, store } = setup(true);
  const { world } = session;
  Object.assign(world.hero, worldAt(world.floor.treasure));
  const [{ id, choices: [item] }] = session.offers();
  assert.equal(session.takeOffer(id, item.id), true);
  assert.deepEqual(session.offers(), []);
  assert.deepEqual(store.load("roguelike:run").data.player.items, [item.id]);
  const damage = world.stats.damage;
  world.hero.points = 1;
  const tree = session.runTree();
  tree.buy(tree.tree[0]);
  assert.ok(world.stats.damage > damage);
  assert.equal(world.hero.points, 0);
  tree.reset();
  assert.equal(world.stats.damage, damage);
  assert.equal(world.hero.points, 1);
  world.hit({ targetId: "hero", attackerId: "one", attack: "test", amount: 500 });
  for (let i = 0; i < 60; i++) session.update(STEP);
  assert.equal(session.state.status, "dead");
  assert.equal(store.load("roguelike:run").status, "dead");
  assert.equal(session.meta.getCurrency("embers"), 3);
  session.restore();
  assert.equal(session.active, false);
  assert.equal(session.meta.getCurrency("embers"), 3);
});

test("a run keeps the time it was played, over saves and floors, and an older save without one stays without", () => {
  const store = createSaveStore({ storage: null }), session = createSession({ store });
  session.start({ classId: "warden", seed: "time" });
  for (let i = 0; i < 90; i++) session.update(STEP);
  const near = (seconds) => assert.ok(Math.abs(session.state.data.elapsed - seconds) < 0.02, `${session.state.data.elapsed}`);
  near(1.5);
  session.checkpoint();
  session.restore();
  for (let i = 0; i < 30; i++) session.update(STEP);
  near(2);
  delete session.world.data.elapsed;
  session.update(STEP);
  assert.equal(session.state.data.elapsed, undefined);
});

test("the permanent web changes only between runs, and what lost its place comes back as embers once", () => {
  const { session, store } = setup(), node = (id) => META_TREE.find((entry) => entry.id === id);
  const embers = () => session.meta.getCurrency("embers"), owned = () => session.metaTree().owned;
  session.meta.restore({ unlocks: ["meta:kindle", "floor:3"], currencies: { embers: 6 } });
  session.metaTree().buy(node("counterstep"));
  assert.deepEqual(owned(), [], "not during a run");
  assert.equal(session.metaTree().available(node("counterstep")), false);
  session.checkpoint();
  session.restore();
  assert.ok(session.meta.isUnlocked("meta:kindle"), "the run under way keeps the tree it began with");
  session.abandon();
  assert.deepEqual([embers(), session.metaTree().returned], [8, 2]);
  assert.equal(session.meta.isUnlocked("meta:kindle"), false);
  const later = createSession({ store });
  later.restore();
  assert.deepEqual([later.meta.getCurrency("embers"), later.metaTree().returned], [8, 2], "said until something is bought");
  later.dispose();
  for (const id of ["counterstep", "duel-path-2", "duel-path-1"]) session.metaTree().buy(node(id));
  assert.deepEqual([owned(), embers(), session.metaTree().returned], [["counterstep", "duel-path-1"], 4, 0]);
  assert.deepEqual(session.metaTree().places, { used: 2, most: 40 });
  assert.deepEqual([session.metaTree().returnable(node("counterstep")), session.metaTree().returnable(node("duel-path-1"))], [false, true]);
  session.metaTree().giveBack(node("counterstep"));
  assert.equal(owned().length, 2);
  session.metaTree().giveBack(node("duel-path-1"));
  assert.deepEqual([owned(), embers()], [["counterstep"], 6]);
  session.start({ classId: "warden", seed: "web" });
  session.metaTree().reset();
  assert.deepEqual(owned(), ["counterstep"], "not during a run");
  session.abandon();
  session.metaTree().reset();
  assert.deepEqual([owned(), embers(), session.metaTree().whole], [[], 8, null]);
  assert.ok(session.meta.isUnlocked("floor:3"));
  session.dispose();
});

test("an abandoned run pays only for the floors behind it, and counts toward nothing", () => {
  const debts = pathTo(META_TREE, [], "old-debts").map(({ id }) => `meta:${id}`);
  for (const [floor, embers] of [[1, 0], [2, 6]]) {
    const { session, store } = setup();
    const outcomes = [];
    session.bus.on("vault:outcome", (outcome) => outcomes.push(outcome));
    session.meta.restore({ unlocks: debts, currencies: { embers: 0 } });
    session.start({ classId: "warden", seed: "abandon", floor });
    session.world.hero.gold = 100;
    assert.equal(session.homecoming, embers);
    assert.equal(session.abandon(), true);
    assert.equal(session.homecoming, 0);
    assert.equal(session.active, false);
    assert.deepEqual(outcomes, [{ victory: false, floor, abandoned: true }]);
    assert.equal(store.load("roguelike:run").status, "dead");
    assert.deepEqual(["embers", "falls", "stash"].map((name) => session.meta.getCurrency(name)), [embers, 0, 0]);
    assert.deepEqual(new Set(session.meta.serialize().unlocks), new Set(debts));
    assert.equal(session.abandon(), false);
  }
});

test("a finished run gives everything once, whatever write to the storage fails and however it is opened again", () => {
  const seed = "paid";
  for (const end of ["die", "win", "abandon"]) {
    const play = (writes) => {
      const saved = { text: null };
      let room = Infinity;
      const storage = { getItem: () => saved.text, setItem(_key, text) { if (--room < 0) throw new Error("full"); saved.text = text; } };
      const finish = (session) => {
        const { world } = session, { boss } = world.zone;
        if (end === "abandon") session.abandon();
        else if (end === "die") world.hit({ attackerId: boss.id, targetId: "hero", attack: "sweep", amount: 9999 });
        else {
          Object.assign(world.zone, { bossDefeated: true, arenaLocked: false });
          boss.hp = 0;
          Object.assign(world.hero, worldAt(world.floor.portal ?? world.floor.arena.center));
          session.nextFloor();
        }
        for (let i = 0; i < 60 * 6 && session.active; i++) session.update(STEP, {});
        return session.active;
      };
      const first = createSession({ store: createSaveStore({ storage }) });
      if (end === "die") {
        first.meta.unlock("floor:3");
        first.selectMode("expedition");
      }
      first.start({ classId: "warden", seed, floor: 3 });
      room = writes;
      assert.equal(finish(first), false, `${end} ends the run`);
      const used = writes - room;
      room = Infinity;
      const again = createSession({ store: createSaveStore({ storage }) });
      again.restore();
      const reopened = again.active;
      if (reopened) finish(again);
      again.saveMeta();
      return { used, reopened, kept: JSON.parse(saved.text).slots["roguelike:meta"] };
    };
    const whole = play(1e6), { currencies, unlocks } = whole.kept;
    assert.ok(currencies.embers > 0 && !whole.reopened, `${end} pays`);
    assert.equal(currencies.falls ?? 0, end === "die" ? 1 : 0);
    assert.equal(unlocks.includes("floor:3"), end !== "abandon");
    for (let writes = 0; writes < whole.used; writes++) assert.deepEqual(play(writes).kept, whole.kept, `${end}, after ${writes} of ${whole.used} writes`);
  }
});

test("Oath of Embers only rewards floors fought under it and closes when the guardian falls", () => {
  const { session } = setup();
  session.start({ classId: "warden", seed: "late-oath", floor: 2 });
  const { hero, zone } = session.world;
  zone.offers.push({ id: "shrine", kind: "event", x: hero.x, z: hero.z,
    choices: ["oath:ember", "oath:road"].map((id) => ({ id, price: 0, taken: false })) });
  zone.bossDefeated = true;
  assert.equal(session.takeOffer("shrine", "oath:ember"), false);
  assert.deepEqual(session.offers().find(({ id }) => id === "shrine").choices.map(({ id }) => id), ["oath:road"]);
  zone.bossDefeated = false;
  assert.equal(session.homecoming, 6);
  assert.equal(session.takeOffer("shrine", "oath:ember"), true);
  assert.equal(session.homecoming, 6);
  session.restore();
  assert.equal(session.homecoming, 6);
  session.world.zone.bossDefeated = true;
  assert.equal(session.homecoming, 10);
  delete session.world.data.beforeOath;
  assert.equal(session.homecoming, 13, "an older save keeps its original bonus");
  session.dispose();
});

test("the three campaign guardians unlock expeditions and the selected mode survives a restart", () => {
  const store = createSaveStore({ storage: null });
  const session = createSession({ store });
  assert.equal(session.mode, "campaign");
  assert.equal(session.expeditionsUnlocked, false);
  assert.equal(session.selectMode("expedition"), false);
  session.start();
  assert.equal(session.state.maxFloors, 3);
  for (const [index, boss] of ["gatekeeper", "hollow-king", "vault-heart"].entries()) {
    assert.equal(session.state.floor, index + 1);
    assert.equal(session.state.data.mode, "campaign");
    assert.equal(session.expeditionsUnlocked, false);
    const { world } = session;
    assert.equal(world.floor.layoutVersion, 5);
    assert.equal(world.zone.boss.id, boss);
    Object.assign(world.hero, worldAt(world.floor.arena.center));
    session.update(STEP);
    world.hit({ attackerId: "hero", targetId: boss, amount: 1e6 });
    assert.equal(world.zone.bossDefeated, true);
    session.nextFloor();
  }
  assert.equal(session.state.status, "victory");
  assert.equal(session.expeditionsUnlocked, true);
  assert.equal(session.selectMode("expedition"), true);
  session.dispose();

  const later = createSession({ store });
  later.restore();
  assert.equal(later.mode, "expedition");
  later.start();
  assert.equal(later.state.data.mode, "expedition");
  assert.equal(later.state.maxFloors, 3);
  later.restore();
  assert.equal(later.state.data.mode, "expedition");
  later.abandon();
  assert.equal(later.selectMode("campaign"), true);
  later.start();
  assert.equal(later.state.data.mode, "campaign");
  later.dispose();
});

test("an existing third-floor unlock grants expeditions without replaying the campaign", () => {
  const store = createSaveStore({ storage: null });
  store.save("roguelike:meta", { currencies: { embers: 17 }, unlocks: ["floor:3"] });
  const session = createSession({ store });
  session.restore();
  assert.equal(session.expeditionsUnlocked, true);
  assert.equal(session.selectMode("expedition"), true);
  session.start();
  assert.equal(session.state.data.mode, "expedition");
  assert.equal(session.meta.getCurrency("embers"), 17);
  session.dispose();
});

test("the campaign route repeats across runs and reloads while explicit seeds retain their own layouts", () => {
  const session = createSession();
  session.start();
  const first = session.world.floor.layers;
  session.restore();
  assert.deepEqual(session.world.floor.layers, first);
  session.abandon();
  session.start();
  assert.deepEqual(session.world.floor.layers, first);
  session.abandon();
  session.start({ seed: "route-check", fixedRoute: true });
  assert.equal(session.state.seed, "route-check");
  assert.deepEqual(session.world.floor.layers, first);
  session.abandon();
  session.start({ seed: "route-check" });
  assert.deepEqual(session.world.floor.layers, generateZone({ seed: "route-check:floor:1", floor: 1 }).layers);
  session.dispose();
});

test("the expanded Gate stays with new campaigns and never replaces an existing floor", () => {
  const store = createSaveStore({ storage: null });
  const session = createSession({ store });
  session.start();
  const gate = session.world.floor;
  assert.equal(gate.layoutVersion, 5);
  session.restore();
  assert.deepEqual(session.world.floor.layers, gate.layers);
  assert.deepEqual(session.world.floor.events, gate.events);
  session.abandon();

  // Recreate a pre-expansion campaign with its original fixed seed and save marker.
  session.start({ seed: "campaign-v1" });
  assert.equal(session.world.floor.layoutVersion, 4);
  const old = store.load("roguelike:run");
  old.data.route = "campaign-v1";
  store.save("roguelike:run", old);
  session.restore();
  assert.equal(session.world.floor.layoutVersion, 4);
  assert.deepEqual(session.world.floor.layers, generateZone({ seed: "campaign-v1:floor:1", floor: 1 }).layers);
  session.abandon();
  session.meta.unlock("floor:3");
  session.selectMode("expedition");
  session.start();
  assert.equal(session.world.floor.layoutVersion, 4);
  session.dispose();
});

test("the optional Gate ambush survives a reload without starting twice", () => {
  const session = createSession();
  session.start();
  const chest = session.world.floor.events.find(event => event.kind === "ambush");
  Object.assign(session.world.hero, worldAt(chest.cell));
  session.update(STEP, {});
  assert.equal(session.sealed.id, chest.id);
  assert.ok(session.breakSeal(chest.id));
  session.update(STEP, {});
  session.checkpoint();
  session.restore();
  assert.equal(session.world.zone.eventStates[chest.id], "active");
  assert.ok(session.world.zone.enemies.some(enemy => enemy.event === chest.id));
  assert.equal(session.breakSeal(chest.id), false);
  session.dispose();
});

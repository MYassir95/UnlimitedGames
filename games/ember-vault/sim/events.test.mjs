import assert from "node:assert/strict";
import test from "node:test";
import { createSaveStore } from "../../../template/src/core/save-store.js";
import { CLASSES, ITEMS, OATHS } from "../data.mjs";
import { describe } from "../describe.mjs";
import { createSession } from "../session.mjs";
import { blocked, cellAt, worldAt } from "../zone.mjs";
import { STEP } from "./world.mjs";

/** A session on the first seed whose floor holds this event, or the treasure or shop that every floor has. */
function at(kind, { classId = "warden", floor = 1, store = createSaveStore({ storage: null }) } = {}) {
  for (let n = 0; ; n++) {
    const session = createSession({ store });
    session.start({ classId, floor, seed: `event-${n}` });
    const { events, [kind]: cell } = session.world.floor, event = cell ? { id: kind, kind, cell } : events.find((entry) => entry.kind === kind);
    if (event) return { session, store, event, place: worldAt(event.cell) };
  }
}
const goTo = ({ world }, { x, z }) => Object.assign(world.hero, { x, z });
/** Beside a chest or a shrine, on the side the camera looks from. */
const beside = ({ x, z }) => ({ x, z: z - 1.9 });
const pass = (session, seconds) => { for (let i = 0; i < seconds / STEP; i++) { session.world.hero.hp = session.world.stats.health; session.update(STEP); } };
/** One step of the game itself. A killing blow holds it for a moment first. */
const step = (session) => { for (let i = 0; i < 60; i++) if (session.update(STEP) !== "held") return; };
const guards = ({ world }, { id }) => world.zone.enemies.filter((enemy) => enemy.event === id);
const slay = ({ world }, enemy) => world.hit({ attackerId: "hero", targetId: enemy.id, amount: 1e6 });
const heard = ({ bus }, ...types) => {
  const log = [];
  for (const type of types) bus.on(type, (event) => log.push({ type, ...event }));
  return log;
};

test("a sealed chest waits to be opened, and is guarded by waves that rise from open ground around it", () => {
  for (const floor of [1, 2, 3]) {
    const { session, event, place } = at("ambush", { floor }), log = heard(session, "vault:event:start", "vault:event:wave", "vault:event:end", "vault:enemy:join");
    goTo(session, beside(place));
    pass(session, 1);
    assert.equal(session.sealed.id, event.id);
    assert.deepEqual(log, [], "nothing happens to someone who only walks by");
    assert.equal(session.breakSeal("elsewhere"), false);
    assert.equal(session.breakSeal(event.id), true);
    assert.equal(session.breakSeal(event.id), false);
    assert.equal(session.sealed, null);
    const waves = floor === 1 ? 2 : 3;
    for (let wave = 0; wave < waves; wave++) {
      step(session);
      const up = guards(session, event).filter((enemy) => enemy.wave === wave);
      assert.ok(up.length >= 3 && up.length <= 5, `${up.length} in wave ${wave + 1}`);
      if (wave === 1) assert.ok(up.some((enemy) => enemy.kind === ["archer", "acolyte", "bearer"][floor - 1]));
      for (const enemy of up) {
        const cell = cellAt(enemy.x, enemy.z);
        assert.ok(!blocked(session.world.floor, cell.x, cell.y));
        assert.ok(!session.world.hazards.under(enemy));
        assert.ok(Math.hypot(enemy.x - place.x, enemy.z - place.z) >= 3 && Math.hypot(enemy.x - session.world.hero.x, enemy.z - session.world.hero.z) >= 3, "never on top of the hero or the chest");
        assert.ok(enemy.rise > 0);
      }
      assert.equal(up.some(({ elite }) => elite), floor > 1 && wave === waves - 1);
      const [last, ...rest] = up;
      for (const enemy of rest) slay(session, enemy);
      if (wave === waves - 1) { step(session); assert.equal(session.world.zone.eventStates[event.id], "active"); }
      else step(session);
      slay(session, last);
    }
    step(session);
    assert.equal(session.world.zone.eventStates[event.id], "used");
    assert.deepEqual(log.filter(({ type }) => type === "vault:event:wave").map(({ wave, of }) => [wave, of]), Array.from({ length: waves }, (_, i) => [i + 1, waves]));
    assert.equal(log.at(-1).type, "vault:event:end");
    const reward = session.world.zone.offers.find(({ id }) => id === `reward:${event.id}`);
    assert.deepEqual([reward.x, reward.z, reward.choices.length], [place.x, place.z, 3]);
    assert.equal(session.world.zone.offers.filter(({ kind }) => kind === "elite").length, 0, "its elite guards the chest and nothing else");
    step(session);
    const [offer] = session.offers();
    assert.deepEqual([offer.kind, offer.title, offer.mode], ["event", "The sealed chest", "pick"]);
    assert.equal(session.takeOffer(offer.id, offer.choices[0].id), true);
  }
});

test("guards cannot act while they climb out, and can be struck", () => {
  const { session, event, place } = at("ambush");
  goTo(session, beside(place));
  session.breakSeal(event.id);
  step(session);
  const [enemy] = guards(session, event), { x, z, hp } = enemy;
  pass(session, 0.5);
  assert.deepEqual([enemy.x, enemy.z], [x, z]);
  assert.ok(!session.world.enemyAttacks.has(enemy.id));
  session.world.hit({ attackerId: "hero", targetId: enemy.id, amount: 5 });
  assert.ok(enemy.hp < hp);
  pass(session, 1.5);
  assert.equal(enemy.rise, 0);
  assert.notDeepEqual([enemy.x, enemy.z], [x, z]);
});

test("an ambush goes on where it was saved, and pays only once", () => {
  const { session, store, event, place } = at("ambush");
  goTo(session, beside(place));
  session.breakSeal(event.id);
  step(session);
  const [first] = guards(session, event);
  slay(session, first);
  session.checkpoint();
  const again = createSession({ store });
  again.restore();
  assert.equal(again.world.zone.eventStates[event.id], "active");
  assert.deepEqual(guards(again, event).map(({ id, hp }) => [id, hp > 0]), guards(session, event).map(({ id, hp }) => [id, hp > 0]));
  for (let i = 0; i < 4; i++) {
    for (const enemy of guards(again, event)) if (enemy.hp > 0) slay(again, enemy);
    step(again);
  }
  assert.equal(again.world.zone.eventStates[event.id], "used");
  const rewards = () => again.world.zone.offers.filter(({ id }) => id === `reward:${event.id}`).length;
  assert.equal(rewards(), 1);
  again.checkpoint();
  again.restore();
  step(again);
  assert.equal(rewards(), 1);
});

test("a champion sleeps until the hero comes near or strikes it, and guards something rare", () => {
  for (const floor of [1, 2, 3]) for (const strike of [false, true]) {
    const { session, event, place } = at("champion", { floor }), log = heard(session, "vault:event:start", "vault:event:end");
    const [champion] = guards(session, event);
    assert.ok(champion.name && champion.champion && champion.asleep);
    assert.equal(champion.affix, ["swift", "warded", "leeching"][floor - 1]);
    assert.ok(champion.name.toLowerCase().includes(champion.affix));
    assert.ok(champion.maxHp > session.world.zone.enemies[0].maxHp * 5 && champion.maxHp < session.world.zone.boss.maxHp / 2);
    const [far] = [[10, 0], [-10, 0], [0, 10], [0, -10]].map(([x, z]) => ({ x: place.x + x, z: place.z + z }));
    goTo(session, far);
    pass(session, 0.5);
    assert.ok(champion.asleep);
    assert.equal(session.world.events.champion, null);
    if (strike) session.world.hit({ attackerId: "hero", targetId: champion.id, amount: 1 });
    else goTo(session, { x: place.x + 1, z: place.z });
    step(session);
    assert.ok(!champion.asleep);
    assert.equal(session.world.events.champion, champion);
    slay(session, champion);
    step(session);
    assert.deepEqual(log.map(({ type, kind }) => [type, kind]), [["vault:event:start", "champion"], ["vault:event:end", "champion"]]);
    assert.equal(session.world.events.champion, null);
    const { choices } = session.world.zone.offers.find(({ id }) => id === `reward:${event.id}`);
    assert.equal(ITEMS.find(({ id }) => id === choices[0].id).rarity, "rare");
  }
});

test("a shrine holds three oaths. One can be sworn, with its boon and its price, and it lasts for the run", () => {
  const { session, store, event, place } = at("shrine"), log = heard(session, "vault:oath", "vault:item", "vault:event:end");
  assert.deepEqual(session.offers(), []);
  goTo(session, beside(place));
  const [shrine] = session.offers();
  assert.deepEqual([shrine.mode, shrine.kind, shrine.choices.length], ["swear", "event", 3]);
  for (const { entry, price } of shrine.choices) assert.ok(OATHS.includes(entry) && price === 0);
  // The same three every time, but this test needs one that changes a number.
  session.world.zone.offers.find(({ id }) => id === event.id).choices = ["oath:road", "oath:glass"].map((id) => ({ id, price: 0, taken: false }));
  const { speed, health } = session.world.stats;
  assert.equal(session.takeOffer(event.id, "oath:road"), true);
  assert.deepEqual([session.world.stats.speed, session.world.stats.health], [speed + 0.6, Math.round(health * 0.8)]);
  assert.ok(session.world.hero.hp <= session.world.stats.health);
  assert.deepEqual(session.world.hero.items, []);
  assert.deepEqual(session.offers(), []);
  assert.equal(session.world.zone.eventStates[event.id], "used");
  assert.deepEqual(log.map(({ type }) => type), ["vault:event:end", "vault:oath"]);
  const again = createSession({ store });
  again.restore();
  assert.deepEqual(again.world.hero.oaths, ["oath:road"]);
  assert.equal(again.world.stats.speed, speed + 0.6);
  assert.deepEqual(again.offers(), []);
});

test("an oath's one-time part happens once: points, for less health from then on", () => {
  const { session, event, place } = at("shrine");
  session.world.zone.offers.find(({ id }) => id === event.id).choices = [{ id: "oath:flesh", price: 0, taken: false }];
  goTo(session, beside(place));
  const { health } = session.world.stats, sworn = () => [session.world.hero.points, session.world.hero.hp, session.world.stats.health];
  session.takeOffer(event.id, "oath:flesh");
  assert.deepEqual(sworn(), [2, health * 0.8, health * 0.8]);
  session.restore();
  assert.deepEqual(sworn(), [2, health * 0.8, health * 0.8]);
});

test("every oath says what it gives and what it costs, and a shrine never repeats one already sworn", () => {
  for (const oath of OATHS) {
    const { name, kind, lines, price } = describe(oath);
    assert.deepEqual([name, kind], [oath.name, "oath"]);
    assert.ok(lines.length && price.length, oath.id);
    for (const line of [...lines, ...price]) assert.match(line, /^[A-Z+−].*\.$/, line);
  }
  for (const { id: classId } of CLASSES) {
    const { session } = at("champion", { classId });
    // The other two events of the run come on the next floor.
    session.world.hero.oaths = OATHS.slice(0, 4).map(({ id }) => id);
    Object.assign(session.world.zone, { bossDefeated: true });
    session.world.zone.boss.hp = 0;
    goTo(session, worldAt(session.world.floor.arena.center));
    session.nextFloor();
    const shrine = session.world.zone.offers.find(({ event }) => event);
    if (shrine) assert.ok(shrine.choices.length === 3 && shrine.choices.every(({ id }) => !session.world.hero.oaths.includes(id)));
  }
});

test("a zone saved before events had rules gets them when it is opened, and older layouts have none", () => {
  const { session, store, event } = at("champion");
  const run = store.load("roguelike:run");
  delete run.data.zone.eventStates;
  delete run.data.player.oaths;
  run.data.zone.enemies = run.data.zone.enemies.filter((enemy) => !enemy.event);
  store.save("roguelike:run", run);
  session.restore();
  assert.equal(guards(session, event).length, 1);
  assert.deepEqual(session.world.zone.eventStates, {});
});

test("nobody walks through a chest, a shrine or the merchant's stall, and enemies find their way round them", () => {
  for (const kind of ["ambush", "shrine", "treasure", "shop"]) {
    const { session, place } = at(kind, { floor: 2 }), { world } = session;
    goTo(session, { x: place.x - 2, z: place.z });
    for (let i = 0; i < 90; i++) world.update(STEP, { x: 1, z: 0 });
    assert.ok(world.hero.x < place.x - 1.1, `${world.hero.x - place.x}`);
    // Straight across from each other, with the thing between them.
    const chaser = { id: "chaser", kind: "husk", x: place.x + 2, z: place.z, hp: 50, maxHp: 50, damage: 0, speed: 2.4, xp: 0, timer: 99, elite: false };
    world.join(chaser);
    for (let i = 0; i < 360; i++) world.update(STEP);
    assert.ok(Math.hypot(chaser.x - world.hero.x, chaser.z - world.hero.z) < 1.4, `${chaser.x - place.x}, ${chaser.z - place.z}`);
  }
});

/** A trial that has been accepted, with the hero beside it. Its first enemies are up after one step. */
function accepted(kind, options) {
  const found = at(kind, options), { session, event, place } = found;
  goTo(session, kind === "ring" ? place : beside(place));
  const { title, note } = session.sealed;
  assert.ok(title && note, "the terms are there before anything is accepted");
  assert.equal(session.world.zone.eventStates[event.id], undefined);
  assert.equal(session.breakSeal(event.id), true);
  step(session);
  return { ...found, stateOf: (one = session) => one.world.zone.eventStates[event.id], prize: (one = session) => one.world.zone.offers.find(({ id }) => id === `reward:${event.id}`) };
}
const floorOf = { ring: 2, vigil: 2, bell: 1 };
const blow = ({ world }) => world.hit({ attackerId: "hazard", targetId: "hero", amount: 1 });
/** Time in which nobody strikes or falls, wherever the hero stands. */
const wait = (session, seconds, each = () => {}) => { for (let i = 0; i < seconds / STEP; i++) { each(); for (const enemy of session.world.zone.enemies) enemy.rise = 1; session.world.hero.hp = session.world.stats.health; step(session); } };

test("an unbroken ring pays for two waves without a blow, and nothing after one", () => {
  for (const struck of [false, true]) {
    const { session, event, stateOf, prize } = accepted("ring", { floor: floorOf.ring }), log = heard(session, "vault:event:end");
    for (const enemy of guards(session, event)) slay(session, enemy);
    step(session);
    assert.equal(session.world.events.trial.wave, 2);
    const second = guards(session, event).filter(({ hp }) => hp > 0);
    assert.ok(second.length >= 3 && second.every(({ elite }) => !elite));
    if (struck) blow(session);
    step(session);
    assert.equal(stateOf(), struck ? "used" : "active");
    assert.ok(second.every(({ hp }) => hp > 0), "whoever it called stays to fight");
    for (const enemy of second) slay(session, enemy);
    step(session);
    assert.equal(stateOf(), "used");
    assert.equal(Boolean(prize()), !struck);
    if (!struck) assert.ok(prize().choices.some(({ id }) => ITEMS.find((item) => item.id === id)?.rarity !== "common"));
    assert.equal(log.length, 1);
    assert.equal(session.world.events.trial, null);
    assert.equal(session.sealed, null, "there is no second try");
  }
});

test("a vigil lasts as long as its light, which burns down without the hero and recovers with them", () => {
  const { session, place, event, stateOf, prize } = accepted("vigil", { floor: floorOf.vigil }), near = beside(place), far = { x: place.x, z: place.z - 5 };
  const stay = (point) => () => goTo(session, point);
  wait(session, 5, stay(near));
  const { share } = session.world.events.trial;
  assert.ok(Math.abs(share - 0.25) < 0.02);
  wait(session, 2, stay(far));
  assert.equal(session.world.events.trial.failing, true);
  assert.ok(Math.abs(session.world.events.trial.share - share) < 0.01, "time outside does not count");
  wait(session, 2.5, stay(near));
  wait(session, 2.5, stay(far));
  assert.equal(stateOf(), "active", "the light had recovered");
  wait(session, 13.5, stay(near));
  assert.equal(stateOf(), "used");
  assert.ok(prize() && Math.hypot(prize().x - place.x, prize().z - place.z) > 1, "the prize lies beside the brazier");
  assert.ok(guards(session, event).length >= 3);

  const other = accepted("vigil", { floor: floorOf.vigil });
  wait(other.session, 3.2, () => goTo(other.session, far));
  assert.equal(other.stateOf(), "used");
  assert.equal(other.prize(), undefined);
});

test("every blow in a vigil dims its light: one can be made good, two in a row cannot", () => {
  for (const pause of [2.5, 0.2]) {
    const { session, place, stateOf, prize } = accepted("vigil", { floor: floorOf.vigil });
    const safe = () => goTo(session, beside(place));
    wait(session, 1, safe);
    blow(session);
    wait(session, pause, safe);
    assert.equal(stateOf(), "active");
    blow(session);
    wait(session, 0.1, safe);
    assert.equal(stateOf(), pause > 1 ? "active" : "used");
    assert.equal(prize(), undefined);
  }
});

test("a vigil never runs out of enemies, and none of its waves share a name", () => {
  const { session, place, event } = accepted("vigil", { floor: floorOf.vigil });
  wait(session, 16, () => { goTo(session, beside(place)); for (const enemy of guards(session, event)) if (enemy.hp > 0) slay(session, enemy); });
  const all = guards(session, event).map(({ id }) => id);
  assert.ok(all.length >= 9 && all.length <= 16, `${all.length} enemies`);
  assert.equal(new Set(all).size, all.length);
});

test("a tolled bell gives the next pack a leader, and the reward lies where it falls", () => {
  const { session, event, stateOf, prize } = accepted("bell", { floor: floorOf.bell }), { world } = session, [leader, ...more] = guards(session, event);
  assert.equal(more.length, 0);
  assert.equal(world.events.bellLeader, leader);
  assert.ok(leader.elite && leader.affix && !world.hazards.under(leader));
  assert.ok(world.zone.enemies.some(({ id, x, z }) => id.startsWith("pack-") && Math.hypot(x - leader.x, z - leader.z) < 9));
  assert.ok(world.zone.enemies.every((enemy) => enemy === leader || Math.hypot(enemy.x - leader.x, enemy.z - leader.z) > 1.8));
  blow(session);
  wait(session, 1);
  assert.equal(stateOf(), "active");
  const { x, z } = leader;
  slay(session, leader);
  step(session);
  assert.equal(stateOf(), "used");
  assert.equal(world.events.bellLeader, null);
  assert.ok(Math.hypot(prize().x - x, prize().z - z) < 1);
  assert.equal(world.zone.offers.filter(({ kind }) => kind === "elite").length, 0);
});

test("a bell that nobody is left to hear says so, and calls up its own pack", () => {
  const { session, event, place } = at("bell", { floor: floorOf.bell });
  goTo(session, beside(place));
  const { note } = session.sealed;
  for (const enemy of session.world.zone.enemies) slay(session, enemy);
  goTo(session, beside(place));
  assert.notEqual(session.sealed.note, note);
  session.breakSeal(event.id);
  step(session);
  assert.equal(guards(session, event).length, 4);
  assert.equal(guards(session, event).filter(({ elite }) => elite).length, 1);
});

test("every trial goes on where it was saved, also in a damaged save", () => {
  for (const kind of ["ring", "vigil", "bell"]) {
    const { session, store, event, place, prize } = accepted(kind, { floor: floorOf[kind] });
    if (kind === "vigil") wait(session, 4, () => goTo(session, beside(place)));
    session.checkpoint();
    const again = createSession({ store });
    again.restore();
    assert.equal(again.world.zone.eventStates[event.id], "active");
    assert.deepEqual(again.world.zone.trials, session.world.zone.trials);
    assert.deepEqual(guards(again, event).map(({ id }) => id), guards(session, event).map(({ id }) => id));
    if (kind === "ring") { blow(again); step(again); assert.equal(prize(again), undefined); }
    if (kind === "vigil") { wait(again, 16.2, () => goTo(again, beside(place))); assert.ok(prize(again)); }
    if (kind === "bell") { slay(again, guards(again, event)[0]); step(again); assert.ok(prize(again)); }

    const hurt = createSession({ store });
    session.checkpoint();
    hurt.restore();
    hurt.world.zone.trials = {};
    hurt.world.zone.trials[event.id] = { kept: null };
    goTo(hurt, beside(place));
    step(hurt);
    assert.equal(hurt.world.zone.eventStates[event.id], "active");
  }
});

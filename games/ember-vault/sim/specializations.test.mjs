import test from "node:test";
import assert from "node:assert/strict";
import { CLASSES } from "../data.mjs";
import { runTreeFor } from "../rules.mjs";
import { buildFor } from "./build.mjs";
import { play, record, room } from "./fixtures.mjs";
import { STEP } from "./world.mjs";

const meta = { isUnlocked: () => false };
const keystones = {
  warden: ["warden-bastion", "warden-vanguard"],
  arcanist: ["arcanist-pyre", "arcanist-riftweaver"],
  ranger: ["ranger-stalker", "ranger-trapper"],
};

for (const hero of CLASSES) {
  const [legacy, alternate] = keystones[hero.id];
  test(`${hero.name} offers the selected keystone and grants the selected bonus`, () => {
    for (const [subclass, ids, effects] of [
      [undefined, [], undefined],
      [false, [], undefined],
      [true, [legacy], hero.subclassBonus],
      ["alternate", [alternate], hero.alternate.effects],
    ]) {
      const tree = runTreeFor(hero.id, subclass);
      assert.deepEqual(tree.filter((node) => node.subclass).map(({ id }) => id), ids);
      const build = buildFor({ classId: hero.id, subclass, player: { items: [], nodes: [] } }, meta);
      assert.deepEqual(build.sources.subclass.map((entry) => entry.effects), effects ? [effects] : []);
      for (const [stat, bonus] of Object.entries(effects ?? {})) {
        assert.equal(build.stats[stat], hero[stat] + bonus);
      }
    }
  });
}

function specialized(classId) {
  const world = room({ classId, behaviours: { chase() {} } });
  world.data.subclass = "alternate";
  world.data.player.nodes = [keystones[classId][1]];
  world.setBuild(buildFor(world.data, meta));
  world.addFocus(100);
  return world;
}

test("Vanguard extends Shield Bash and prepares a hit when it ends", () => {
  const world = specialized("warden"), events = record(world, "prepared");
  world.update(STEP, { skill: "skill1", cursor: { x: 8, z: 15 } });
  play(world, 40);
  assert.ok(world.hero.z > 12);
  assert.deepEqual(events.map(({ source, damage }) => [source, damage]), [["warden-vanguard", 0.5]]);
});

test("Riftweaver draws an enemy toward the orb and roots it when lit", () => {
  const world = specialized("arcanist"), [foe] = world.enemies;
  const bursts = record(world, "area:burst");
  Object.assign(foe, { x: 9.5, z: 11.5 });
  world.update(STEP, { skill: "skill1", cursor: { x: 8, z: 11.5 } });
  play(world, 50);
  assert.ok(foe.x < 9);
  assert.ok(!world.statuses.get(foe.id, "root"));
  Object.assign(foe, { x: 9.8, z: 11.5 });
  world.update(STEP, { attackPressed: true, cursor: { x: 8, z: 12 } });
  play(world, 35, { cursor: { x: 8, z: 12 } });
  assert.ok(bursts.some(({ lit }) => lit));
  assert.ok(world.statuses.get(foe.id, "root"));
});

test("Trapper leaves a delayed root at the start of the dodge", () => {
  const world = specialized("ranger"), [foe] = world.enemies;
  Object.assign(foe, { x: 8, z: 9 });
  world.update(STEP, { dodge: true, cursor: { x: 8, z: 6 } });
  assert.ok(!world.statuses.get(foe.id, "root"));
  const trap = world.areas.find(({ kind }) => kind === "shade");
  assert.deepEqual([trap.x, trap.z], [8, 8]);
  play(world, 40);
  assert.ok(foe.hp < 100);
  assert.ok(world.statuses.get(foe.id, "root"));
});

function innate(classId, subclass) {
  const world = room({ classId });
  world.data.subclass = subclass;
  world.setBuild(buildFor(world.data, meta));
  return world;
}

test("Bastion counters grant a ward without a keystone, while Vanguard needs a connected bash", () => {
  const guard = innate("warden", true), assault = innate("warden", "alternate");
  const raised = record(guard, "ward:raised");
  guard.bus.emit("vault:shield:counter", { targetId: "one" });
  assert.equal(raised[0].amount, guard.stats.health * 0.06);
  assert.equal(raised[0].duration, 4);
  assault.bus.emit("vault:area:ended", { kind: "shield-bash", contacts: 0 });
  assert.equal(assault.statuses.speed("hero"), 1);
  assault.bus.emit("vault:area:ended", { kind: "shield-bash", contacts: 1 });
  assert.equal(assault.statuses.speed("hero"), 1.2);
});

test("Pyre needs an ignited orb and Riftweaver rewards one evade per roll", () => {
  const fire = innate("arcanist", true), blink = innate("arcanist", "alternate");
  const burst = lit => fire.bus.emit("vault:area:burst", { x: 8, z: 12, lit });
  burst(false);
  assert.ok(!fire.statuses.get("one", "burn"));
  burst(true);
  assert.ok(fire.statuses.get("one", "burn"));
  const before = blink.hero.focus;
  for (let i = 0; i < 2; i++) blink.bus.emit("vault:dodge:evade", { attackerId: "one" });
  assert.equal(blink.hero.focus, before + 8);
});

test("Stalker marks only a timely answer and Trapper cannot stack simultaneous pin refunds", () => {
  for (const delay of [1, 3]) {
    const hunt = innate("ranger", true);
    hunt.bus.emit("vault:dodge:evade", { attackerId: "one" });
    hunt.time += delay;
    hunt.hit({ attackerId: "hero", targetId: "one", amount: 1 });
    assert.equal(Boolean(hunt.statuses.get("one", "mark")), delay === 1);
  }
  const trap = innate("ranger", "alternate");
  trap.skills.cooldowns.skill1 = 4;
  for (const crash of [true, false, false]) trap.bus.emit("vault:pinned", { id: "one", crash });
  assert.equal(trap.skills.cooldowns.skill1, 3);
});

test("innate effects leave stronger existing marks, burns and haste intact", () => {
  const hunt = innate("ranger", true), fire = innate("arcanist", true), rush = innate("warden", "alternate");
  hunt.statuses.apply("one", { kind: "mark", factor: 1.35, duration: 3 });
  hunt.bus.emit("vault:dodge:evade", { attackerId: "one" });
  hunt.hit({ attackerId: "hero", targetId: "one", amount: 1 });
  assert.equal(hunt.statuses.incoming("one"), 1.35);
  fire.statuses.apply("one", { kind: "burn", damage: 10, duration: 3 });
  fire.bus.emit("vault:area:burst", { x: 8, z: 12, lit: true });
  assert.equal(fire.statuses.get("one", "burn").damage, 10);
  rush.statuses.apply("hero", { kind: "haste", duration: 2, factor: 1.35 });
  rush.bus.emit("vault:area:ended", { kind: "shield-bash", contacts: 1 });
  assert.equal(rush.statuses.speed("hero"), 1.35);
});

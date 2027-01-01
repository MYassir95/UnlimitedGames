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

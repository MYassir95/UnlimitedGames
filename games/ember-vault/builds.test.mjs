import test from "node:test";
import assert from "node:assert/strict";
import { arena, isLegal, plain, search } from "./tools/builds.mjs";

test("builds equip one item per slot and keep unslotted items active", () => {
  const build = { ...plain("warden"), items: ["cinder", "ward", "heart", "mirror"] };
  assert.ok(isLegal(build, 1));
  assert.ok(!isLegal({ ...build, items: ["cinder", "hammer"] }, 1));
  assert.ok(!isLegal({ ...build, items: ["dagger", "ward"] }, 1));
  const world = arena(build, 1);
  assert.deepEqual(world.hero.equipment, { weapon: "cinder", offhand: "ward" });
  assert.deepEqual(world.hero.items, build.items);
  const conflict = arena({ ...build, items: [...build.items, "hammer"] }, 1);
  assert.deepEqual(conflict.stats, world.stats);
});

test("node legality follows the chosen subclass", () => {
  for (const [subclass, allowed] of [[false, null], [true, "warden-bastion"], ["alternate", "warden-vanguard"]]) {
    const build = { ...plain("warden"), subclass, nodes: ["force", "warden-guard"] };
    assert.ok(isLegal(build, 1));
    for (const node of ["warden-bastion", "warden-vanguard"]) {
      assert.equal(isLegal({ ...build, nodes: [...build.nodes, node] }, 1), node === allowed);
    }
    const { stats } = arena({ ...build, nodes: [] }, 1);
    assert.equal(stats.health, subclass === true ? 130 : 120);
    assert.equal(stats.damage, subclass === "alternate" ? 20 : 18);
  }
  assert.ok(!isLegal({ ...plain("warden"), nodes: ["force", "force"] }, 1));
});

test("search explores all subclass choices and preserves an explicit starting choice", () => {
  const rated = new Set();
  const best = search("warden", 1, {
    rounds: 100,
    rate(build) {
      assert.ok(isLegal(build, 1));
      rated.add(build.subclass);
      return Number(build.subclass === "alternate");
    },
  });
  assert.deepEqual(rated, new Set([true, "alternate", false]));
  assert.equal(best.build.subclass, "alternate");

  for (const subclass of [false, "alternate"]) {
    const from = { ...plain("warden"), subclass };
    search("warden", 1, {
      from,
      rounds: 100,
      rate(build) {
        assert.equal(build.subclass, subclass);
        assert.ok(isLegal(build, 1));
        return build.nodes.length + build.items.length;
      },
    });
  }
  assert.throws(() => search("warden", 1, {
    from: { ...plain("warden"), items: ["cinder", "hammer"] },
  }), RangeError);
});

test("acquisition requires setup from an earlier item or a passive", () => {
  const build = { ...plain("warden"), items: ["pitch"] };
  assert.ok(!isLegal(build, 1));
  assert.ok(isLegal({ ...build, items: ["pitch", "cinder"] }, 1));
  assert.ok(isLegal({ ...build, nodes: ["force", "fury", "kindling"] }, 1));
});

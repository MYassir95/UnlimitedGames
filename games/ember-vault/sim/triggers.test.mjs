import test from "node:test";
import assert from "node:assert/strict";
import { ITEMS, RELICS, RUN_TREE } from "../data.mjs";
import { createSession } from "../session.mjs";
import { room, play, record } from "./fixtures.mjs";
import { SKILLS } from "./skills.mjs";
import { STEP } from "./world.mjs";

test("owned items, passives and relics all feed the same live registry after restore and reset", (t) => {
  for (const [table, amount] of [[ITEMS, 1], [RUN_TREE, 2], [RELICS, 4]]) {
    table.push({ id: "fixture", triggers: [{ on: "dodge", do: "focus", amount }] });
    t.after(() => table.pop());
  }
  const session = createSession();
  session.start({ seed: "trigger" });
  const { data, hero } = session.world;
  data.relic = "fixture";
  hero.nodes.push("fixture");
  hero.items.push("fixture");
  session.checkpoint();
  session.restore();
  session.update(STEP, { dodge: true });
  assert.equal(session.world.hero.focus, 7);
  session.runTree().reset();
  play(session.world, 60);
  session.update(STEP, { dodge: true });
  assert.equal(session.world.hero.focus, 12);
});

test("actions see their source and event, low health crosses once and a triggered hit cannot recurse", () => {
  const fired = [];
  const actions = {
    observe(world, entry, event, source) { fired.push([entry.on, source.id, event.targetId]); },
    extra(world, entry, event) { world.hit({ attackerId: "hero", targetId: event.targetId, amount: 1 }); },
  };
  const skills = { ...SKILLS.warden, skill1: { id: "test", cost: 0, cooldown: 0, land() {} } };
  const world = room({ actions, skills });
  const triggers = ["hit", "kill", "lowHealth", "skill", "evade", "dodge", "stagger"].map((on) => ({ on, do: "observe" }));
  world.build.entries.push({ id: "source", triggers: [...triggers, { on: "hit", do: "extra" }] });
  world.update(STEP, { skill: "skill1" });
  world.statuses.apply("one", { kind: "stagger", duration: 1 });
  const hurt = { attackerId: "one", targetId: "hero", amount: 45 };
  world.hit(hurt);
  world.hit({ ...hurt, amount: 1 });
  play(world, 6);
  world.update(STEP, { dodge: true });
  world.hit(hurt);
  world.hit({ attackerId: "hero", targetId: "one", amount: 99 });
  assert.deepEqual(fired.map(([on]) => on), ["skill", "stagger", "lowHealth", "dodge", "evade", "hit", "hit", "kill"]);
  assert.deepEqual(fired.at(-1), ["kill", "source", "one"]);
});

test("trigger chances are seeded, cooldowns use unfrozen time, and actions apply statuses and healing", () => {
  const world = room();
  world.build.entries.push({ id: "test", triggers: [
    { on: "hit", do: "heal", amount: 2, cooldown: 0.1 },
    { on: "hit", do: "focus", amount: 99, chance: 0 },
    { on: "hit", do: "status", status: { kind: "root", duration: 1 } },
  ] });
  const hit = () => world.hit({ attackerId: "hero", targetId: "one", amount: 1 });
  hit();
  play(world, 7);
  hit();
  assert.equal(world.hero.hp, 82);
  play(world, 6);
  hit();
  assert.equal(world.hero.hp, 84);
  assert.equal(world.hero.focus, 0);
  assert.ok(world.statuses.get("one", "root"));
});

test("same seed and plain intents replay every action and roll without ambient randomness", () => {
  function replay(seed) {
    const world = room({ seed, classId: "arcanist" });
    world.build.entries.push({ id: "die", triggers: [{ on: "hit", do: "focus", amount: 1, chance: 0.5 }] });
    const trace = record(world, "impact", "attack:start", "projectile:move", "dodge:start", "enemy:death");
    const states = [];
    for (let i = 0; i < 240; i++) {
      world.update(STEP, { attack: true, aim: { x: 0, z: 1 }, move: { x: 0, z: i < 24 ? 1 : 0 }, dodge: i === 175 });
      states.push([world.hero.z, world.hero.hp, world.hero.focus, world.enemies[0].hp, world.rng.getState().state]);
    }
    assert.ok(trace.some((event) => event.event === "impact"));
    return { trace, states, data: world.data };
  }
  const saved = Math.random;
  try {
    Math.random = () => { throw new Error("Unseeded random roll"); };
    const first = replay("fixed");
    assert.deepEqual(first, replay("fixed"));
    assert.notDeepEqual(first.states, replay("other").states);
  } finally { Math.random = saved; }
});

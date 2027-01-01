import assert from "node:assert/strict";
import test from "node:test";
import { ITEMS, OATHS, RUN_TREE } from "../data.mjs";
import { createSession } from "../session.mjs";
import { buildWith } from "./entries.mjs";
import { bondsOf, momentsOf, statChanges } from "./moments.mjs";

const item = (id) => ITEMS.find((entry) => entry.id === id);
function run(items = [], nodes = []) {
  const session = createSession();
  session.start({ classId: "warden", seed: "moments" });
  const { world } = session, data = { ...world.data, player: { ...world.data.player, items, nodes, oaths: ["duel"].filter((id) => OATHS.some((oath) => oath.id === id)) } };
  delete world.data.player.equipment; // Exercise the full catalog together as a legacy build.
  world.data.player.items = items;
  world.data.player.nodes = nodes;
  return { session, data, build: buildWith(session, {}) };
}

test("the whole build is told by what sets it off, and nothing is left out or cut short", () => {
  const { build, data } = run(ITEMS.map(({ id }) => id), RUN_TREE.map(({ id }) => id)), moments = momentsOf(build, data);
  const names = new Set(moments.flatMap(({ parts }) => parts.map(({ name }) => name)));
  for (const { name } of [...ITEMS, ...RUN_TREE]) assert.ok(names.has(name), name);
  for (const { id, parts } of moments) for (const { text, name } of parts) {
    assert.match(text, /^[A-Z\d+−]/, `${name}: ${text}`);
    if (id === "always") assert.doesNotMatch(text, /^When /, `${name}: ${text}`);
  }
  assert.ok(moments.find(({ id }) => id === "evade").parts.some(({ name, text }) => name === item("candle").name && text.startsWith("You gain 10")));
  const under = (name) => moments.filter(({ parts }) => parts.some((part) => part.name === name)).map(({ id }) => id);
  assert.deepEqual(["aegis", "kiln", "piton", "pennon"].map((id) => under(item(id).name)[0]), ["evade", "lit", "pinned", "charge"]);
});

test("a choice says what it feeds, what feeds it and what it still lacks", () => {
  const bare = run(), burning = run(["cinder"]), hungry = run(["pitch"]);
  assert.deepEqual(bondsOf(RUN_TREE.find(({ id }) => id === "wildfire"), bare.build, bare.data).map(({ active }) => active), [false]);
  assert.match(bondsOf(RUN_TREE.find(({ id }) => id === "wildfire"), burning.build, burning.data)[0].text, new RegExp(`^Fed by ${item("cinder").name}`));
  assert.match(bondsOf(RUN_TREE.find(({ id }) => id === "kindling"), hungry.build, hungry.data)[0].text, new RegExp(`^Feeds ${item("pitch").name}`));
  // A pairing that is already named is not said twice.
  assert.deepEqual(bondsOf(item("pitch"), burning.build, burning.data, item("cinder").name), []);
});

test("measures are compared before and after, and only those that move", () => {
  const { session, build } = run();
  assert.deepEqual(statChanges(build, buildWith(session, { item: "bloodstone" })).map(({ key, better }) => [key, better]), [["health", false]]);
  assert.deepEqual(statChanges(build, buildWith(session, { item: "candle" })), []);
});

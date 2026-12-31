import assert from "node:assert/strict";
import test from "node:test";
import { CLASSES } from "../data.mjs";
import { isReward, killerName, offersMercy } from "./outcome.mjs";
import { choiceState, offerPrompt } from "./offers.mjs";
import { duration, HEROES, measure, modeName, split, tidy } from "./words.mjs";

test("every hero has words, and its measures are told against the others", () => {
  for (const hero of CLASSES) {
    assert.ok(HEROES[hero.id].creed && HEROES[hero.id].how);
    for (const key of ["health", "speed", "range"]) {
      const { share, word } = measure(CLASSES, hero, key);
      assert.ok(share > 0 && share <= 1 && word);
    }
  }
  const heroes = [{ health: 80 }, { health: 100 }, { health: 160 }];
  assert.deepEqual(heroes.map((hero) => measure(heroes, hero, "health").word), ["Frail", "Sturdy", "Hardy"]);
});

test("softer blows are offered once, after three falls and before the first victory", () => {
  const after = (falls, preferences = {}, expeditionsUnlocked = false) => offersMercy({ preferences, expeditionsUnlocked, state: { maxFloors: 3 }, meta: { getCurrency: (name) => name === "falls" ? falls : 0 } });
  assert.deepEqual([0, 2, 3, 9].map((falls) => after(falls)), [false, false, true, true]);
  assert.equal(after(5, { mercyOffered: true }), false);
  assert.equal(after(5, { softened: true }), false);
  assert.equal(after(5, {}, true), false);
});

test("descent names distinguish saved legacy runs from both new modes", () => {
  assert.deepEqual(["campaign", "expedition", "legacy"].map(modeName), ["Campaign", "Expedition", "Legacy descent"]);
});

test("times and units read well", () => {
  assert.equal(duration(754), "12 min 34 s");
  assert.equal(duration(48.6), "49 s");
  assert.equal(tidy("for 3 s within 4 m"), "for 3 s within 4 m");
  assert.equal(tidy("30 health"), "30 health");
});

test("the numbers of a sentence can be picked out with their units", () => {
  const numbers = (text) => split(tidy(text)).filter((_, index) => index % 2);
  assert.deepEqual(numbers("dealing 120% of your damage within 3.5 m for 2 s"), ["120%", "3.5\u00a0m", "2\u00a0s"]);
  assert.deepEqual(numbers("\u221230% health. +5% damage. You gain 10 Focus."), ["\u221230%", "+5%", "10\u00a0Focus"]);
  assert.equal(split("Nothing to count.").length, 1);
  assert.equal(split("Up to 5 times").join(""), "Up to 5 times");
});

test("a killer is named when it has a name", () => {
  assert.equal(killerName({ id: "gatekeeper", kind: "gatekeeper" }), "The Gatekeeper");
  assert.equal(killerName({ id: "1:4", kind: "husk" }), "a husk");
  assert.equal(killerName(null), null);
});

test("a card says what a press will do or what is missing", () => {
  const choice = { price: 12, affordable: true, taken: false };
  assert.deepEqual(choiceState(choice, 20, false), { state: "open", text: "12 gold" });
  assert.deepEqual(choiceState(choice, 20, true), { state: "selected", text: "Buy for 12 gold" });
  assert.deepEqual(choiceState({ ...choice, affordable: false }, 7, false), { state: "short", text: "5 more gold needed" });
  assert.equal(choiceState({ ...choice, taken: true }, 20, true).state, "taken");
  assert.equal(choiceState({ ...choice, price: 0 }, 0, true).text, "Take it");
});

test("a prompt says what is near without opening it", () => {
  const choices = (...taken) => taken.map((entry) => ({ taken: entry }));
  assert.equal(offerPrompt({ mode: "pick", title: "Treasure", choices: choices(false, false, false) }).note, "Choose one of 3");
  assert.equal(offerPrompt({ mode: "pick", title: "Treasure", choices: choices(false) }).note, "Take what is inside");
  assert.equal(offerPrompt({ mode: "buy", title: "Trader", choices: choices(true, false) }).note, "1 for sale");
});

test("only embers given at the end of a run count as earned", () => {
  assert.ok(isReward({ currency: "embers", delta: 3, source: "death" }));
  assert.ok(isReward({ currency: "embers", delta: 9, source: "victory" }));
  assert.ok(!isReward({ currency: "falls", delta: 1, source: "death" }));
  assert.ok(!isReward({ currency: "embers", delta: -3, source: "meta-upgrade" }));
});

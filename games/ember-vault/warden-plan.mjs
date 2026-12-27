import { joinRegions, layRegion } from "./meta-layout.mjs";
import { regionOf, sliceAngle } from "./meta-tree.mjs";

/**
 * The Warden's region of the permanent tree, reserved but not in the game: nothing here is in META_TREE until block
 * and counter exist and each `intent` below has a real effect. Ids and places are settled, so shipping it means
 * replacing `intent` with effects, giving those effects wording and rules, and adding the region to SPECS.
 * Only a Warden can block, so the screen has to say so before another class spends embers here.
 */
const i = (intent) => ({ intent });
const guard = i("Blocking slows you slightly less"), wide = i("Your shield covers a slightly wider angle"),
  counter = i("Slightly more damage on a heavy counter"), opening = i("A last-moment block keeps the enemy open slightly longer"),
  steady = i("A block pushes you back less"), recover = i("Lowering the shield to strike is slightly quicker");

const SPEC = { id: "bulwark-line", name: "The Shield", color: "#77b7cc", angle: sliceAngle(0), pathName: "Shield Drill",
  theme: "Hold the line, block at the last moment, break them",
  start: ["raised-shield", "Raised Shield", i("Clearly more damage on a heavy counter")],
  path: [guard, wide, counter], bridge: [steady, opening],
  left: { id: "wall", name: "Wall", shape: "wheel", count: 5, effects: [wide, guard], notable: ["shield-wall", "Shield Wall", i("Blocking also stops hits from the sides")] },
  right: { id: "breaker", name: "Breaker", shape: "loop", count: 5, effects: [counter], notable: ["shatter-guard", "Shatter Guard", i("A heavy counter also hits enemies next to the target")] },
  far: { id: "timing", name: "Timing", shape: "wheel", count: 6, effects: [opening, recover], notable: ["turned-blade", "Turned Blade", i("A last-moment block also opens other enemies whose blows land just after")] },
  side: [steady, ["walking-fortress", "Walking Fortress", i("Move at full speed while blocking, but ordinary blocks let more damage through")]],
  trial: ["heavier-blows", "Heavier Blows", i("Enemy hits cost more to block; more embers")],
  crown: ["all-or-nothing", "All or Nothing", i("Only last-moment blocks stop damage; heavy counters hit far harder")] };
const HEARTH = { angle: sliceAngle(6), start: ["kept-flame"], right: { id: "gleaning", notable: ["carrion-warmth"] }, left: { id: "warmth", notable: ["banked-coals"] } };
const DUEL = { angle: sliceAngle(1), start: ["counterstep"], right: { id: "answer", notable: ["answering-blow"] }, left: { id: "patience", notable: ["opening-read"] } };

export function wardenPlan(tree) {
  const nodes = [...tree.map((node) => ({ ...node, links: [...node.links] })), ...layRegion(SPEC)];
  joinRegions(nodes, { ...DUEL, id: SPEC.id }, SPEC, ["shield-step", "Shield Step", i("Lower the shield slightly quicker to dodge")],
    ["press-of-bodies", "Press of Bodies", i("Enemies attack together more often; more embers")]);
  joinRegions(nodes, SPEC, HEARTH, ["old-scars", "Old Scars", i("Slightly less damage through an ordinary block")],
    ["split-shields", "Split Shields", i("Guardians have an attack that breaks ordinary blocks; more embers")]);
  return { region: regionOf(SPEC), nodes: nodes.filter((node) => node.region === SPEC.id)
    .map(({ effects, ...node }) => ({ ...node, intent: effects.intent })), all: nodes };
}

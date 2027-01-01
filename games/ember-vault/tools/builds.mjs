/**
 * Looks for builds that no longer need to dodge. It assembles strong legal builds, has each stand before a guardian and
 * trade blows, and keeps improving the best ones.
 *
 *   node games/ember-vault/tools/builds.mjs [rounds] [seed] [--dodge=3] [--block]
 *
 * No build may win that way. With `--dodge=3` it answers every third blow, which shows how careless a build lets one be.
 * With `--block` the Warden hides behind the shield and strikes in between or to a fixed rhythm, which must not win either.
 * `balance.test.mjs` runs a short search and the strongest builds found by long ones.
 */
import { pathToFileURL } from "node:url";
import { createEventBus } from "../../../template/src/core/event-bus.js";
import { createRng } from "../../../template/src/procgen/index.js";
import { createMetaProgression } from "../../../template/src/rpg/index.js";
import { BOSSES, BUILD_LIMIT, CLASSES, ITEMS, META_TREE, OATHS, RELICS, RUN_TREE } from "../data.mjs";
import { describeWhole } from "../describe.mjs";
import { acquire, slotOf } from "../equipment.mjs";
import { ECONOMY } from "../loot-data.mjs";
import { isWhole } from "../permanent.mjs";
import { canBuyNode, runTreeFor, suitsBuild } from "../rules.mjs";
import { buildFor } from "../sim/build.mjs";
import { priceOf } from "../sim/offers.mjs";
import { webEntry } from "../sim/web.mjs";
import { createWorld, STEP } from "../sim/world.mjs";
import { worldAt } from "../zone.mjs";

/**
 * The most a run can bring to each guardian: every enemy on the way killed, every event won, every offer found and taken.
 * `EVENTS` counts those behind the hero, and shrines are the ones that give an oath instead of an item. The first three
 * events of a run are one of each kind, and each floor adds a trial, whose prize is an item.
 */
const ENEMIES = [22, 32, 49], POINTS = [4, 6, 9], EVENTS = [2, 5, 8], SHRINES = [1, 1, 2];
const EASY = META_TREE.filter(({ kind }) => kind !== "hardship"), byId = new Map(META_TREE.map((node) => [node.id, node]));

const find = (table, id) => table.find((entry) => entry.id === id);
const sum = (list) => list.reduce((total, value) => total + value, 0);
const nodesOf = ({ meta }) => meta.map((id) => byId.get(id));

/**
 * A full web without hardships, bought for a purpose. `worth` gives each effect its value. Again and again it takes the
 * way that brings the most for the places it needs, until none is left.
 */
export function weave(worth) {
  const value = ({ effects }) => sum(Object.entries(effects).map(([key, amount]) => amount * (worth[key] ?? 0)));
  const owned = new Set();
  for (let places = BUILD_LIMIT; places;) {
    const ways = new Map(EASY.filter(({ id, start, links }) => !owned.has(id) && (start || links.some((next) => owned.has(next)))).map((node) => [node.id, [node]]));
    for (const [id, way] of ways) if (way.length < places) {
      for (const next of byId.get(id).links.map((other) => byId.get(other))) if (next.kind !== "hardship" && !owned.has(next.id) && !ways.has(next.id)) ways.set(next.id, [...way, next]);
    }
    const gain = (way) => sum(way.map(value)) / way.length, best = [...ways.values()].reduce((a, b) => gain(b) > gain(a) + 1e-12 ? b : a);
    for (const { id } of best) owned.add(id);
    places -= best.length;
  }
  return [...owned];
}
/** What helps someone who stands and trades blows, before any search. */
const STUBBORN = { health: 1, damage: 9, punish: 40, still: 40, bigGame: 60, lastStand: 30, lastEmber: 20, guardianHeal: 10 };
const PURPOSES = ["health", "damage", "range", "speed", "punish", "riposte", "riposteHeal", "momentum", "momentumStacks", "bigGame", "opener", "execute", "lastStand",
  "goldDamage", "lastEmber", "killHeal", "zoneHeal", "startPoints", "xpGain", "startGold", "startItem", "moving", "flank"];
/** About one point of health each, so that a random purpose is not decided by its units. */
const SCALE = { damage: 9, range: 20, speed: 20, punish: 60, riposte: 30, riposteHeal: 10, momentum: 200, momentumStacks: 5, bigGame: 80, opener: 20, execute: 50, lastStand: 50,
  goldDamage: 4000, lastEmber: 40, killHeal: 10, zoneHeal: 60, startPoints: 15, xpGain: 60, startGold: 1, startItem: 20, moving: 60, flank: 30 };

function grants({ relic, meta }) {
  const starts = [webEntry(nodesOf({ meta })), ...(relic ? [find(RELICS, relic)] : [])].map(({ start = {} }) => start);
  return { gold: sum(starts.map(({ gold = 0 }) => gold)), points: sum(starts.map(({ points = 0 }) => points)), item: starts.some(({ item }) => item) };
}

export function limitsFor(build, floor) {
  const start = grants(build), { gold } = ECONOMY;
  const stash = webEntry(nodesOf(build)).stash?.limit ?? 0;
  const earned = ENEMIES.slice(0, floor).map((count, i) => (count - 1) * gold.enemy + gold.elite + (i < floor - 1 ? gold.boss : 0));
  const { oaths = [] } = build, shrines = Math.max(oaths.length, floor > 1 ? 1 : 0), champions = floor > 1 ? 1 : 0;
  // Levels grow with a little less than the root of the experience.
  const learned = Math.round((POINTS[floor - 1] + 1) * ((1 + (webEntry(nodesOf(build)).effects.xpGain ?? 0)) ** 0.48 - 1));
  return { points: POINTS[floor - 1] + learned + start.points + sum(oaths.map((id) => find(OATHS, id).boon.grant?.points ?? 0)),
    free: floor * 2 + EVENTS[floor - 1] - shrines + (start.item ? 1 : 0), gold: start.gold + stash + sum(earned) + champions * (gold.elite - gold.enemy) };
}

const factor = ({ relic }) => 1 + (relic ? find(RELICS, relic).effects?.prices ?? 0 : 0);
/** The dearest items count as the free ones, and the shops are assumed to sell exactly what the build wants. */
function goldLeft(build, floor) {
  const { free, gold } = limitsFor(build, floor);
  const prices = build.items.map((id) => priceOf(find(ITEMS, id), 1, factor(build))).sort((a, b) => b - a);
  return gold - sum(prices.slice(free));
}

const nodesFit = ({ classId, subclass, nodes }) => {
  const tree = runTreeFor(classId, subclass), owned = [];
  for (let left = [...nodes]; left.length;) {
    const next = left.find((id) => canBuyNode(tree, owned, id));
    if (!next) return false;
    owned.push(next);
    left.splice(left.indexOf(next), 1);
  }
  return true;
};
function itemsFit(items) {
  const slots = items.map(slotOf).filter(Boolean);
  return new Set(slots).size === slots.length
    && new Set(items).size === items.length
    && items.every((id) => find(ITEMS, id));
}

/** Find an order in which the selected gear can be offered. Oaths may be sworn after acquiring gear. */
function canAcquireItems({ classId, subclass, relic, meta: unlocks, nodes, items }) {
  const meta = createMetaProgression(createEventBus(), { unlocks: unlocks.map((id) => `meta:${id}`) });
  const player = { nodes, items: [], equipment: {} };
  const data = { classId, subclass, relic, player };
  const pending = items.map((id) => find(ITEMS, id));
  while (pending.length) {
    const { entries } = buildFor(data, meta);
    const next = pending.findIndex((item) => suitsBuild(item, { classId, entries }));
    if (next === -1) return false;
    const [item] = pending.splice(next, 1);
    acquire(player, item.id);
  }
  return true;
}

export const isLegal = (build, floor) => isWhole(nodesOf(build)) && itemsFit(build.items) && nodesFit(build)
  && (build.oaths ?? []).length <= SHRINES[floor - 1] && new Set(build.oaths).size === (build.oaths ?? []).length
  && build.nodes.length <= limitsFor(build, floor).points && goldLeft(build, floor) >= 0
  && canAcquireItems(build);

/** An open, sealed arena with the guardian three metres away. */
export function arena(build, floor, opening = 1) {
  const bus = createEventBus(), definition = BOSSES[floor - 1], center = { x: 8, y: 8 }, at = worldAt(center);
  const meta = createMetaProgression(bus, { unlocks: build.meta.map((id) => `meta:${id}`) });
  const player = { x: at.x, z: at.z + 3, hp: 1, level: 1, xp: 0, points: 0, items: [], equipment: {}, nodes: build.nodes, oaths: build.oaths, gold: goldLeft(build, floor), focus: 100 };
  for (const id of build.items) acquire(player, id);
  const data = { classId: build.classId, subclass: build.subclass, relic: build.relic, player };
  const effects = buildFor(data, meta), strength = effects.stats.enemyMultiplier;
  const boss = { id: definition.id, kind: definition.id, ...at, hp: definition.health * strength, maxHp: definition.health * strength,
    damage: definition.damage * strength, speed: definition.speed, xp: 0, timer: opening, boss: true };
  data.zone = { enemies: [], boss, explored: [], arenaLocked: true, bossDefeated: false };
  const zone = { width: 17, height: 17, tileSize: 2, layers: [{ name: "terrain", data: Array(289).fill(1) }], arena: { center, radius: 6 }, floor };
  player.hp = effects.stats.health;
  const world = createWorld({ data, floor: zone, build: effects, bus, rng: createRng("arena") });
  bus.emit("vault:zone:entered", { floor: zone, seed: "arena" });
  return world;
}

const SLOTS = ["ultimate", "skill2", "skill1", "secondary"];
/**
 * Fights until someone falls. `answers(n)` says whether the nth blow is dodged, or "block" to stand behind the shield from
 * its first warning on, far too early for a timed block. With `tap` the shield is held all the time and attack is tapped
 * once in that many frames, whatever the guardian does. Nothing else avoids damage. `health` is
 * the share left before the last blow, since what a kill heals says nothing about how close the fight was.
 */
export function fight(build, floor, { answers = () => false, tap = 0, seconds = 240, opening } = {}) {
  const world = arena(build, floor, opening), { hero, zone: { boss } } = world;
  let blows = 0, warned = false, left = hero.hp;
  for (let i = 0; i < seconds / STEP && hero.hp > 0 && boss.hp > 0; i++) {
    // The next blow to land, which may be an echo of the last.
    const [attack] = [...world.enemyAttacks.values()].filter(({ windup }) => windup > 0).sort((a, b) => a.windup - b.windup), due = attack?.windup > 0 && attack.windup < 0.16;
    if (due && !warned) blows++;
    warned = due;
    left = hero.hp;
    const distance = Math.hypot(boss.x - hero.x, boss.z - hero.z), close = distance < world.stats.range * 0.85;
    const block = tap > 0 || (attack?.windup > 0 && answers(blows + (due ? 0 : 1)) === "block"), tapped = tap > 0 && i % tap === 0;
    world.update(STEP, { cursor: boss, attack: !block || tapped, attackPressed: tapped, block, dodge: due && !block && Boolean(answers(blows)), skill: SLOTS.find((slot) => world.skills.canCast(slot)),
      holdGround: close, walkTo: close ? null : { x: boss.x, z: boss.z } });
  }
  return { won: boss.hp <= 0, dealt: 1 - Math.max(0, boss.hp) / boss.maxHp, health: hero.hp > 0 ? left / world.stats.health : 0, seconds: world.time };
}

/** The ways to hide behind the shield: behind it whenever something comes, or always, with a strike to a fixed rhythm. */
const HIDING = [{ answers: () => "block" }, ...[24, 33, 45].map((tap) => ({ tap }))];
/** One blow in `nth` is dodged. Which one is luck, so a build is tried with each. */
export const careless = (nth) => Array.from({ length: nth }, (_, first) => (blow) => blow % nth === first);

/** Seconds before the guardian first moves. A fight is exact, so a build could win one by the luck of its rhythm. */
const OPENINGS = [0.6, 1, 1.4];
/**
 * Above 1 is a win by trading blows, the more the healthier: the average of several fights, each opened a little
 * differently and, with a list of ways to answer, each fought another way.
 */
export function tradeScore(build, floor, answers, more) {
  const ways = [answers].flat(), scores = OPENINGS.map((opening, i) => {
    const { won, dealt, health } = fight(build, floor, { answers: ways[i % ways.length], opening, ...more });
    return won ? 1 + health : dealt;
  });
  return sum(scores) / scores.length;
}
/** The same for a Warden who hides behind the shield, in whichever way suits the build best. */
export const hidingScore = (build, floor) => Math.max(...HIDING.map(({ answers, ...more }) => tradeScore(build, floor, answers, more)));

/** A new player's character: nothing found, chosen or bought. */
export const plain = (classId) => ({ classId, subclass: false, relic: "", meta: [], nodes: [], items: [], oaths: [] });
/** Someone who has filled the web, for a purpose: see `weave`. */
export const veteran = (classId, purpose = STUBBORN) => ({ ...plain(classId), subclass: true, purpose, meta: weave(purpose) });
/** Two digits of each value are enough to buy the same web again, and short enough to write down. */
const anyPurpose = (rng) => Object.fromEntries(PURPOSES.map((key) => [key, Number(((SCALE[key] ?? 1) * rng.next() ** 3).toPrecision(2))]));

function change(build, floor, rng) {
  const next = structuredClone(build), tree = runTreeFor(build.classId, build.subclass);
  const roll = rng.next();
  if (rng.chance(0.15)) {
    next.purpose = anyPurpose(rng);
    next.meta = weave(next.purpose);
  }
  else if (roll < 0.08) next.oaths = rng.shuffle(OATHS).slice(0, rng.int(0, SHRINES[floor - 1])).map(({ id }) => id);
  else if (roll < 0.18) next.relic = rng.pick(["", ...RELICS.map(({ id }) => id)]);
  else if (roll < 0.55) {
    if (next.nodes.length && rng.chance(0.6)) next.nodes.splice(rng.int(0, next.nodes.length - 1), 1);
    for (let i = 0; i < 4; i++) {
      const open = tree.filter(({ id }) => canBuyNode(tree, next.nodes, id));
      if (open.length && next.nodes.length < limitsFor(next, floor).points) next.nodes.push(rng.pick(open).id);
    }
  } else {
    if (next.items.length && rng.chance(0.75)) next.items.splice(rng.int(0, next.items.length - 1), 1);
    if (rng.chance(0.85)) {
      const { id } = rng.pick(ITEMS), slot = slotOf(id);
      const equipped = slot ? next.items.findIndex((item) => slotOf(item) === slot) : -1;
      if (equipped >= 0) next.items.splice(equipped, 1, id);
      else next.items.push(id);
    }
  }
  return isLegal(next, floor) ? next : null;
}

/** Searches each subclass choice, or climbs only from the supplied build. */
export function search(classId, floor, { rounds = 200, climbs = 1, seed = "builds", from, answers, rate = (build) => tradeScore(build, floor, answers) } = {}) {
  const starts = from ? [from] : [true, "alternate", false].map((subclass) => ({ ...veteran(classId), subclass }));
  if (starts.some((build) => build.classId !== classId || !isLegal(build, floor))) {
    throw new RangeError("Search requires a legal starting build for this class and floor");
  }
  let best = null;
  for (const start of starts) for (let climb = 0; climb < climbs; climb++) {
    const rng = createRng(`${seed}:${classId}:${floor}:${climb}`);
    let build = start, score = rate(build, floor);
    for (let i = 0; i < rounds; i++) {
      const next = change(build, floor, rng);
      if (!next) continue;
      const result = rate(next, floor);
      if (result >= score) { build = next; score = result; }
    }
    if (!best || score > best.score) best = { score, build };
  }
  return best;
}

export function summary({ score, build }, floor) {
  const world = arena(build, floor), names = (table, ids) => ids.map((id) => find(table, id).name).join(", ") || "none";
  const { health, damage } = world.stats;
  const hero = find(CLASSES, build.classId);
  const subclass = build.subclass === "alternate" ? hero.alternate.name : build.subclass === true ? hero.subclass : "no subclass";
  return `${score.toFixed(2)}  ${build.classId} (${subclass}) floor ${floor}: ${health} health, ${damage} damage, ${world.hero.gold} gold\n`
    + `      ${names(ITEMS, build.items)}\n      ${names(RUN_TREE, build.nodes)} | ${build.relic || "no relic"} | ${names(OATHS, build.oaths ?? [])}\n      ${describeWhole(webEntry(nodesOf(build))).join(" ")}`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [rounds = 600, seed = "builds"] = process.argv.slice(2).filter((word) => !word.startsWith("--")), found = [];
  const nth = Number(process.argv.find((word) => word.startsWith("--dodge="))?.slice(8) ?? Infinity), block = process.argv.includes("--block"), answers = nth < Infinity ? careless(nth) : undefined;
  const rate = block ? hidingScore : (build, floor) => tradeScore(build, floor, answers);
  console.log(`Share of the guardian's health dealt before falling, ${block ? "hiding behind the shield" : nth < Infinity ? `dodging one blow in ${nth}` : "never dodging"}. 1 or more is a win, plus the health left.`);
  for (const { id } of CLASSES.filter(({ shield }) => shield || !block)) for (const floor of [1, 2, 3]) {
    const best = search(id, floor, { rounds: Number(rounds), climbs: 3, seed, rate });
    found.push([floor, best.build]);
    console.log(`${rate(plain(id), floor).toFixed(2)} plain\n${summary(best, floor)}`);
  }
  if (process.argv.includes("--json")) console.log(JSON.stringify(found));
}

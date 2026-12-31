/**
 * Plays whole descents without a screen, to see how hard they are for players of different skill.
 *
 *   node games/ember-vault/tools/runs.mjs [runs] [--care=0.5,0.75,0.9] [--veteran] [--softened]
 *
 * The player clears each floor, takes a random offer and a random passive, and reads a warned blow in time as often as
 * `care` says. It never plans ahead, holds its attack four fifths of the time and forgets its skills now and then, so
 * its results are for comparing one change with another, not a forecast.
 */
import { availableParallelism } from "node:os";
import { pathToFileURL } from "node:url";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";
import { createRng } from "../../../template/src/procgen/index.js";
import { insideArea } from "../attacks.mjs";
import { BOSSES, CLASSES } from "../data.mjs";
import { createSession } from "../session.mjs";
import { STEP } from "../sim/world.mjs";
import { TERMS, VIGIL } from "../sim/trials.mjs";
import { worldAt } from "../zone.mjs";
import { weave } from "./builds.mjs";

/** Seconds before a blow at which it is dodged, and after which a run counts as stuck. */
const READS = 0.14, STUCK = 60 * 45;
/** The share of health from which a sealed chest is worth the fight. */
const BRAVE = 0.5;
/** What someone who dodges would buy between runs, and the prices they would not pay. */
const ATTENTIVE = { riposte: 20, punish: 40, riposteHeal: 5, health: 1, damage: 6, killHeal: 6, zoneHeal: 60, startPoints: 10, xpGain: 20, noHeal: -99, healCap: -99, damageTaken: -99, offTempo: 40 };
const SLOTS = ["ultimate", "skill2", "skill1", "secondary"];
const away = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export function playRun({ classId, seed, care, veteran = false, softened = false }) {
  const session = createSession(), rng = createRng(`player:${seed}`), { bus } = session, floors = [], read = new Map();
  session.meta.unlock("floor:3");
  if (veteran) for (const id of weave(ATTENTIVE)) session.meta.unlock(`meta:${id}`);
  session.soften(softened);
  let last = null;
  bus.on("vault:zone:entered", () => floors.push({ lost: {}, seconds: 0 }));
  bus.on("vault:attack:start", ({ attackerId, attack }) => { if (attackerId !== "hero") read.set(`${attackerId} ${attack}`, rng.chance(care)); });
  bus.on("vault:hazard:warn", ({ id }) => read.set(id, rng.chance(care)));
  bus.on("vault:arena:sealed", () => { floors.at(-1).sealed = share(); floors.at(-1).fight = session.world.time; });
  bus.on("vault:impact", ({ targetId, attackerId, attack, amount }) => {
    if (targetId !== "hero") return;
    const { kind = "trap", affix } = session.world.actors.get(attackerId) ?? {};
    last = `${kind} ${attack}`;
    const from = attack === "afterburn" ? "afterburn" : affix ? `${kind} (${affix})` : kind;
    floors.at(-1).lost[from] = (floors.at(-1).lost[from] ?? 0) + amount / session.world.stats.health;
  });
  const trials = [];
  session.bus.on("vault:event:end", ({ kind, lost = false }) => { if (TERMS[kind]) trials.push({ kind, lost }); });
  const share = () => session.world.hero.hp / session.world.stats.health;
  session.start({ classId, seed });

  let world = null, goal = null, think = 0, hands = true, skill = null, steps = 0;
  /** The nearest thing left to do on this floor, by the way there. */
  function choose() {
    const { zone, navigation, hero, floor } = world, seen = (point) => navigation.routeTo(point).length || (away(point, hero) < 3 ? 0 : Infinity);
    const foes = zone.enemies.filter(({ hp }) => hp > 0), offers = zone.offers.filter(({ closed, kind, choices }) => !closed && (kind !== "shop" || choices.some(({ taken, price }) => !taken && price <= hero.gold)));
    const chests = (floor.events ?? []).filter(({ id, kind }) => (kind === "ambush" || TERMS[kind]) && !zone.eventStates[id] && share() > BRAVE).map(({ cell }) => worldAt(cell));
    const vigil = (floor.events ?? []).find(({ id, kind }) => kind === "vigil" && zone.eventStates[id] === "active");
    if (vigil) return { point: worldAt(vigil.cell), stay: true };
    const [near] = foes.map((point) => ({ point, foe: true, far: seen(point) })).concat([...offers, ...chests].map((point) => ({ point, far: seen(point) + 2 })))
      .filter(({ far }) => far < Infinity).sort((a, b) => a.far - b.far);
    return near ?? { point: worldAt(floor.arena.center) };
  }
  function spend() {
    const { tree, available, buy } = session.runTree(), open = tree.filter(available);
    if (open.length) buy(rng.pick(open));
    const [offer] = session.offers();
    const wanted = offer?.choices.filter(({ taken, affordable }) => !taken && affordable);
    if (wanted?.length) session.takeOffer(offer.id, rng.pick(wanted).id);
    else if (session.sealed && share() > BRAVE) session.breakSeal(session.sealed.id ?? session.sealed);
  }

  while (session.active && steps++ < STUCK / STEP) {
    if (world !== session.world) { world = session.world; goal = null; think = 0; }
    const { hero, zone, floor, enemies, enemyAttacks, stats, controls } = world, own = floors.at(-1);
    own.seconds += STEP;
    think -= STEP;
    if (think <= 0) {
      think = 0.4;
      hands = rng.chance(0.8);
      skill = rng.chance(0.4) ? SLOTS.find((slot) => world.skills.canCast(slot)) : null;
      spend();
      if (!session.active || world !== session.world) continue;
      goal = zone.bossDefeated ? { point: worldAt(floor.arena.center), portal: true } : zone.arenaLocked ? { point: zone.boss, foe: true } : choose();
    }
    const near = enemies.filter(({ hp, asleep, boss }) => hp > 0 && !asleep && (!boss || zone.arenaLocked)).sort((a, b) => away(a, hero) - away(b, hero))[0];
    const fighting = near && away(near, hero) < 9 && world.navigation.routeTo(near).length < 9, foe = fighting ? near : goal.foe ? goal.point : null;
    const due = [...enemyAttacks].some(([id, { windup, area, attack, detached }]) => windup > 0 && windup < READS && area && read.get(`${detached ?? id} ${attack.id}`) && insideArea({ ...area, shape: area.shape ?? attack.shape }, hero));
    const plate = world.hazards.under(hero), leave = plate?.phase === "warn" && read.get(plate.id);
    const target = goal.stay && away(goal.point, hero) > VIGIL.radius - 1.5 ? goal.point : foe ?? goal.point, close = foe && away(foe, hero) < stats.range * 0.8;
    const [next] = controls.path, ahead = next && { x: hero.x + (next.x - hero.x) / (away(next, hero) || 1) * 0.5, z: hero.z + (next.z - hero.z) / (away(next, hero) || 1) * 0.5 };
    const wait = (goal.stay ? target !== goal.point || away(target, hero) < 2 : close) || (ahead && !leave && world.hazards.deters(hero, ahead.x, ahead.z));
    session.update(STEP, { cursor: foe ?? target, attack: Boolean(foe) && hands, dodge: due || leave, skill: close && !due ? skill : null, holdGround: Boolean(wait),
      walkTo: wait || (controls.path.length && steps % 20) ? null : target, portal: Boolean(goal.portal) });
    if (skill && !world.skills.canCast(skill)) skill = null;
  }
  const { state } = session, end = session.world;
  const result = { classId, care, won: state?.status === "victory" || (!session.active && end.hero.hp > 0), stuck: session.active, floor: floors.length, by: end.hero.hp > 0 ? null : last,
    guardian: end.zone.arenaLocked, level: end.hero.level, items: end.hero.items.length, left: share(), floors, trials };
  session.dispose();
  return result;
}

function report(results, care) {
  const mean = (list) => list.length ? list.reduce((sum, value) => sum + value, 0) / list.length : NaN, percent = (value) => Number.isNaN(value) ? " - " : `${Math.round(value * 100)}%`;
  for (const { id } of CLASSES) {
    const runs = results.filter((run) => run.classId === id && run.care === care);
    console.log(`\n${id}, reads ${percent(care)} of blows: ${percent(mean(runs.map(({ won }) => Number(won))))} of runs won${runs.some(({ stuck }) => stuck) ? `, ${runs.filter(({ stuck }) => stuck).length} stuck` : ""}`);
    for (let floor = 1; floor <= BOSSES.length; floor++) {
      const there = runs.filter((run) => run.floors.length >= floor), at = there.map((run) => run.floors[floor - 1]);
      if (!there.length) continue;
      const died = there.filter((run) => run.floor === floor && !run.won && !run.stuck), lost = {};
      for (const part of at) for (const [kind, amount] of Object.entries(part.lost)) lost[kind] = (lost[kind] ?? 0) + amount / at.length;
      console.log(`  floor ${floor}: reached by ${percent(there.length / runs.length)}, ${(mean(at.map(({ seconds }) => seconds)) / 60).toFixed(1)} min, meets the guardian with ${percent(mean(at.filter(({ sealed }) => sealed !== undefined).map(({ sealed }) => sealed)))} health, `
        + `${percent(died.length / there.length)} fall here${died.length ? ` (${percent(died.filter(({ guardian }) => guardian).length / died.length)} of them to the guardian)` : ""}`);
      console.log(`    health lost to ${Object.entries(lost).sort((a, b) => b[1] - a[1]).slice(0, 7).map(([kind, amount]) => `${kind} ${percent(amount)}`).join(", ")}`);
    }
    const tried = runs.flatMap(({ trials }) => trials), won = (kind) => tried.filter((trial) => trial.kind === kind).map(({ lost }) => Number(!lost));
    console.log(`  trials won: ${Object.keys(TERMS).map((kind) => `${kind} ${percent(mean(won(kind)))} of ${won(kind).length}`).join(", ")}`);
  }
}

if (isMainThread && process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [count = 30] = process.argv.slice(2).filter((word) => !word.startsWith("--")).map(Number);
  const cares = (process.argv.find((word) => word.startsWith("--care="))?.slice(7) ?? "0.5,0.75,0.9").split(",").map(Number), veteran = process.argv.includes("--veteran"), softened = process.argv.includes("--softened");
  const jobs = cares.flatMap((care) => CLASSES.flatMap(({ id }) => Array.from({ length: count }, (_, i) => ({ classId: id, seed: `run-${i}`, care, veteran, softened })))), results = [];
  await Promise.all(Array.from({ length: Math.max(1, availableParallelism() - 2) }, () => new Promise((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: "play" }), give = () => jobs.length ? worker.postMessage(jobs.shift()) : resolve(worker.terminate());
    worker.on("message", (result) => { results.push(result); give(); });
    worker.on("error", reject);
    give();
  })));
  for (const care of cares) report(results, care);
} else if (workerData === "play") parentPort.on("message", (job) => parentPort.postMessage(playRun(job)));

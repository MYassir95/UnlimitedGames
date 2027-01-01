import { DEPTHS } from "../expeditions.mjs";
/**
 * Plays whole descents without a screen, to see how hard they are for players of different skill.
 *
 *   node games/ember-vault/tools/runs.mjs [runs] [--care=0.5,0.75,0.9] [--veteran] [--softened] [--items] [--campaign | --depth=1..5]
 *
 * The player clears each floor, takes a random offer and a random passive, and reads a warned blow in time as often as
 * `care` says. It never plans ahead, holds its attack four fifths of the time and forgets its skills now and then, so
 * its results are for comparing one change with another, not a forecast.
 *
 * With `--items` it also says how often each item is offered, and how much further a run comes with it than one that was
 * offered it and took something else. The choice is a throw of the dice, so nothing but the item tells the two apart.
 * Every item can be found then, whatever would have to be unlocked first.
 */
import { availableParallelism } from "node:os";
import { pathToFileURL } from "node:url";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";
import { createRng } from "../../../template/src/procgen/index.js";
import { insideArea } from "../attacks.mjs";
import { BOSSES, CLASSES, ITEMS } from "../data.mjs";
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

export function playRun({ classId, seed, care, veteran = false, softened = false, everything = false, mode = "expedition", depth = 1, maxRetries = 3 }) {
  if (mode !== "campaign" && mode !== "expedition") throw new RangeError("Unknown simulation mode");
  if (!Number.isInteger(maxRetries) || maxRetries < 0) throw new RangeError("maxRetries must be a non-negative integer");
  if (!DEPTHS.some(entry => entry.depth === depth) || (mode === "campaign" && depth !== 1)) throw new RangeError("Invalid expedition depth");
  const session = createSession(), rng = createRng(`player:${seed}`), { bus } = session, floors = [], read = new Map(), seen = new Map();
  if (mode === "expedition") session.meta.unlock("floor:3");
  session.selectMode(mode);
  if (mode === "expedition") {
    for (let i = 1; i < depth; i++) session.meta.unlock(`depth-cleared:${i}`);
    session.selectDepth(depth);
  }
  if (veteran) for (const id of weave(ATTENTIVE)) session.meta.unlock(`meta:${id}`);
  if (everything) for (const { unlock } of ITEMS) if (unlock) session.meta.unlock(unlock);
  session.soften(softened);
  let last = null;
  bus.on("vault:zone:entered", () => {
    // Retries add time and damage to the same floor.
    floors[session.state.floor - 1] ??= { lost: {}, seconds: 0, retries: 0, arenaRetries: 0 };
  });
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
  session.start({ classId, seed: String(seed), fixedRoute: mode === "campaign" });

  let world = null, goal = null, think = 0, hands = true, skill = null, steps = 0, retries = 0;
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
    if (offer) {
      const id = `${session.state.floor} ${offer.id}`, was = seen.get(id);
      seen.set(id, { kind: offer.kind, floor: session.state.floor, gold: was?.gold ?? session.world.hero.gold, choices: offer.choices.map((choice) => choice.id),
        price: was?.price ?? Math.min(...offer.choices.map(({ price }) => price)), owned: was?.owned ?? [...session.world.hero.items] });
    }
    if (wanted?.length) session.takeOffer(offer.id, rng.pick(wanted).id);
    else if (session.sealed && share() > BRAVE) session.breakSeal(session.sealed.id ?? session.sealed);
  }

  while (session.active && steps++ < STUCK / STEP) {
    if (session.awaitingRetry) {
      if (retries >= maxRetries) break;
      const current = floors.at(-1);
      current.retries++;
      if (session.world.zone.arenaLocked) current.arenaRetries++;
      retries++;
      session.retry();
      continue;
    }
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
  const result = { classId, care, mode, route: state?.data.route ?? null, retries, won: state?.status === "victory" || (!session.active && end.hero.hp > 0), stuck: session.active && !session.awaitingRetry, floor: state.floor, by: end.hero.hp > 0 ? null : last,
    guardian: end.zone.arenaLocked, level: end.hero.level, items: [...end.hero.items], gold: end.hero.gold, offers: [...seen.values()], left: share(), floors, trials };
  session.dispose();
  return result;
}

function report(results, care) {
  const mean = (list) => list.length ? list.reduce((sum, value) => sum + value, 0) / list.length : NaN, percent = (value) => Number.isNaN(value) ? " - " : `${Math.round(value * 100)}%`;
  for (const { id } of CLASSES) {
    const runs = results.filter((run) => run.classId === id && run.care === care);
    console.log(`\n${id}, reads ${percent(care)} of blows: ${percent(mean(runs.map(({ won }) => Number(won))))} of runs won (${runs.filter(run => run.won).length}/${runs.length})${runs.some(({ stuck }) => stuck) ? `, ${runs.filter(({ stuck }) => stuck).length} stuck` : ""}`);
    if (runs[0]?.mode === "campaign") console.log(`  Mean checkpoint retries: ${mean(runs.map(run => run.retries)).toFixed(1)}`);
    for (let floor = 1; floor <= BOSSES.length; floor++) {
      const there = runs.filter((run) => run.floors.length >= floor), at = there.map((run) => run.floors[floor - 1]);
      if (!there.length) continue;
      const died = there.filter((run) => run.floor === floor && !run.won && !run.stuck), lost = {};
      for (const part of at) for (const [kind, amount] of Object.entries(part.lost)) lost[kind] = (lost[kind] ?? 0) + amount / at.length;
      console.log(`  floor ${floor}: reached by ${percent(there.length / runs.length)}, ${(mean(at.map(({ seconds }) => seconds)) / 60).toFixed(1)} min, meets the guardian with ${percent(mean(at.filter(({ sealed }) => sealed !== undefined).map(({ sealed }) => sealed)))} health, `
        + `${percent(died.length / there.length)} end their run here${died.length ? ` (${percent(died.filter(({ guardian }) => guardian).length / died.length)} of them to the guardian)` : ""}`);
      if (runs[0].mode === "campaign") {
        const total = at.reduce((sum, part) => sum + part.retries, 0);
        const arena = at.reduce((sum, part) => sum + part.arenaRetries, 0);
        console.log(`    Retries: ${total} (${arena} in the guardian arena), runs reaching this floor: ${there.length}`);
      }
      console.log(`    health lost to ${Object.entries(lost).sort((a, b) => b[1] - a[1]).slice(0, 7).map(([kind, amount]) => `${kind} ${percent(amount)}`).join(", ")}`);
    }
    const tried = runs.flatMap(({ trials }) => trials), won = (kind) => tried.filter((trial) => trial.kind === kind).map(({ lost }) => Number(!lost));
    console.log(`  trials won: ${Object.keys(TERMS).map((kind) => `${kind} ${percent(mean(won(kind)))} of ${won(kind).length}`).join(", ")}`);
  }
}

/** How far a run came, from 0 to 3 floors, with the last one won counting as cleared. */
const reached = (run) => run.won ? run.floors.length : run.floors.length - 1 + (run.guardian ? 0.5 : 0);

function reportItems(results) {
  const mean = (list) => list.reduce((sum, value) => sum + value, 0) / list.length;
  for (const { id: classId } of CLASSES) {
    const runs = results.filter((run) => run.classId === classId), offers = runs.flatMap((run) => run.offers.filter(({ choices: [id] }) => ITEMS.some((item) => item.id === id))), bought = runs.flatMap((run) => run.offers.filter(({ kind }) => kind === "shop"));
    console.log(`\n${classId}: ${(offers.length / runs.length).toFixed(1)} offers a run, ${mean(runs.map(({ items }) => items.length)).toFixed(1)} items, level ${mean(runs.map(({ level }) => level)).toFixed(1)}, ${mean(runs.map(({ gold }) => gold)).toFixed(0)} gold left. `
      + `At the merchant: ${[1, 2, 3].map((floor) => { const there = bought.filter((offer) => offer.floor === floor); return there.length ? `${mean(there.map(({ gold }) => gold)).toFixed(0)} gold` : "-"; }).join(", ")}`);
    const kin = (offer) => new Set(offer.choices.map((id) => ITEMS.find((item) => item.id === id).family)).size;
    const fits = (offer) => offer.choices.some((id) => offer.owned.some((other) => ITEMS.find((item) => item.id === id).family === ITEMS.find((item) => item.id === other).family));
    console.log(`  offers of one item ${mean(offers.map(({ choices }) => Number(choices.length < 2))).toFixed(2)}, with two of a family ${mean(offers.map((offer) => Number(kin(offer) < offer.choices.length))).toFixed(2)}, `
      + `with something for a family begun ${mean(offers.filter(({ owned }) => owned.length).map((offer) => Number(fits(offer)))).toFixed(2)}`);
    const rows = ITEMS.map(({ id }) => {
      const had = runs.filter((run) => run.offers.some(({ choices }) => choices.includes(id))), took = had.filter(({ items }) => items.includes(id)), left = had.filter(({ items }) => !items.includes(id));
      return { id, share: had.length / runs.length, took: took.length, gain: took.length && left.length ? mean(took.map(reached)) - mean(left.map(reached)) : NaN };
    }).filter(({ share }) => share).sort((a, b) => b.gain - a.gain);
    console.log(`  ${rows.map(({ id, share, took, gain }) => `${id} ${gain > 0 ? "+" : ""}${gain.toFixed(2)} (${took}, in ${Math.round(share * 100)}%)`).join("\n  ")}`);
  }
}

if (isMainThread && process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [count = 30] = process.argv.slice(2).filter((word) => !word.startsWith("--")).map(Number);
  const cares = (process.argv.find((word) => word.startsWith("--care="))?.slice(7) ?? "0.5,0.75,0.9").split(",").map(Number), veteran = process.argv.includes("--veteran"), softened = process.argv.includes("--softened"), everything = process.argv.includes("--items"), mode = process.argv.includes("--campaign") ? "campaign" : "expedition";
  const depth = Number(process.argv.find(word => word.startsWith("--depth="))?.slice(8) ?? 1);
  const jobs = cares.flatMap((care) => CLASSES.flatMap(({ id }) => Array.from({ length: count }, (_, i) => ({ classId: id, seed: `run-${i}`, care, veteran, softened, everything, mode, depth })))), results = [];
  await Promise.all(Array.from({ length: Math.max(1, availableParallelism() - 2) }, () => new Promise((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: "play" }), give = () => jobs.length ? worker.postMessage(jobs.shift()) : resolve(worker.terminate());
    worker.on("message", (result) => { results.push(result); give(); });
    worker.on("error", reject);
    give();
  })));
  for (const care of cares) report(results, care);
  if (process.argv.includes("--items")) reportItems(results);
} else if (workerData === "play") parentPort.on("message", (job) => parentPort.postMessage(playRun(job)));

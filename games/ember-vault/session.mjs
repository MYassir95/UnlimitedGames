import { createEventBus } from "../../template/src/core/event-bus.js";
import { createSaveStore } from "../../template/src/core/save-store.js";
import { createSceneManager } from "../../template/src/core/scene-manager.js";
import { createRng } from "../../template/src/procgen/index.js";
import { createRoguelikeRun } from "../../template/src/genres/roguelike/index.js";
import { createMetaProgression } from "../../template/src/rpg/index.js";
import { BOSSES, CLASSES, ITEMS, META_TREE, RELICS, RUN_TREE, UNLOCK_RULES } from "./data.mjs";
import { describe, unlockHint } from "./describe.mjs";
import { ECONOMY } from "./loot-data.mjs";
import { applyEffects, canBuyNode, generateFloor, pickItem, runTreeFor, suitsBuild, unlocksFor } from "./rules.mjs";
import { canUsePortal, generateClassicZone } from "./zone.mjs";
import { buildFor, metaNodes } from "./sim/build.mjs";
import { createOffer } from "./sim/offers.mjs";
import { prepareZone } from "./sim/zone-state.mjs";
import { createWorld } from "./sim/world.mjs";

/** How near the hero must stand to an offer, in metres. */
const REACH = 3;
const OFFER_TITLES = { treasure: "Treasure", shop: "Merchant", elite: "Spoils", event: "Reward" };
/** Raised when items change in a way that an unfinished run should share in. */
const LOOT_VERSION = 2;

/** Pin only the restored floor. The next one must use the generator's current default. */
export function floorForRun(options, data) {
  const restoring = data?.zone && data.floorNumber === options.floor;
  const layoutVersion = restoring ? data.zone.layoutVersion ?? 1 : undefined;
  if (layoutVersion === 1) return generateClassicZone(options);
  return generateFloor({ ...options, layoutVersion });
}

export function createSession({ bus = createEventBus(), store = createSaveStore({ storage: null }) } = {}) {
  const meta = createMetaProgression(bus, { currencies: { embers: 0 } });
  const preferences = store.load("preferences", { classId: "warden", subclass: false, relic: "" });
  const scenes = createSceneManager();
  let run = makeRun(), state = null, world = null, message = "", saveTimer = 0, firstFloor = 1;
  const active = () => state?.status === "active";
  const maxFloors = () => meta.isUnlocked("floor:3") ? 3 : 2;
  const portal = () => active() && canUsePortal(world.zone, world.hero, world.floor);
  const itemPool = () => ITEMS.filter((item) => !item.unlock || meta.isUnlocked(item.unlock)).map((item) => item.id);
  let kills = [];

  function makeRun(limit = 2) {
    return createRoguelikeRun({ bus, saveStore: store, metaProgression: meta, sceneManager: scenes,
      floorGenerator: (options) => floorForRun(options, run.state?.data),
      maxFloors: limit, metaCurrency: "embers", metaRewardPerFloor: 0 });
  }

  function saveMeta() {
    store.save("roguelike:meta", meta.serialize());
    store.save("preferences", preferences);
    bus.emit("vault:saved");
  }

  function checkpoint() {
    if (!active()) return;
    world.hero.level = world.runtime.progression.level;
    world.hero.xp = world.runtime.progression.xp;
    run.checkpoint(world.data);
    bus.emit("vault:saved");
  }

  function unlock(event, context) {
    const roll = createRng(`${state.seed}:unlock:${event}`).next;
    for (const id of unlocksFor(event, { ...context, classId: world.data.classId }, roll)) {
      if (meta.unlock(id)) message = `Unlocked ${id.replace(":", " ")} for future runs.`;
    }
    saveMeta();
  }

  /**
   * Counts something the player did toward the relics. A deed is a number reached: attacks dodged in this run, gold
   * carried, the level, enemies killed within a few seconds, runs lost, or 1 for a feat done.
   */
  function deed(name, count) {
    const earned = unlocksFor("deed", { deed: name, count }).filter((id) => meta.unlock(id));
    if (!earned.length) return;
    message = `Unlocked ${RELICS.find(({ id }) => id === earned[0]).name} for future runs.`;
    saveMeta();
  }

  /** What relics and upgrades hand out once, when a run begins. */
  function outfit(data, seed) {
    const entries = [...metaNodes(meta), ...RELICS.filter(({ id }) => id === data.relic)];
    const { player } = data, stash = meta.getCurrency("stash");
    meta.spend("stash", stash, "run-start");
    player.gold += stash;
    for (const { start: { gold = 0, points = 0, item } = {} } of entries) {
      player.gold += gold;
      player.points += points;
      if (!item) continue;
      const fitting = ITEMS.filter((entry) => entry.rarity === item && data.itemPool.includes(entry.id) && suitsBuild(entry, { classId: data.classId }));
      const found = pickItem(fitting, createRng(`${seed}:outfit`));
      if (found) player.items.push(found.id);
    }
  }

  function start({ classId = preferences.classId, seed, floor = 1 } = {}) {
    if (!CLASSES.some((entry) => entry.id === classId)) throw new RangeError("Unknown class");
    if (!Number.isInteger(floor) || floor < 1 || floor > BOSSES.length) throw new RangeError("Unknown floor");
    firstFloor = floor;
    run = makeRun(Math.max(maxFloors(), floor));
    seed = seed === undefined ? `run:${Date.now().toString(36)}` : String(seed);
    const data = {
      classId,
      subclass: preferences.subclass && meta.isUnlocked(`subclass:${classId}`),
      relic: meta.isUnlocked(preferences.relic) ? preferences.relic : "",
      itemPool: itemPool(),
      loot: LOOT_VERSION,
      deeds: { evades: 0 },
      floorNumber: 0,
      player: { x: 0, z: 0, hp: 0, level: 1, xp: 0, points: 0, nodes: [], items: [], gold: 0 },
      zone: null,
    };
    outfit(data, seed);
    data.player.hp = buildFor(data, meta).stats.health;
    run.start({ seed, data });
    for (let i = 1; i < floor; i++) run.advanceFloor();
  }

  scenes.add("run", { enter(context) {
    if (context.state.floor < firstFloor) return;
    state = context.state;
    const { data, seed, floor } = state;
    // A run from before today's items finds them from its next floor on.
    if (data.loot !== LOOT_VERSION) Object.assign(data, { loot: LOOT_VERSION, itemPool: itemPool() });
    data.deeds ??= { evades: 0 };
    kills = [];
    const build = buildFor(data, meta);
    const legacy = prepareZone(data, context.floor, build,
      createRng(`${seed}:${floor}:contents`), `${seed}:floor:${floor}`);
    message = legacy ? "Your old run was restored at the zone entrance." : "Find the guardian's arena.";
    world?.dispose();
    world = createWorld({ data, floor: context.floor, build, bus, rng: createRng(`${seed}:${floor}:combat`) });
    saveTimer = 0;
    checkpoint();
    bus.emit("vault:zone:entered", { floor: context.floor, seed: `${seed}:${floor}` });
  } });
  for (const name of ["gameOver", "victory"]) scenes.add(name, { enter(context) {
    state = context.state;
    bus.emit("vault:outcome", { victory: name === "victory", floor: state.floor });
  } });

  function reward(targetId) {
    const enemy = world.actors.get(targetId);
    if (!enemy || targetId === "hero") return;
    const { level, xp } = world.runtime.progression.gain(enemy.xp, targetId);
    Object.assign(world.hero, { level, xp });
    const gold = ECONOMY.gold[enemy.boss ? "boss" : enemy.elite ? "elite" : "enemy"];
    world.hero.gold += gold;
    deed("purse", world.hero.gold);
    const { count, seconds } = UNLOCK_RULES.find((rule) => rule.deed === "flurry");
    kills = [...kills.filter((time) => world.time - time <= seconds), world.time].slice(-count);
    deed("flurry", kills.length);
    if (enemy.boss) {
      if ((world.zone.blows ?? 0) === world.zone.blowsAtSeal) deed("untouched", 1);
      world.runtime.health.heal("hero", world.stats.health * 0.25, "guardian-defeated");
      unlock("boss", { boss: enemy.id });
      message = "The guardian has fallen. Enter the portal.";
    } else message = `Enemy defeated. +${enemy.xp} XP, +${gold} gold.`;
    if (enemy.elite) dropSpoils(enemy);
  }

  /** An elite's offer lies where it fell. It is rolled now, from the run's seed, and saved with the zone at once. */
  function dropSpoils({ id, x, z }) {
    const { data, zone, floor, build } = world;
    const offer = createOffer({ data, build, floor: floor.floor, offers: zone.offers, rarer: 1,
      rng: createRng(`${state.seed}:${floor.floor}:spoils:${id}`), id: `spoils:${id}`, kind: "elite", point: { x, z } });
    if (!offer) return;
    zone.offers.push(offer);
    message = "The elite left something behind.";
  }

  const unsubscribe = [
    bus.on("vault:arena:sealed", () => {
      world.zone.blowsAtSeal = world.zone.blows ?? 0;
      message = "The arena seals. Defeat the guardian!";
    }),
    bus.on("vault:gold", ({ gold }) => deed("purse", gold)),
    bus.on("vault:evaded", () => deed("evades", ++world.data.deeds.evades)),
    bus.on("rpg:level:up", ({ ownerId, level }) => {
      if (ownerId !== "hero") return;
      world.hero.points += 1;
      deed("level", level);
      message = `Level ${level}! Open the passive tree to spend a point.`;
    }),
    bus.on("rpg:health:depleted", ({ targetId }) => reward(targetId)),
    bus.on("vault:enemy:death", checkpoint),
  ];

  function finish(victory) {
    world.enemyAttacks.clear();
    const reward = Math.floor(state.floor * 3 * world.stats.rewardMultiplier);
    meta.grant("embers", reward, victory ? "victory" : "death");
    unlock("completion", {});
    if (victory) unlock("victory", {});
    if (victory && world.stats.enemyMultiplier > 1) deed("ordeals", 1);
    if (!victory) deed("falls", meta.grant("falls", 1, "death"));
    for (const { stash } of metaNodes(meta)) if (stash) meta.grant("stash", Math.min(stash.limit, Math.floor(world.hero.gold * stash.share)), "run-end");
    saveMeta();
    if (victory) run.advanceFloor();
    else run.die({ reason: "defeated" });
  }

  function nextFloor() {
    if (!portal() || world.hero.hp <= 0) return;
    unlock("floor", { floor: state.floor });
    checkpoint();
    if (state.floor >= state.maxFloors) finish(true);
    else {
      bus.emit("vault:portal");
      run.advanceFloor();
    }
  }

  /** Everything within reach that can still be taken or bought, nearest first. */
  function offers() {
    if (!active()) return [];
    const { hero, zone } = world;
    const distance = ({ x, z }) => Math.hypot(hero.x - x, hero.z - z);
    return zone.offers.filter((offer) => !offer.closed && distance(offer) < REACH).sort((a, b) => distance(a) - distance(b))
      .map(({ id, kind, title = OFFER_TITLES[kind], choices }) => ({ id, kind, title, mode: kind === "shop" ? "buy" : "pick",
        choices: choices.map((choice) => ({ ...choice, entry: ITEMS.find((item) => item.id === choice.id), affordable: hero.gold >= choice.price })) }));
  }

  function takeOffer(offerId, choiceId) {
    const offer = offers().find(({ id }) => id === offerId), choice = offer?.choices.find(({ id }) => id === choiceId);
    if (!choice || choice.taken || !choice.affordable) return false;
    const saved = world.zone.offers.find(({ id }) => id === offerId);
    saved.choices.find(({ id }) => id === choiceId).taken = true;
    saved.closed = offer.mode === "pick" || saved.choices.every(({ taken }) => taken);
    world.hero.gold -= choice.price;
    world.hero.items.push(choiceId);
    message = `Acquired ${choice.entry.name}. ${describe(choice.entry).lines[0]}`;
    refreshBuild();
    bus.emit("vault:item", { kind: offer.kind, id: choiceId });
    return true;
  }

  function refreshBuild() {
    world.setBuild(buildFor(world.data, meta));
    checkpoint();
  }

  // Remove `offer`, `takeItem` and `withText` with the interface that still shows one item at a time.
  const withText = (entry) => ({ ...entry, description: describe(entry, { build: world?.build }).lines.join(" ") });

  /** The first thing within reach still to take, or to buy. What an elite left counts as treasure. */
  function firstChoice(kind) {
    for (const found of offers()) {
      if ((found.kind === "shop") !== (kind === "shop")) continue;
      const left = found.choices.filter(({ taken }) => !taken);
      if (left.length) return { found, choice: left.find(({ affordable }) => affordable) ?? left[0] };
    }
    return null;
  }

  function offer(kind) {
    const first = firstChoice(kind);
    return first && { item: withText(first.choice.entry), price: first.choice.price, affordable: first.choice.affordable };
  }

  function takeItem(kind) {
    const first = firstChoice(kind);
    if (first) takeOffer(first.found.id, first.choice.id);
  }

  function relics() {
    return RELICS.map((entry) => ({ id: entry.id, entry, unlocked: meta.isUnlocked(entry.id), equipped: preferences.relic === entry.id,
      hint: unlockHint(entry.id) }));
  }

  /** Chooses the relic for the next run, or none with an empty id. */
  function equipRelic(id) {
    if (id && !(RELICS.some((entry) => entry.id === id) && meta.isUnlocked(id))) return false;
    preferences.relic = id;
    saveMeta();
    return true;
  }

  function metaTree() {
    const nodes = metaNodes(meta), owned = nodes.map((node) => node.id);
    const difficulty = applyEffects({ enemyMultiplier: 1, rewardMultiplier: 1 }, nodes);
    const available = (node) => canBuyNode(META_TREE, owned, node.id) && meta.getCurrency("embers") >= node.cost;
    return { tree: META_TREE.map(withText), owned, difficulty, available, buy(node) {
      if (!metaTree().available(node) || !meta.spend("embers", node.cost, "meta-upgrade")) return;
      meta.unlock(`meta:${node.id}`);
      saveMeta();
    } };
  }

  function runTree() {
    const { data, hero } = world;
    const tree = runTreeFor(data.classId, data.subclass);
    const available = (node) => hero.points >= (node.cost ?? 1) && canBuyNode(tree, hero.nodes, node.id);
    return { tree: tree.map(withText), owned: hero.nodes, available, buy(node) {
      if (!available(node)) return;
      hero.nodes.push(node.id);
      hero.points -= node.cost ?? 1;
      refreshBuild();
    }, reset() {
      hero.points += hero.nodes.reduce((sum, id) => sum + (RUN_TREE.find((node) => node.id === id)?.cost ?? 1), 0);
      hero.nodes = [];
      refreshBuild();
    } };
  }

  function update(dt, intent = {}) {
    if (!active()) return;
    const result = world.update(dt, intent);
    if (result === "dead") finish(false);
    if (result === "played") {
      saveTimer += dt;
      if (saveTimer >= 1) { saveTimer = 0; checkpoint(); }
      if (intent.portal) nextFloor();
    }
    return result;
  }

  return {
    bus, meta, preferences, saveMeta, checkpoint, start, update, offers, takeOffer, relics, equipRelic, offer, takeItem,
    nextFloor, metaTree, runTree,
    restore() { firstFloor = 1; return run.restore(); },
    get state() { return state; },
    get active() { return active(); },
    get world() { return world; },
    get message() { return message; },
    get maxFloors() { return maxFloors(); },
    get canEnterPortal() { return portal(); },
    dispose() { unsubscribe.forEach((stop) => stop()); world?.dispose(); meta.dispose(); },
  };
}

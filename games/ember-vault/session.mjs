import { expeditionDepth, highestDepth } from "./expeditions.mjs";
import { acquire, equip, slotOf } from "./equipment.mjs";
import { underThreat } from "./sim/threat.mjs";
import { createEventBus } from "../../template/src/core/event-bus.js";
import { createSaveStore } from "../../template/src/core/save-store.js";
import { createSceneManager } from "../../template/src/core/scene-manager.js";
import { createRng } from "../../template/src/procgen/index.js";
import { createRoguelikeRun } from "../../template/src/genres/roguelike/index.js";
import { createMetaProgression } from "../../template/src/rpg/index.js";
import { BOSSES, BUILD_LIMIT, CLASSES, ITEMS, META_TREE, OATHS, RELICS, RUN_TREE, UNLOCK_RULES } from "./data.mjs";
import { describe, unlockHint } from "./describe.mjs";
import { ECONOMY } from "./loot-data.mjs";
import { buyNode, canReturn, isOpen, ownedNodes, placesUsed, returnAll, returnNode, runEmbers, settle } from "./permanent.mjs";
import { canBuyNode, generateFloor, pickItem, runTreeFor, suitsBuild, unlocksFor } from "./rules.mjs";
import { canUsePortal } from "./zone.mjs";
import { buildFor, metaEntries } from "./sim/build.mjs";
import { enemyPower } from "./sim/enemies.mjs";
import { createOffer } from "./sim/offers.mjs";
import { prepareZone } from "./sim/zone-state.mjs";
import { saveFight } from "./sim/fight.mjs";
import { captureRecovery, applyRecovery } from "./sim/recovery.mjs";
import { createWorld } from "./sim/world.mjs";

/** How near the hero must stand to an offer, in metres. */
const REACH = 3;
const OFFER_TITLES = { treasure: "Treasure", shop: "Merchant", elite: "Spoils", event: "Shrine of oaths" };
/** What an event leaves behind, on its own ground: how much rarer than usual, and a rarity that is certain to be there. */
const REWARDS = {
  ambush: { title: "The sealed chest", rarer: 2, text: "The chest is open." },
  champion: { title: "The champion's hoard", rarer: 2, sure: "rare", text: "What it guarded is yours." },
  ring: { title: "The ring's prize", rarer: 3, sure: "rare", text: "Untouched. The ring pays what it owes." },
  vigil: { title: "The vigil's gift", rarer: 2, sure: "rare", text: "The light held. Take what it kept." },
  bell: { title: "The bell's due", rarer: 2, sure: "rare", text: "It answered the bell, and left its due." },
};
const BEGINS = { champion: "It wakes.", ambush: "The seal breaks. They are coming.", ring: "Let nothing touch you.", vigil: "Stay in the light.", bell: "Follow the green marker. Defeat the bell’s champion." };
const LOST = { ring: "The ring is broken. It pays nothing now.", vigil: "The light is out. It pays nothing now." };
/** Gold for a reward when nothing is left to find. */
const CONSOLATION = 40;
/** Raised when items change in a way that an unfinished run should share in. */
const LOOT_VERSION = 3;

/** Pin only the restored floor. The next one must use the generator's current default. */
export function floorForRun(options, data) {
  const restoring = data?.zone && data.floorNumber === options.floor;
  const layoutVersion = restoring ? data.zone.layoutVersion ?? 1 : data?.route === "campaign-v1" ? 5 : undefined;
  const seed = data?.route ? `${data.route}:floor:${options.floor}` : options.seed;
  return generateFloor({ ...options, seed, layoutVersion });
}

export function createSession({ diagnostics, bus = createEventBus(), store = createSaveStore({ storage: null }) } = {}) {
  const meta = createMetaProgression(bus, { currencies: { embers: 0 } });
  const preferences = store.load("preferences", { classId: "warden", subclass: false, relic: "" });
  const scenes = createSceneManager();
  let run = makeRun(), stepping = false, unsaved = false, settling = false, state = null, world = null, message = "", saveTimer = 0, firstFloor = 1, setAside = false, paid = null;
  const active = () => state?.status === "active";
  // The original two-floor victory already awarded this flag. Respect existing winners.
  const expeditionsUnlocked = () => meta.isUnlocked("floor:3");
  const selectedMode = () => preferences.mode === "expedition" && expeditionsUnlocked() ? "expedition" : "campaign";
  const selectable = (depth) => Number.isInteger(depth) && depth >= 1 && depth <= highestDepth(meta);
  const selectedDepth = () => expeditionsUnlocked() && selectable(preferences.depth) ? preferences.depth : 1;
  function selectDepth(depth) {
    if (active() || selectedMode() !== "expedition" || !selectable(depth)) return false;
    preferences.depth = depth;
    saveMeta();
    return true;
  }
  function selectMode(mode) {
    if (active() || (mode !== "campaign" && !(mode === "expedition" && expeditionsUnlocked()))) return false;
    preferences.mode = mode;
    saveMeta();
    return true;
  }
  const portal = () => active() && canUsePortal(world.zone, world.hero, world.floor);
  const itemPool = () => ITEMS.filter((item) => !item.unlock || meta.isUnlocked(item.unlock)).map((item) => item.id);
  let kills = [];

  function makeRun(route = null) {
    return createRoguelikeRun({ bus, saveStore: store, metaProgression: meta, sceneManager: scenes,
      floorGenerator: (options) => floorForRun(options, run.state?.data ?? { route }),
      maxFloors: BOSSES.length, metaCurrency: "embers", metaRewardPerFloor: 0 });
  }

  /**
   * A run is paid for in one write, with all it unlocks, and ended in the next. Should the second fail, `paid` still tells
   * which run it was, so opening it again cannot pay it twice. Ending the run writes the progress once more, without it.
   */
  function saveMeta() {
    if (settling) return;
    store.save("roguelike:meta", { ...meta.serialize(), ...(paid && { paid }) });
    store.save("preferences", preferences);
    bus.emit("vault:saved");
  }

  /** Between two runs: what the web has no place for comes back as embers, and the tree's screen says so once. */
  function settleUp() {
    const returned = settle(meta);
    if (returned) preferences.returned = (preferences.returned ?? 0) + returned;
    saveMeta();
  }

  /** In the middle of a step half of the shots and areas are out of the world's hands, so the save waits for its end. */
  function checkpoint() {
    if (!active()) return;
    unsaved = stepping;
    if (stepping) return;
    const start = diagnostics && performance.now();
    world.hero.level = world.runtime.progression.level;
    world.hero.xp = world.runtime.progression.xp;
    world.data.fight = { ...saveFight(world), kills };
    run.checkpoint(world.data);
    diagnostics?.add("save", start);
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
    const entries = [...metaEntries(meta), ...RELICS.filter(({ id }) => id === data.relic)];
    const { player } = data, stash = meta.getCurrency("stash");
    meta.spend("stash", stash, "run-start");
    player.gold += stash;
    for (const { start: { gold = 0, points = 0, item } = {} } of entries) {
      player.gold += gold;
      player.points += points;
      if (!item) continue;
      const fitting = ITEMS.filter((entry) => (item === "any" || entry.rarity === item) && !player.items.includes(entry.id) && data.itemPool.includes(entry.id) && suitsBuild(entry, { classId: data.classId, entries }));
      const found = pickItem(fitting, createRng(`${seed}:outfit${player.items.length || ""}`));
      if (found) acquire(player, found.id);
    }
  }

  function start({ classId = preferences.classId, seed, floor = 1, fixedRoute = false } = {}) {
    if (!CLASSES.some((entry) => entry.id === classId)) throw new RangeError("Unknown class");
    if (!Number.isInteger(floor) || floor < 1 || floor > BOSSES.length) throw new RangeError("Unknown floor");
    firstFloor = floor;
    const mode = selectedMode();
    // Keep loot, combat rolls and payout IDs independent of the campaign map.
    const route = mode === "campaign" && (seed === undefined || fixedRoute) ? "campaign-v1" : null;
    seed = seed === undefined ? `run:${Date.now().toString(36)}` : String(seed);
    const data = {
      classId, mode, route,
      ...(mode === "expedition" && { depth: selectedDepth() }),
      subclass: meta.isUnlocked(`subclass:${classId}`) &&
        (preferences.subclass === "alternate" ? "alternate" : preferences.subclass === true),
      relic: meta.isUnlocked(preferences.relic) ? preferences.relic : "",
      itemPool: itemPool(),
      loot: LOOT_VERSION,
      softened: Boolean(preferences.softened),
      deeds: { evades: 0 },
      elapsed: 0,
      floorNumber: 0,
      player: { x: 0, z: 0, hp: 0, level: 1, xp: 0, points: 0, nodes: [], items: [], equipment: {}, oaths: [], gold: 0 },
      zone: null,
    };
    paid = null;
    outfit(data, seed);
    saveMeta();
    data.player.hp = buildFor(data, meta).stats.health;
    // The kit generates the first floor before it publishes the new run state.
    run = makeRun(route);
    run.start({ seed, data });
    for (let i = 1; i < floor; i++) run.advanceFloor();
  }

  function enterZone(context) {
    if (context.state.floor < firstFloor) return;
    state = context.state;
    const { data, seed, floor } = state;
    data.mode ??= "legacy";
    // A run from before today's items finds them from its next floor on.
    if (data.loot !== LOOT_VERSION) Object.assign(data, { loot: LOOT_VERSION, itemPool: itemPool() });
    data.deeds ??= { evades: 0 };
    const before = data.fight?.kills;
    // Behind a portal the hero has caught their breath.
    const resumed = data.floorNumber === floor;
    if (!resumed) delete data.fight;
    const build = buildFor(data, meta);
    const legacy = prepareZone(data, context.floor, build,
      createRng(`${seed}:${floor}:contents`), `${seed}:floor:${floor}`);
    message = legacy ? "Your old run was restored at the zone entrance." : "Find the guardian's arena.";
    world?.dispose();
    world = null;
    world = createWorld({ diagnostics, data, floor: context.floor, build, bus, rng: createRng(`${seed}:${floor}:combat`) });
    if (data.mode === "campaign" && (!resumed || !data.recovery)) {
      data.recovery = captureRecovery(world, world.zone.arenaLocked);
    }
    saveTimer = 0;
    // The last kills still count toward a flurry.
    kills = resumed && Array.isArray(before) ? before.filter((time) => Number.isFinite(time) && time <= world.time) : [];
    bus.emit("vault:zone:entered", { floor: context.floor, seed: `${seed}:${floor}`, resumed });
    // Whoever draws them has just cleared the picture.
    for (const area of world.areas) bus.emit("vault:area:created", { ...area });
    checkpoint();
  }
  scenes.add("run", { enter: enterZone });

  function retry() {
    if (!active() || !world.data.awaitingRetry) return false;
    const { data } = state;
    applyRecovery(data, buildFor({ ...data, player: data.recovery.player }, meta).stats.health);
    delete data.awaitingRetry;
    enterZone({ state, floor: world.floor });
    return true;
  }

  for (const name of ["gameOver", "victory"]) scenes.add(name, { enter(context) {
    state = context.state;
    bus.emit("vault:outcome", { victory: name === "victory", floor: state.floor, abandoned: state.details?.reason === "abandoned" });
  } });

  function reward(targetId) {
    const enemy = world.actors.get(targetId);
    if (!enemy || targetId === "hero") return;
    const earned = Math.round(enemy.xp * (1 + world.stats.xpGain));
    const { level, xp } = world.runtime.progression.gain(earned, targetId);
    Object.assign(world.hero, { level, xp });
    const gold = enemy.returned ? 0 : ECONOMY.gold[enemy.boss ? "boss" : enemy.elite ? "elite" : "enemy"];
    world.hero.gold += gold;
    deed("purse", world.hero.gold);
    const { count, seconds } = UNLOCK_RULES.find((rule) => rule.deed === "flurry");
    kills = [...kills.filter((time) => world.time - time <= seconds), world.time].slice(-count);
    deed("flurry", kills.length);
    if (enemy.boss) {
      if ((world.zone.blows ?? 0) === world.zone.blowsAtSeal) deed("untouched", 1);
      world.heal(world.stats.health * Math.max(0, world.stats.guardianHeal), "guardian-defeated");
      unlock("boss", { boss: enemy.id });
      message = "The portal is open.";
    } else if (enemy.returned) message = "It stays down this time.";
    else message = `Enemy defeated. +${earned} XP, +${gold} gold.`;
    // Whoever belongs to an event was guarding its reward and has nothing else.
    if (enemy.elite && !enemy.event) dropSpoils(enemy);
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

  function rewardEvent({ id, kind, x, z, lost }) {
    if (!REWARDS[kind]) return;
    if (lost) {
      message = LOST[kind];
      checkpoint();
      return;
    }
    const { data, zone, floor, build, hero } = world, { text, ...reward } = REWARDS[kind];
    const offer = createOffer({ data, build, floor: floor.floor, offers: zone.offers, ...reward,
      rng: createRng(`${state.seed}:${floor.floor}:event:${id}`), id: `reward:${id}`, kind: "event", point: { x, z } });
    if (offer) zone.offers.push(offer);
    else hero.gold += CONSOLATION;
    message = offer ? text : `Nothing you could use is left in it, only ${CONSOLATION} gold.`;
    checkpoint();
  }

  const unsubscribe = [
    bus.on("vault:event:start", ({ kind }) => {
      message = BEGINS[kind];
      checkpoint();
    }),
    bus.on("vault:event:wave", ({ wave }) => { if (wave > 1) message = "More of them are coming."; }),
    bus.on("vault:event:end", rewardEvent),
    bus.on("vault:arena:sealed", () => {
      world.zone.blowsAtSeal = world.zone.blows ?? 0;
      if (world.data.mode === "campaign") {
        world.data.recovery = captureRecovery(world, true);
        checkpoint();
      }
    }),
    bus.on("vault:gold", ({ gold }) => deed("purse", gold)),
    bus.on("vault:evaded", () => deed("evades", ++world.data.deeds.evades)),
    bus.on("rpg:level:up", ({ ownerId, level }) => {
      if (ownerId !== "hero") return;
      world.hero.points += 1;
      deed("level", level);
    }),
    // A fall is saved like a kill, so closing the page cannot take it back.
    bus.on("rpg:health:depleted", ({ targetId }) => { if (targetId === "hero") checkpoint(); else reward(targetId); }),
    bus.on("vault:enemy:death", checkpoint),
  ];

  /** Whatever a run brings home goes into one write, so none of it is lost or given twice. */
  function payOut(give) {
    world.enemyAttacks.clear();
    paid = state.seed;
    settling = true;
    try { give(); } finally { settling = false; }
    settleUp();
  }

  function finish(victory) {
    payOut(() => {
      meta.grant("embers", earnings(), victory ? "victory" : "death");
      unlock("completion", {});
      if (victory) unlock("victory", {});
      const depth = expeditionDepth(world.data);
      if (victory && depth) meta.unlock(`depth-cleared:${depth.depth}`);
      if (victory && isHarder(world.stats)) deed("ordeals", 1);
      if (!victory) deed("falls", meta.grant("falls", 1, "death"));
      for (const { stash } of metaEntries(meta)) if (stash) meta.grant("stash", Math.min(stash.limit, Math.floor(world.hero.gold * stash.share)), "run-end");
    });
    if (victory) run.advanceFloor();
    else run.die({ reason: "defeated" });
    paid = null;
  }

  const earnings = (abandoned = false) => runEmbers({ floor: state.floor, guardians: state.floor - (world.zone.bossDefeated ? 0 : 1),
    multiplier: world.stats.rewardMultiplier, abandoned, beforeOath: world.data.beforeOath });
  /** Whether anything the player chose makes enemies stronger, faster or better led. */
  const isHarder = (stats) => stats.elites > 0 || [false, true].some((guardian) => Object.values(enemyPower(stats, guardian)).some((power) => power > 1));

  /** Gives the run up. It pays only for the floors and guardians behind it, so starting over is never a shortcut. */
  function abandon() {
    if (!active()) return false;
    const embers = earnings(true);
    payOut(() => { if (embers) meta.grant("embers", embers, "death"); });
    run.die({ reason: "abandoned" });
    paid = null;
    return true;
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

  /** Everything within reach that can still be taken, bought or sworn, nearest first. */
  function offers() {
    if (!active()) return [];
    const { hero, zone } = world;
    const distance = ({ x, z }) => Math.hypot(hero.x - x, hero.z - z);
    return zone.offers.filter((offer) => !offer.closed && distance(offer) < REACH).sort((a, b) => distance(a) - distance(b))
      .map(({ id, kind, title = OFFER_TITLES[kind], choices }) => ({ id, kind, title, mode: OATHS.some((oath) => oath.id === choices[0]?.id) ? "swear" : kind === "shop" ? "buy" : "pick",
        choices: choices.filter((choice) => !zone.bossDefeated || choice.id !== "oath:ember")
          .map((choice) => ({ ...choice, entry: [...ITEMS, ...OATHS].find((entry) => entry.id === choice.id), affordable: hero.gold >= choice.price })) }))
      .filter((offer) => offer.choices.length);
  }

  function takeOffer(offerId, choiceId, { equipNow = false } = {}) {
    const offer = offers().find(({ id }) => id === offerId), choice = offer?.choices.find(({ id }) => id === choiceId);
    if (!choice || choice.taken || !choice.affordable) return false;
    const slot = slotOf(choiceId);
    if (equipNow && (!slot || !canEquip())) return false;
    const saved = world.zone.offers.find(({ id }) => id === offerId);
    saved.choices.find(({ id }) => id === choiceId).taken = true;
    saved.closed = offer.mode !== "buy" || saved.choices.every(({ taken }) => taken);
    world.hero.gold -= choice.price;
    const [effect] = describe(choice.entry).lines;
    if (offer.mode === "swear") swear(choice.entry);
    else {
      acquire(world.hero, choiceId);
      if (equipNow) equip(world.hero, choiceId);
    }
    message = `${offer.mode === "swear" ? "Sworn:" : "Acquired"} ${choice.entry.name}. ${effect}`;
    if (equipNow) message = `Equipped ${choice.entry.name}.`;
    else if (slot && world.hero.equipment && world.hero.equipment[slot] !== choiceId) {
      message = `In backpack: ${choice.entry.name}. Press I for Equipment.`;
    }
    if (saved.event) world.events.close(saved.event);
    refreshBuild();
    bus.emit(offer.mode === "swear" ? "vault:oath" : "vault:item", { kind: offer.kind, id: choiceId });
    return true;
  }

  function swear({ id, boon }) {
    const { hero } = world;
    hero.oaths = [...hero.oaths ?? [], id];
    hero.points += boon.grant?.points ?? 0;
    // Older runs without this record keep the payout they were promised.
    if (boon.effects?.rewardMultiplier) world.data.beforeOath = { floors: state.floor - 1, bonus: boon.effects.rewardMultiplier };
  }

  /** Breaks the seal of the chest in reach. Its guards come at once. */
  const breakSeal = (id) => active() && world.events.begin(id);

  const canEquip = () => active() && Boolean(world.hero.equipment) && world.hero.hp > 0 && !underThreat(world);
  function equipItem(id) {
    if (!canEquip() || !equip(world.hero, id)) return false;
    refreshBuild();
    message = `Equipped ${ITEMS.find((item) => item.id === id).name}.`;
    return true;
  }

  function refreshBuild() {
    world.setBuild(buildFor(world.data, meta));
    checkpoint();
  }

  /** Softer blows are the player's to choose at any time, also in the middle of a run. */
  function soften(on) {
    preferences.softened = on;
    saveMeta();
    if (!active()) return;
    world.data.softened = on;
    refreshBuild();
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

  /** The web between runs. During one nothing in it can change hands. */
  function metaTree() {
    const nodes = ownedNodes(meta), change = (action) => {
      if (active()) return;
      action();
      saveMeta();
    };
    return { tree: META_TREE, owned: nodes.map(({ id }) => id), places: { used: placesUsed(nodes), most: BUILD_LIMIT },
      /** Everything owned as one entry, for its text. */
      whole: metaEntries(meta)[0] ?? null,
      returned: preferences.returned ?? 0,
      available: (node) => !active() && isOpen(nodes, node) && meta.getCurrency("embers") >= node.cost,
      returnable: (node) => !active() && canReturn(nodes, node),
      buy: (node) => change(() => { if (buyNode(meta, node)) delete preferences.returned; }),
      giveBack: (node) => change(() => returnNode(meta, node)),
      reset: () => change(() => returnAll(meta)) };
  }

  function runTree() {
    const { data, hero } = world;
    const tree = runTreeFor(data.classId, data.subclass);
    const available = (node) => hero.points >= (node.cost ?? 1) && canBuyNode(tree, hero.nodes, node.id);
    return { tree, owned: hero.nodes, available, buy(node) {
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

  /** A run that cannot be opened must not keep the player out of the game. It moves to a slot of its own. */
  function restore() {
    firstFloor = 1;
    setAside = false;
    // Read on its own, so that a fault in the permanent progress is never blamed on the run.
    const progress = store.load("roguelike:meta"), last = store.load("roguelike:run");
    if (progress) meta.restore(progress);
    if (progress?.paid && last?.status === "active" && last.seed === progress.paid) store.remove("roguelike:run");
    try {
      const restored = run.restore();
      // A run under way still counts on the tree it began with.
      if (!active()) settleUp();
      return restored;
    } catch (cause) {
      console.warn("The unfinished run could not be opened.", cause);
      store.save("roguelike:set-aside", store.load("roguelike:run"));
      store.remove("roguelike:run");
      run = makeRun();
      world?.dispose();
      state = world = null;
      setAside = true;
      return null;
    }
  }

  function update(dt, intent = {}) {
    if (!active() || world.data.awaitingRetry) return;
    // Runs saved before their time was kept have none, rather than a wrong one.
    if (world.data.elapsed !== undefined) world.data.elapsed += dt;
    stepping = true;
    let result;
    try { result = world.update(dt, intent); } finally { stepping = false; }
    if (unsaved) checkpoint();
    if (result === "dead" && world.data.mode === "campaign") {
      world.data.awaitingRetry = true;
      deed("falls", meta.grant("falls", 1, "death"));
      checkpoint();
      bus.emit("vault:campaign:fall", { floor: state.floor, guardian: world.data.recovery.guardian });
    } else if (result === "dead") finish(false);
    if (result === "played") {
      saveTimer += dt;
      if (saveTimer >= 1) { saveTimer = 0; checkpoint(); }
      if (intent.portal) nextFloor();
    }
    return result;
  }

  return {
    bus, meta, preferences, saveMeta, checkpoint, start, update, offers, takeOffer, breakSeal, soften, relics, equipRelic, nextFloor, abandon, metaTree, runTree,
    restore, retry, equipItem,
    get canEquip() { return canEquip(); },
    get awaitingRetry() { return active() && Boolean(world.data.awaitingRetry); },
    /** Whether the last restore found a run it could not open. */
    get setAside() { return setAside; },
    get state() { return state; },
    get active() { return active(); },
    /** The embers that giving up this run would bring home. */
    get homecoming() { return active() ? earnings(true) : 0; },
    get world() { return world; },
    get message() { return message; },
    selectMode, selectDepth,
    get depth() { return selectedDepth(); },
    get maxDepth() { return expeditionsUnlocked() ? highestDepth(meta) : 0; },
    get mode() { return selectedMode(); },
    get expeditionsUnlocked() { return expeditionsUnlocked(); },
    get maxFloors() { return BOSSES.length; },
    /** The sealed chest in reach, or null. */
    get sealed() { return active() ? world.events.sealed : null; },
    get canEnterPortal() { return portal(); },
    dispose() { unsubscribe.forEach((stop) => stop()); world?.dispose(); meta.dispose(); },
  };
}

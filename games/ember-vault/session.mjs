import { createEventBus } from "../../template/src/core/event-bus.js";
import { createSaveStore } from "../../template/src/core/save-store.js";
import { createSceneManager } from "../../template/src/core/scene-manager.js";
import { createRng } from "../../template/src/procgen/index.js";
import { createRoguelikeRun } from "../../template/src/genres/roguelike/index.js";
import { createMetaProgression } from "../../template/src/rpg/index.js";
import { BOSSES, CLASSES, ITEMS, META_TREE, RUN_TREE } from "./data.mjs";
import { applyEffects, canBuyNode, generateFloor, runTreeFor, unlocksFor } from "./rules.mjs";
import { canUsePortal, generateClassicZone, worldAt } from "./zone.mjs";
import { buildFor, metaNodes } from "./sim/build.mjs";
import { prepareZone } from "./sim/zone-state.mjs";
import { createWorld } from "./sim/world.mjs";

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

  function start({ classId = preferences.classId, seed, floor = 1 } = {}) {
    if (!CLASSES.some((entry) => entry.id === classId)) throw new RangeError("Unknown class");
    if (!Number.isInteger(floor) || floor < 1 || floor > BOSSES.length) throw new RangeError("Unknown floor");
    firstFloor = floor;
    run = makeRun(Math.max(maxFloors(), floor));
    const data = {
      classId,
      subclass: preferences.subclass && meta.isUnlocked(`subclass:${classId}`),
      relic: meta.isUnlocked(preferences.relic) ? preferences.relic : "",
      itemPool: ITEMS.filter((item) => !item.unlock || meta.isUnlocked(item.unlock)).map((item) => item.id),
      floorNumber: 0,
      player: { x: 0, z: 0, hp: 0, level: 1, xp: 0, points: 0, nodes: [], items: [], gold: 0 },
      zone: null,
    };
    data.player.hp = buildFor(data, meta).stats.health;
    run.start({ seed: seed === undefined ? undefined : String(seed), data });
    for (let i = 1; i < floor; i++) run.advanceFloor();
  }

  scenes.add("run", { enter(context) {
    if (context.state.floor < firstFloor) return;
    state = context.state;
    const { data, seed, floor } = state;
    const build = buildFor(data, meta);
    const legacy = prepareZone(data, context.floor, build.stats.enemyMultiplier,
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
    world.hero.gold += enemy.boss ? 6 : 2;
    if (enemy.boss) {
      world.runtime.health.heal("hero", world.stats.health * 0.25, "guardian-defeated");
      unlock("boss", { boss: enemy.id });
      message = "The guardian has fallen. Enter the portal.";
    } else message = `Enemy defeated. +${enemy.xp} XP, +2 gold.`;
  }

  const unsubscribe = [
    bus.on("vault:arena:sealed", () => { message = "The arena seals. Defeat the guardian!"; }),
    bus.on("rpg:level:up", ({ ownerId, level }) => {
      if (ownerId !== "hero") return;
      world.hero.points += 1;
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

  function offer(kind) {
    if (!active() || !["treasure", "shop"].includes(kind)) return null;
    const { hero, zone, floor } = world;
    const point = worldAt(floor[kind]);
    if (zone[kind].claimed || Math.hypot(hero.x - point.x, hero.z - point.z) >= 3) return null;
    const item = ITEMS.find((entry) => entry.id === zone[kind].item);
    const price = kind === "shop" ? 5 : 0;
    return item ? { item, price, affordable: hero.gold >= price } : null;
  }

  function refreshBuild() {
    world.setBuild(buildFor(world.data, meta));
    checkpoint();
  }

  function takeItem(kind) {
    const choice = offer(kind);
    if (!choice?.affordable) return;
    const { item, price } = choice;
    world.hero.gold -= price;
    world.zone[kind].claimed = true;
    if (!world.hero.items.includes(item.id)) {
      world.hero.items.push(item.id);
      message = `Acquired ${item.name}: ${item.description}.`;
    } else message = `Already carrying ${item.name}.`;
    refreshBuild();
    bus.emit("vault:item", { kind, id: item.id });
  }

  function metaTree() {
    const nodes = metaNodes(meta), owned = nodes.map((node) => node.id);
    const difficulty = applyEffects({ enemyMultiplier: 1, rewardMultiplier: 1 }, nodes);
    const available = (node) => canBuyNode(META_TREE, owned, node.id) && meta.getCurrency("embers") >= node.cost;
    return { tree: META_TREE, owned, difficulty, available, buy(node) {
      if (!metaTree().available(node) || !meta.spend("embers", node.cost, "meta-upgrade")) return;
      meta.unlock(`meta:${node.id}`);
      saveMeta();
    } };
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
    bus, meta, preferences, saveMeta, checkpoint, start, update, offer, takeItem, nextFloor, metaTree, runTree,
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

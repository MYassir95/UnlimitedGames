import { createEventBus } from "../../template/src/core/event-bus.js";
import { createGameLoop } from "../../template/src/core/game-loop.js";
import { createInput } from "../../template/src/core/input.js";
import { observeCanvasResize } from "../../template/src/core/resize.js";
import { createSaveStore } from "../../template/src/core/save-store.js";
import { createSceneManager } from "../../template/src/core/scene-manager.js";
import { createCharacterMotion } from "../../template/src/graphics/index.js";
import { createRng } from "../../template/src/procgen/index.js";
import { findPath, createFlowField } from "../../template/src/ai/index.js";
import { createMetaProgression } from "../../template/src/rpg/index.js";
import { createArpgCamera, createArpgRuntime, getPlayerMovement, createPointerRay, pickGround, pickEntity } from "../../template/src/genres/arpg/index.js";
import { createRoguelikeRun } from "../../template/src/genres/roguelike/index.js";
import { createScreenShake } from "../../template/src/vfx/index.js";
import { BOSSES, CLASSES, ITEMS, META_TREE, RELICS, RUN_TREE } from "./data.mjs";
import { applyEffects, canBuyNode, generateFloor, generateLegacyFloor, itemEffects, pickItem, runTreeFor, unlocksFor } from "./rules.mjs";
import { TILE_SIZE, blocked, canUsePortal, cellAt, generateClassicZone, insideArena, migrateLegacyZone, worldAt } from "./zone.mjs";
import { activeNodes, createPassives, enemyScale, healedTo, refundLegacy, runEmbers, scoutedPlaces, shopPrice } from "./passives.mjs";
import { aimDirection, selectAimedTarget } from "./aim.mjs";
import { ENEMY_ATTACKS, enemyKind } from "./attacks.mjs";
import { advanceDodge, advancePlayerAttack, advanceProjectile, areaHits, cancelPlayerAttack, canStandInZone, clearLine, createDodge,
  createEnemyAttack, createHitStop, DODGE, isAttacking, isDodging, isInvulnerable, knockback, leapStep, moveFar, refitBossHealth,
  requestDodge, startDodge, startPlayerAttack, updateEnemyAttack } from "./combat.mjs";
import { counterTargets, createGuard, GUARD, guardBlow, guardState, isOpen, lowerGuard, mayStrike, openEnemy, takeCounter, updateGuard } from "./guard.mjs";
import { createPointerControls, layoutOf, LAYOUTS } from "./controls.mjs";
import { treeView } from "./tree-view.mjs";
import { createCombatEffects } from "./effects.mjs";
import { createGameAudio, readAudioSettings } from "./audio.mjs";
import { drawMinimap } from "./minimap.mjs";
import { planAlcoves } from "./render/scenery.mjs";
import { ROLL } from "./render/figures.mjs";
import { createSmoothing } from "./render/smoothing.mjs";
import { createVaultView } from "./render/view.mjs";
import { HIT_FLASH } from "./visuals.mjs";

/** Working title: the page heading, tab and menu all read it from here. */
const GAME_TITLE = "Ember Vault";
/** Filled in by the site build; "dev" everywhere else. */
const GAME_VERSION = document.querySelector('meta[name="game-version"]')?.content || "dev";

const canvas = document.querySelector("#game");
const overlay = document.querySelector("#overlay");
const hud = document.querySelector("#hud");
const status = document.querySelector("#status");
const map = document.querySelector("#map");
const actions = document.querySelector("#actions");
const message = document.querySelector("#message");
const error = document.querySelector("#error");
const numbers = document.querySelector("#numbers");
const menuButton = document.querySelector("#menu");
const hint = document.querySelector("#hint");
const dodgeMeter = document.querySelector("#dodge");
const blockMeter = document.querySelector("#block");
document.title = GAME_TITLE;
document.querySelector("#title").textContent = GAME_TITLE;
const bus = createEventBus();
const shake = createScreenShake(bus);
const store = createSaveStore({ key: "unlimitedgames:ember-vault", version: 1 });
const meta = createMetaProgression(bus, { currencies: { embers: 0 } });
const scenes = createSceneManager();
const view = openView();
const camera = createArpgCamera({ yaw: 0, pitch: 0.9, distance: 18, far: 300, smoothing: 8 });
const smoothing = createSmoothing();
const input = createInput(canvas, { getSize: () => view.size });
const resize = observeCanvasResize(canvas, { onResize: (size) => view.resize(size) });
let run;
let runtime;
let data;
let floor;
let path = [];
let flow;
let flowKey = "";
let mouseTarget = null;
let dragging = false;
let cursor = null;
let aim = { x: 0, z: 1 };
let velocity = { x: 0, z: 0 };
let animations = new Map();
let deathTimer = 0;
let playerAttack = { cooldown: 0, pending: 0 };
let bufferedAttack = false;
let dodge = createDodge();
let passives = createPassives();
const pointer = createPointerControls();
let routeTimer = 0;
let projectiles = [];
let enemyAttacks = new Map();
let guard = createGuard();
let guardStrike = false;
let hitStop = createHitStop();
let saveTimer = 0;
let hudTimer = 0;
let lastHudKey = "";
let lastMapKey = "";
let lastMessage = "";
let preferences = store.load("preferences", { classId: "warden", subclass: false, relic: "" });
let visualTime = 0;
const flashes = new Map();
const poseOf = (id, alpha = 1) => animations.get(id)?.sample(alpha);
const actorOf = (id) => data?.zone && [...data.zone.enemies, data.zone.boss].find((enemy) => enemy.id === id);
const effects = createCombatEffects({ bus, poseOf, actorOf, weaponOf: () => view.hero });
Object.assign(preferences, readAudioSettings(preferences));
const audio = createGameAudio({ bus, poseOf, actorOf, stepsOf: () => view.hero?.steps ?? null });
audio.apply(preferences);

function openView() {
  try {
    return createVaultView(canvas, { onProgress: (share) => {
      const bar = overlay.querySelector("progress");
      if (bar) bar.value = share;
    } });
  } catch (cause) {
    showFailure("This game needs WebGL 2. Turn on hardware acceleration in your browser settings, or try another browser.");
    throw cause;
  }
}

function showFailure(text) {
  const section = panel("The vault cannot open");
  paragraph(section, text);
}

function setQuality(high) {
  preferences.highEffects = high;
  effects.setEnabled(high);
  view.setQuality(high);
  document.body.classList.toggle("low-effects", !high);
}
setQuality(preferences.highEffects !== false);

function setControls(layout) {
  preferences.controls = layoutOf(layout);
  input.setBindings(LAYOUTS[preferences.controls].bindings);
  pointer.setLayout(preferences.controls);
  path = [];
  mouseTarget = null;
  bufferedAttack = false;
  dodge.wanted = 0;
  guard.wanted = 0;
  const list = overlay.querySelector(".controls");
  if (list) fillControls(list);
  hint.querySelector("p").replaceChildren(...LAYOUTS[preferences.controls].hint.flatMap(([key, action], index) => {
    const name = document.createElement("b");
    name.textContent = key;
    return [index ? " · " : "", name, ` ${action}`];
  }));
}
setControls(preferences.controls);

function warnStorage() {
  if (!store.persistent) error.textContent = `Saving is unavailable; progress lasts only until this page closes. ${store.lastError?.message ?? ""}`;
}

function saveMeta() {
  store.save("roguelike:meta", meta.serialize());
  store.save("preferences", preferences);
  warnStorage();
}

function nodeEntries(tree, prefix) {
  return tree.filter((node) => meta.isUnlocked(`${prefix}${node.id}`));
}

function stats() {
  const hero = CLASSES.find((entry) => entry.id === data.classId);
  const entries = [
    ...activeNodes(meta),
    ...RUN_TREE.filter((node) => data.player.nodes.includes(node.id)),
    ...itemEffects(ITEMS.filter((item) => data.player.items.includes(item.id))),
    ...RELICS.filter((item) => item.id === data.relic),
  ];
  if (data.subclass) entries.push({ effects: hero.subclassBonus });
  return applyEffects({ health: hero.health, damage: hero.damage, range: hero.range, speed: hero.speed, enemyMultiplier: 1, rewardMultiplier: 1,
    ...(hero.shield ? GUARD : {}) }, entries);
}

/** Returns the price of upgrades from the old permanent tree, once no run depends on them. */
function convertOldUpgrades() {
  const embers = refundLegacy(meta);
  if (!embers) return;
  preferences.refundedEmbers = embers;
  saveMeta();
}

function healHero(amount, source) {
  const healing = healedTo(stats(), data.player.hp, amount) - data.player.hp;
  if (healing > 0) runtime.health.heal("hero", healing, source);
}

/** Lands the hero's hit on an enemy, with everything the passives add to it. A counter may also strike the enemies near it. */
function strikeEnemy(target, details, struck = [target]) {
  const p = data.player, attributes = stats();
  const { amount, heal } = passives.strike(attributes, { target, player: p, attack: enemyAttacks.get(target.id), counter: details.counter,
    moving: Math.hypot(velocity.x, velocity.z) > attributes.speed * 0.4 });
  for (const { id } of struck) bus.emit("rpg:damage:request", { targetId: id, attackerId: "hero", amount, ...details });
  if (heal) healHero(heal, "riposte");
}

const hasShield = () => Boolean(CLASSES.find((entry) => entry.id === data.classId).shield);

function checkpoint() {
  if (!data || run.state?.status !== "active") return;
  data.player.level = runtime.progression.level;
  data.player.xp = runtime.progression.xp;
  run.checkpoint(data);
  warnStorage();
}

function unlock(event, context) {
  const roll = createRng(`${run.state.seed}:unlock:${event}`).next;
  for (const id of unlocksFor(event, { ...context, classId: data.classId }, roll)) {
    if (meta.unlock(id)) lastMessage = `Unlocked ${id.replace(":", " ")} for future runs.`;
  }
  saveMeta();
}

function panel(title) {
  overlay.replaceChildren();
  const section = document.createElement("section");
  section.className = "panel";
  const heading = document.createElement("h2");
  heading.textContent = title;
  section.append(heading);
  overlay.append(section);
  return section;
}

function button(parent, label, action, disabled = false) {
  const element = document.createElement("button");
  element.type = "button";
  element.textContent = label;
  element.disabled = disabled;
  element.addEventListener("click", action);
  parent.append(element);
  return element;
}

function paragraph(parent, text) {
  const element = document.createElement("p");
  element.textContent = text;
  parent.append(element);
}

function showLoading() {
  const section = panel(GAME_TITLE);
  section.classList.add("title-panel");
  paragraph(section, "Loading the vault…");
  const bar = document.createElement("progress");
  bar.max = 1;
  bar.value = 0;
  section.append(bar);
}

function qualityChoice(parent) {
  const row = document.createElement("div");
  row.className = "row quality";
  const buttons = [["High", true], ["Low", false]].map(([label, high]) => button(row, `${label} quality`, () => {
    setQuality(high);
    saveMeta();
    mark();
  }));
  const mark = () => buttons.forEach((element, index) => element.setAttribute("aria-pressed", String((index === 0) === preferences.highEffects)));
  mark();
  parent.append(row);
}

function controlsChoice(parent) {
  const row = document.createElement("div");
  row.className = "row layouts";
  const buttons = Object.entries(LAYOUTS).map(([id, { label }]) => [id, button(row, label, () => {
    setControls(id);
    saveMeta();
    mark();
  })]);
  const mark = () => buttons.forEach(([id, element]) => element.setAttribute("aria-pressed", String(id === preferences.controls)));
  mark();
  parent.append(row);
}

function soundChoice(parent) {
  const group = document.createElement("div");
  group.className = "sound";
  for (const [label, key] of [["Music", "musicVolume"], ["Effects", "effectsVolume"]]) {
    const row = document.createElement("label"), name = document.createElement("span"), slider = document.createElement("input");
    name.textContent = label;
    Object.assign(slider, { type: "range", min: 0, max: 100, step: 5, value: Math.round(preferences[key] * 100) });
    slider.addEventListener("input", () => {
      preferences[key] = slider.valueAsNumber / 100;
      audio.apply(preferences);
    });
    slider.addEventListener("change", saveMeta);
    row.append(name, slider);
    group.append(row);
  }
  const mute = button(group, "Mute all sound", () => {
    preferences.muted = !preferences.muted;
    audio.apply(preferences);
    saveMeta();
    mark();
  });
  const mark = () => mute.setAttribute("aria-pressed", String(preferences.muted));
  mark();
  parent.append(group);
}

function fillControls(list) {
  list.replaceChildren(...LAYOUTS[preferences.controls].list.flatMap(([keys, action]) => {
    const term = document.createElement("dt"), detail = document.createElement("dd");
    term.textContent = keys;
    detail.textContent = action;
    return [term, detail];
  }));
}

function controlsList(parent) {
  const list = document.createElement("dl");
  list.className = "controls";
  fillControls(list);
  parent.append(list);
}

function versionText(parent) {
  paragraph(parent, GAME_VERSION);
  parent.lastElementChild.className = "version";
}

function showTitle() {
  hud.hidden = true;
  const section = panel(GAME_TITLE);
  section.classList.add("title-panel");
  button(section, run.state?.status === "active" ? "Continue descent" : "Enter the vault", () => {
    if (run.state?.status === "active") {
      hud.hidden = false;
      overlay.replaceChildren();
    } else showHome();
  }).classList.add("primary");
  controlsChoice(section);
  qualityChoice(section);
  soundChoice(section);
  versionText(section);
}

function showMenu() {
  if (data?.zone && run.state?.status === "active" && !overlay.children.length) {
    const section = panel("Paused");
    section.classList.add("menu-panel");
    button(section, "Resume", () => overlay.replaceChildren()).classList.add("primary");
    controlsList(section);
    controlsChoice(section);
    qualityChoice(section);
    soundChoice(section);
    versionText(section);
  }
}
menuButton.addEventListener("click", showMenu);

function showHint() {
  hint.hidden = Boolean(preferences.dodgeHintSeen);
}
hint.querySelector("button").addEventListener("click", () => {
  preferences.dodgeHintSeen = true;
  hint.hidden = true;
  saveMeta();
});

function showOutcome(victory, floorNumber) {
  hud.hidden = true;
  const section = panel(victory ? "The vault is conquered" : "You have fallen");
  section.classList.add("outcome-panel");
  paragraph(section, victory ? `Victory. You cleared ${floorNumber} floors and carried the embers home.` : `Your descent ended on floor ${floorNumber}. Your embers remain.`);
  button(section, "Return to the sanctuary", () => showHome());
}

function showHome(note = "") {
  hud.hidden = true;
  const section = panel("Prepare the descent");
  if (note) paragraph(section, note);
  paragraph(section, `Embers: ${meta.getCurrency("embers")} · Floors available: ${meta.isUnlocked("floor:3") ? 3 : 2}`);
  const choices = document.createElement("div");
  choices.className = "row classes";
  for (const hero of CLASSES) {
    button(choices, `${hero.name} · ${hero.health} HP · ${hero.damage} damage`, () => {
      preferences.classId = hero.id;
      preferences.subclass = false;
      saveMeta();
      showHome();
    }, preferences.classId === hero.id);
  }
  section.append(choices);
  const selected = CLASSES.find((entry) => entry.id === preferences.classId);
  paragraph(section, `${selected.name}: range ${selected.range}, speed ${selected.speed}.`);
  const options = document.createElement("div");
  options.className = "row";
  if (meta.isUnlocked(`subclass:${selected.id}`)) {
    button(options, `Subclass: ${preferences.subclass ? selected.subclass : "None"}`, () => {
      preferences.subclass = !preferences.subclass;
      saveMeta();
      showHome();
    });
  } else paragraph(options, "Defeat floor 1 to unlock this class's subclass.");
  if (meta.isUnlocked("relic:ember")) {
    button(options, `Relic: ${preferences.relic ? "Ember Sigil" : "None"}`, () => {
      preferences.relic = preferences.relic ? "" : "relic:ember";
      saveMeta();
      showHome();
    });
  } else paragraph(options, "Completing a run may unlock a persistent relic.");
  section.append(options);
  const controls = document.createElement("div");
  controls.className = "row";
  button(controls, "Start run", startRun).classList.add("primary");
  button(controls, "Meta progression", showMetaTree);
  section.append(controls);
}

function showMetaTree() {
  const section = panel(`Meta progression · ${meta.getCurrency("embers")} embers`);
  paragraph(section, "Permanent purchases cannot be refunded. Hardship nodes increase enemy health and damage in exchange for more embers.");
  const owned = nodeEntries(META_TREE, "meta:").map((node) => node.id);
  const difficulty = applyEffects({ enemyMultiplier: 1, rewardMultiplier: 1 }, nodeEntries(META_TREE, "meta:"));
  paragraph(section, `Current enemy strength: ${Math.round(difficulty.enemyMultiplier * 100)}% · Ember reward: ${Math.round(difficulty.rewardMultiplier * 100)}%`);
  treeView(section, { tree: META_TREE, owned, currency: "embers",
    available: (node) => canBuyNode(META_TREE, owned, node.id) && meta.getCurrency("embers") >= node.cost,
    buy: (node) => {
      if (!meta.spend("embers", node.cost, "meta-upgrade")) return;
      meta.unlock(`meta:${node.id}`);
      saveMeta();
      showMetaTree();
    } });
  button(section, "Back", () => showHome());
}

function showRunTree() {
  const section = panel(`Passive tree · ${data.player.points} points`);
  const tree = runTreeFor(data.classId, data.subclass);
  paragraph(section, "One point per level. Nodes require all linked prerequisites; reset the entire tree for free during this run.");
  const hero = CLASSES.find((entry) => entry.id === data.classId);
  const total = stats();
  paragraph(section, `Stats (base → total): Health ${hero.health} → ${total.health} · Damage ${hero.damage} → ${total.damage} · Range ${hero.range} → ${total.range.toFixed(1)} · Speed ${hero.speed} → ${total.speed.toFixed(1)}`);
  const ownedItems = ITEMS.filter((item) => data.player.items.includes(item.id));
  paragraph(section, `Sources: ${data.player.nodes.length} passives · ${nodeEntries(META_TREE, "meta:").length} meta upgrades · Items: ${ownedItems.map((item) => item.name).join(", ") || "none"}${data.subclass ? ` · ${hero.subclass}` : ""}${data.relic ? " · relic" : ""}`);
  const sources = [
    ["Passives", RUN_TREE.filter((node) => data.player.nodes.includes(node.id))],
    ["Meta", nodeEntries(META_TREE, "meta:")],
    ["Items and synergies", itemEffects(ownedItems)],
    ["Subclass", data.subclass ? [{ effects: hero.subclassBonus }] : []],
    ["Relic", RELICS.filter((item) => item.id === data.relic)],
  ];
  for (const [label, entries] of sources) {
    const bonuses = applyEffects({}, entries);
    const details = ["health", "damage", "range", "speed"].filter((key) => bonuses[key])
      .map((key) => `${key} ${bonuses[key] > 0 ? "+" : ""}${Number(bonuses[key].toFixed(2))}`);
    if (details.length) paragraph(section, `${label}: ${details.join(" · ")}`);
  }
  treeView(section, { tree, owned: data.player.nodes, currency: "point",
    available: (node) => data.player.points >= (node.cost ?? 1) && canBuyNode(tree, data.player.nodes, node.id),
    buy: (node) => {
      const previousHealth = stats().health;
      data.player.nodes.push(node.id);
      data.player.points -= node.cost ?? 1;
      updateMaxHealth(previousHealth);
      checkpoint();
      showRunTree();
    } });
  button(section, "Reset all passives (free)", () => {
    const previousHealth = stats().health;
    data.player.points += data.player.nodes.reduce((sum, id) => sum + (RUN_TREE.find((node) => node.id === id)?.cost ?? 1), 0);
    data.player.nodes = [];
    updateMaxHealth(previousHealth);
    checkpoint();
    showRunTree();
  }, data.player.nodes.length === 0);
  button(section, "Close", () => { overlay.replaceChildren(); updateHud(); });
}

function updateMaxHealth(previousHealth) {
  const maximum = stats().health;
  data.player.hp = Math.min(maximum, data.player.hp + Math.max(0, maximum - previousHealth));
  runtime.health.register({ id: "hero", maxHealth: maximum, health: data.player.hp });
}

function startRun() {
  overlay.replaceChildren();
  run = makeRun(meta.isUnlocked("floor:3") ? 3 : 2);
  const hero = CLASSES.find((entry) => entry.id === preferences.classId);
  const initial = {
    classId: hero.id,
    subclass: preferences.subclass && meta.isUnlocked(`subclass:${hero.id}`),
    relic: meta.isUnlocked(preferences.relic) ? preferences.relic : "",
    itemPool: ITEMS.filter((item) => !item.unlock || meta.isUnlocked(item.unlock)).map((item) => item.id),
    floorNumber: 0,
    player: { x: 0, z: 0, hp: hero.health, level: 1, xp: 0, points: 0, nodes: [], items: [], gold: 0 },
    zone: null,
  };
  data = initial;
  const bonuses = stats();
  initial.player.points = bonuses.startPoints ?? 0;
  initial.player.gold = bonuses.startGold ?? 0;
  if (bonuses.startItem) initial.player.items = [pickItem(ITEMS.filter((item) => initial.itemPool.includes(item.id)), { next: Math.random }, bonuses.luck).id];
  initial.player.hp = stats().health;
  run.start({ data: initial });
}

function makeRun(maxFloors = 2) {
  return createRoguelikeRun({ bus, saveStore: store, metaProgression: meta, sceneManager: scenes,
    floorGenerator: generateFloor, maxFloors, metaCurrency: "embers", metaRewardPerFloor: 0 });
}

function newZoneState() {
  const rng = createRng(`${run.state.seed}:${run.state.floor}:contents`);
  const attributes = stats(), foe = enemyScale(attributes), guardian = enemyScale(attributes, true);
  const level = run.state.floor;
  const enemies = floor.encounters.flatMap((pack, packIndex) => pack.cells.map((cell, index) => {
    const elite = (pack.elite || packIndex <= (attributes.elites ?? 0)) && index === 0;
    const hp = (25 + level * 8) * foe.health * (elite ? 1.6 : 1);
    return { id: `${pack.id}-${index}`, ...worldAt(cell), hp, maxHp: hp,
      damage: (5 + level * 2) * foe.damage * (elite ? 1.3 : 1), speed: (1.15 + level * 0.1) * foe.speed,
      xp: elite ? 20 : 12, timer: 0.8, elite };
  }));
  const definition = BOSSES[level - 1];
  const boss = { id: definition.id, ...worldAt(floor.arena.center), hp: definition.health * guardian.health,
    maxHp: definition.health * guardian.health, damage: definition.damage * guardian.damage,
    speed: definition.speed * guardian.speed, xp: definition.xp, timer: 1, boss: true };
  const eligible = ITEMS.filter((item) => data.itemPool.includes(item.id) && !data.player.items.includes(item.id));
  const treasure = pickItem(eligible, rng, attributes.luck);
  const shop = pickItem(eligible.filter((item) => item.id !== treasure?.id), rng, attributes.luck);
  return { layoutVersion: floor.layoutVersion, enemies, boss, bossDefeated: false, arenaLocked: false, explored: [],
    treasure: { item: treasure?.id ?? "", claimed: false }, shop: { item: shop?.id ?? "", claimed: Boolean(attributes.noShop) } };
}

function enterZone(zone, seed) {
  view.enterZone(zone, seed);
  audio.enterZone(planAlcoves(zone, seed).filter(({ kind }) => kind === "brazier"));
}

scenes.add("run", {
  enter(context) {
    floor = context.floor;
    data = context.state.data;
    const isNewFloor = data.floorNumber !== context.state.floor;
    if (!isNewFloor && data.zone && (data.zone.layoutVersion ?? 1) === 1) {
      floor = generateClassicZone({ seed: `${context.state.seed}:floor:${context.state.floor}`, floor: context.state.floor });
      data.zone.layoutVersion = 1;
    }
    if (isNewFloor) {
      data.floorNumber = context.state.floor;
      data.zone = null;
      Object.assign(data.player, worldAt(floor.entrance));
    }
    if (!data.zone) {
      data.zone = newZoneState();
      if (!isNewFloor && data.rooms) {
        const seed = `${context.state.seed}:floor:${context.state.floor}`;
        migrateLegacyZone(data, data.zone, floor, generateLegacyFloor({ seed, floor: context.state.floor }));
        lastMessage = "Your old run was restored at the zone entrance.";
      } else lastMessage = "Find the guardian's arena.";
      delete data.rooms;
      delete data.current;
    }
    refitBossHealth(data.zone.boss, BOSSES[context.state.floor - 1].health * enemyScale(stats(), true).health);
    for (const actor of [data.player, ...data.zone.enemies, data.zone.boss]) {
      if (!canStand(actor.x, actor.z, Boolean(actor.boss && data.zone.arenaLocked))) {
        const cells = [];
        for (let y = 0; y < floor.height; y++) for (let x = 0; x < floor.width; x++) {
          const point = worldAt({ x, y });
          if (canStand(point.x, point.z, Boolean(actor.boss && data.zone.arenaLocked))) cells.push(point);
        }
        cells.sort((a, b) => Math.hypot(a.x - actor.x, a.z - actor.z) - Math.hypot(b.x - actor.x, b.z - actor.z));
        if (!cells.length) throw new Error("Zone contains no safe position for a restored actor");
        Object.assign(actor, cells[0]);
      }
    }
    path = [];
    flow = null;
    flowKey = "";
    mouseTarget = null;
    velocity = { x: 0, z: 0 };
    animations = new Map();
    deathTimer = 0;
    playerAttack = { cooldown: 0, pending: 0 };
    bufferedAttack = false;
    dodge = createDodge();
    passives = createPassives();
    guard = createGuard(stats().guardPoints);
    guardStrike = false;
    blockMeter.hidden = !hasShield();
    pointer.release();
    projectiles = [];
    enemyAttacks = new Map();
    hitStop = createHitStop();
    effects.reset();
    aim = { x: 0, z: 1 };
    lastHudKey = "";
    lastMapKey = "";
    runtime?.dispose();
    runtime = createArpgRuntime({ bus, ownerId: "hero", progression: {
      level: data.player.level, xp: data.player.xp, curve: { baseXp: 24, growth: 1.1 },
    } });
    runtime.health.register({ id: "hero", maxHealth: stats().health, health: Math.min(stats().health, data.player.hp) });
    if (isNewFloor && context.state.floor > 1) healHero(stats().health * (stats().zoneHeal ?? 0), "new-zone");
    for (const enemy of [...data.zone.enemies, data.zone.boss]) {
      runtime.health.register({ id: enemy.id, maxHealth: enemy.maxHp, health: enemy.hp });
    }
    enterZone(floor, `${context.state.seed}:${context.state.floor}`);
    camera.followImmediately({ x: data.player.x, y: 0, z: data.player.z });
    smoothing.snap();
    hud.hidden = false;
    showHint();
    overlay.replaceChildren();
    revealMap();
    if (isNewFloor) for (const place of scoutedPlaces(stats(), floor)) revealMap(place);
    checkpoint();
    updateHud();
  },
});
scenes.add("gameOver", { enter(context) { showOutcome(false, context.state.floor); } });
scenes.add("victory", { enter(context) { audio.play("victory"); showOutcome(true, context.state.floor); } });

bus.on("rpg:health:changed", ({ targetId, health }) => {
  if (!data) return;
  if (targetId === "hero") data.player.hp = health;
  else {
    const enemy = [...data.zone.enemies, data.zone.boss].find((entry) => entry.id === targetId);
    if (enemy) enemy.hp = health;
  }
});
bus.on("rpg:combat:on-hit", ({ targetId, attackerId, amount, direction, projectileKind, blocked = null, counter = false }) => {
  if (!data?.zone) return;
  const target = targetId === "hero" ? data.player : [...data.zone.enemies, data.zone.boss].find((entry) => entry.id === targetId);
  if (!target) return;
  // The shield took it: the hero stands firm and only a little gets through.
  const held = blocked === "block" && target.hp > 0;
  if (!held) animations.get(targetId)?.trigger("hit");
  hitStop.impact({ killing: target.hp <= 0 || counter, heavy: amount >= 25 || Boolean(target.boss) });
  const braced = target.boss && isAttacking(enemyAttacks.get(targetId));
  if (direction && targetId !== "hero" && !braced) knockback(target, direction, moveActor);
  bus.emit("vault:impact", { targetId, attackerId, amount, x: target.x, z: target.z,
    killing: target.hp <= 0, direction, projectileKind, blocked, counter });
  if (targetId !== "hero" && target.hp <= 0) bus.emit("vault:enemy:death", { id: target.id, x: target.x, z: target.z });
  if (!held) flashes.set(targetId, visualTime + HIT_FLASH);
  if (preferences.highEffects) bus.emit("vfx:shake", { magnitude: targetId === "hero" ? (held ? 0.08 : 0.2) : 0.1 + (counter ? 0.08 : 0) + (target.hp <= 0 ? 0.08 : 0) + (target.boss ? 0.06 : 0), duration: 0.2 });
  if (!(view.size.width > 0 && view.size.height > 0)) return;
  const matrix = camera.getViewProjection(view.size.width / view.size.height);
  const x = target.x, y = target.boss ? 3 : 1.8, z = target.z;
  const w = matrix[3] * x + matrix[7] * y + matrix[11] * z + matrix[15];
  if (w <= 0) return;
  const element = document.createElement("span");
  element.className = "damage-number";
  element.textContent = `${Math.ceil(amount)}${counter ? "!" : ""}`;
  element.style.left = `${(1 + (matrix[0] * x + matrix[4] * y + matrix[8] * z + matrix[12]) / w) * 50}%`;
  element.style.top = `${(1 - (matrix[1] * x + matrix[5] * y + matrix[9] * z + matrix[13]) / w) * 50}%`;
  numbers.append(element);
  element.addEventListener("animationend", () => element.remove(), { once: true });
});
bus.on("rpg:level:up", ({ ownerId, level }) => {
  if (ownerId !== "hero") return;
  data.player.points += 1;
  lastMessage = `Level ${level}! Open the passive tree to spend a point.`;
});
bus.on("rpg:health:depleted", ({ targetId }) => {
  if (targetId === "hero") return;
  const enemy = [...data.zone.enemies, data.zone.boss].find((entry) => entry.id === targetId);
  if (!enemy) return;
  enemyAttacks.delete(enemy.id);
  const result = runtime.progression.gain(Math.round(enemy.xp * (1 + (stats().xpGain ?? 0))), targetId);
  data.player.level = result.level;
  data.player.xp = result.xp;
  data.player.gold += enemy.boss ? 6 : 2;
  healHero(stats().killHeal ?? 0, "kill");
  if (enemy.boss) {
    data.zone.bossDefeated = true;
    data.zone.arenaLocked = false;
    healHero(stats().health * Math.max(0, 0.25 + (stats().guardianHeal ?? 0)), "guardian-defeated");
    unlock("boss", { boss: enemy.id });
    lastMessage = "The guardian has fallen. Enter the portal.";
  } else lastMessage = `Enemy defeated. +${enemy.xp} XP, +2 gold.`;
  checkpoint();
  updateHud();
});

bus.on("vault:dodge:evade", () => passives.evaded());

function finishRun(victory) {
  enemyAttacks.clear();
  const reward = runEmbers({ floor: run.state.floor, guardians: run.state.floor - (data.zone.bossDefeated ? 0 : 1), multiplier: stats().rewardMultiplier });
  meta.grant("embers", reward, victory ? "victory" : "death");
  convertOldUpgrades();
  unlock("completion", {});
  if (victory) unlock("victory", {});
  saveMeta();
  if (victory) run.advanceFloor();
  else run.die({ reason: "defeated" });
}

function nextFloor() {
  if (!canUsePortal(data.zone, data.player, floor)) return;
  unlock("floor", { floor: run.state.floor });
  checkpoint();
  if (run.state.floor >= run.state.maxFloors) finishRun(true);
  else {
    audio.play("portal");
    run.advanceFloor();
  }
}

function takeItem(kind) {
  const state = data.zone[kind];
  if (Math.hypot(data.player.x - floor[kind].x * TILE_SIZE, data.player.z - floor[kind].y * TILE_SIZE) > 3) return;
  if (state.claimed) return;
  const price = kind === "shop" ? shopPrice(state) : 0;
  if (data.player.gold < price) return;
  const previousHealth = stats().health;
  data.player.gold -= price;
  state.claimed = true;
  audio.play("item");
  const item = ITEMS.find((entry) => entry.id === state.item);
  if (!data.player.items.includes(item.id)) {
    data.player.items.push(item.id);
    updateMaxHealth(previousHealth);
    lastMessage = `Acquired ${item.name}: ${item.description}.`;
  } else lastMessage = `Already carrying ${item.name}.`;
  if (kind === "shop" && stats().restock && !state.restocked) {
    const left = ITEMS.filter((entry) => data.itemPool.includes(entry.id) && !data.player.items.includes(entry.id) && entry.id !== data.zone.treasure.item);
    const next = pickItem(left, createRng(`${run.state.seed}:${run.state.floor}:restock`), stats().luck);
    if (next) Object.assign(state, { item: next.id, claimed: false, restocked: true });
  }
  checkpoint();
  updateHud();
}

function updateHud() {
  if (!data?.zone || run.state.status !== "active") return;
  const p = data.player;
  updateStatus();
  updateMinimap();
  const cell = cellAt(p.x, p.z);
  const near = (point) => Math.hypot(p.x - point.x * TILE_SIZE, p.z - point.y * TILE_SIZE) < 3;
  const hudKey = JSON.stringify([run.state.floor, cell.x, cell.y, p.points, p.gold, data.zone.treasure.claimed,
    data.zone.shop.claimed, data.zone.shop.item, data.zone.bossDefeated, near(floor.treasure), near(floor.shop), canUsePortal(data.zone, p, floor)]);
  if (hudKey === lastHudKey) return;
  lastHudKey = hudKey;
  actions.replaceChildren();
  button(actions, `Passives (${p.points})`, showRunTree);
  for (const kind of ["treasure", "shop"]) {
    const state = data.zone[kind];
    if (!state.claimed && state.item && Math.hypot(p.x - floor[kind].x * TILE_SIZE, p.z - floor[kind].y * TILE_SIZE) < 3) {
      const item = ITEMS.find((entry) => entry.id === state.item);
      button(actions, `${kind === "shop" ? "Buy" : "Take"} ${item.name}: ${item.description}${kind === "shop" ? ` (${shopPrice(state)} gold)` : ""}`, () => takeItem(kind), kind === "shop" && p.gold < shopPrice(state));
    }
  }
  if (canUsePortal(data.zone, p, floor)) button(actions, run.state.floor === run.state.maxFloors ? "Complete descent" : "Enter portal", nextFloor);
}

function updateMinimap() {
  if (!data?.zone || run.state.status !== "active") return;
  const p = data.player;
  const mapKey = JSON.stringify([p.x, p.z, aim.x, aim.z, globalThis.devicePixelRatio, camera.yaw, data.zone.explored.length, data.zone.bossDefeated]);
  if (mapKey === lastMapKey) return;
  lastMapKey = mapKey;
  let image = map.firstElementChild;
  if (!image) {
    image = document.createElement("canvas");
    image.className = "minimap";
    map.append(image);
  }
  drawMinimap(image, { floor, yaw: camera.yaw, explored: data.zone.explored, bossDefeated: data.zone.bossDefeated,
    player: p, aim });
}

function updateStatus() {
  const p = data.player;
  const maxHealth = stats().health;
  status.replaceChildren();
  const orb = document.createElement("span");
  orb.className = "orb";
  orb.style.setProperty("--fill", `${Math.max(0, p.hp / maxHealth) * 100}%`);
  orb.textContent = Math.ceil(p.hp);
  orb.title = `${Math.ceil(p.hp)} of ${maxHealth} health`;
  const details = document.createElement("div");
  details.className = "stats";
  const line = (tag, text) => {
    const element = document.createElement(tag);
    element.textContent = text;
    details.append(element);
  };
  line("b", `Level ${p.level}`);
  const bar = document.createElement("div"), fill = document.createElement("i");
  bar.className = "xp";
  bar.title = `${p.xp}/${runtime.progression.nextLevelXp} XP`;
  bar.style.setProperty("--fill", `${Math.min(1, p.xp / runtime.progression.nextLevelXp) * 100}%`);
  bar.append(fill);
  details.append(bar);
  line("span", `Zone ${run.state.floor} of ${run.state.maxFloors} · ${p.gold} gold`);
  status.append(orb, details);
  message.textContent = lastMessage;
}

function revealMap(cell = cellAt(data.player.x, data.player.z)) {
  const found = new Set(data.zone.explored), sight = 4 + (stats().sight ?? 0);
  for (let y = Math.max(0, cell.y - sight); y <= Math.min(floor.height - 1, cell.y + sight); y++) {
    for (let x = Math.max(0, cell.x - sight); x <= Math.min(floor.width - 1, cell.x + sight); x++) {
      if (Math.hypot(x - cell.x, y - cell.y) <= sight) found.add(y * floor.width + x);
    }
  }
  data.zone.explored = [...found];
}

function canStand(x, z, arenaBound = false) {
  return canStandInZone(floor, x, z, arenaBound);
}

function moveActor(actor, dx, dz, arenaBound = false) {
  if (canStand(actor.x + dx, actor.z, arenaBound)) actor.x += dx;
  if (canStand(actor.x, actor.z + dz, arenaBound)) actor.z += dz;
}

function routeTo(point) {
  const start = cellAt(data.player.x, data.player.z);
  const goal = cellAt(point.x, point.z);
  const result = findPath(floor, start, goal, { isBlocked: (x, y) => blocked(floor, x, y), smooth: false });
  path = result ? result.slice(1).map(worldAt) : [];
  if (result && canStand(point.x, point.z, data.zone.arenaLocked)) path.push({ x: point.x, z: point.z });
}

/** Walks to a point, straight when nothing is in the way, or as close to it as open ground allows. */
function walkToward(point) {
  const p = data.player, steps = Math.max(1, Math.ceil(Math.hypot(point.x - p.x, point.z - p.z) / 0.25));
  const open = Array.from({ length: steps }, (_, i) => ({ x: p.x + (point.x - p.x) * (i + 1) / steps, z: p.z + (point.z - p.z) * (i + 1) / steps }))
    .map((near) => (canStand(near.x, near.z, data.zone.arenaLocked) ? near : null));
  path = [];
  if (open.every(Boolean)) path = [open.at(-1)];
  else for (const near of open.reverse()) {
    if (near) routeTo(near);
    if (path.length) return;
  }
}

canvas.addEventListener("contextmenu", (event) => event.preventDefault());
function pressPointer(event) {
  if (!pointer.press(event)) return;
  const rect = canvas.getBoundingClientRect();
  const ray = createPointerRay({ ...cursor, width: rect.width, height: rect.height, camera });
  const enemies = [...data.zone.enemies, data.zone.boss].filter((enemy) => enemy.hp > 0)
    .map((enemy) => {
      const radius = enemy.boss ? 1.1 : enemy.elite ? 0.8 : 0.7;
      return { ...enemy, bounds: { min: { x: enemy.x - radius, y: 0, z: enemy.z - radius },
        max: { x: enemy.x + radius, y: enemy.boss ? 3.8 : 2.2, z: enemy.z + radius } } };
    });
  const hit = pickEntity(ray, enemies);
  const point = hit?.entity ?? pickGround(ray);
  if (!point) return;
  mouseTarget = hit?.entity.id ?? null;
  if (mouseTarget) {
    pointer.pickEnemy();
    guardStrike = true;
    routeTo(point);
  } else walkToward(point);
}
canvas.addEventListener("pointerdown", (event) => {
  if (!data?.zone || run.state?.status !== "active" || overlay.children.length) return;
  const rect = canvas.getBoundingClientRect();
  cursor = { x: event.clientX - rect.left, y: event.clientY - rect.top };
  if (event.button === 1 || event.button === 2) {
    dragging = true;
    canvas.setPointerCapture(event.pointerId);
    event.preventDefault();
  } else if (event.button === 0) pressPointer(event);
});
window.addEventListener("pointermove", (event) => {
  const rect = canvas.getBoundingClientRect();
  cursor = { x: event.clientX - rect.left, y: event.clientY - rect.top };
  // Pressing a second mouse button arrives as a move, not as a pointerdown.
  if (event.button === 0 && event.buttons & 1 && dragging && !overlay.children.length) pressPointer(event);
  if (event.button > 0 && event.buttons & 6 && event.buttons & 1) dragging = true;
  if (!(event.buttons & 6)) dragging = false;
  pointer.sync(event);
  if (!dragging) return;
  camera.orbit(event.movementX * 0.008, -event.movementY * 0.008);
  camera.pitch = Math.max(0.45, Math.min(1.35, camera.pitch));
});
for (const name of ["pointerup", "pointercancel", "lostpointercapture"]) {
  canvas.addEventListener(name, () => {
    dragging = false;
    pointer.sync({ buttons: 0 });
  });
}
window.addEventListener("blur", () => {
  dragging = false;
  bufferedAttack = false;
  pointer.release();
});
for (const name of ["keydown", "keyup"]) window.addEventListener(name, (event) => pointer.sync({ shiftKey: event.shiftKey }));
canvas.addEventListener("wheel", (event) => {
  event.preventDefault();
  camera.distance = Math.max(10, Math.min(26, camera.distance + Math.sign(event.deltaY) * 1.5));
}, { passive: false });
window.addEventListener("keydown", (event) => {
  if (event.code === "Escape" && !event.repeat) {
    if (overlay.querySelector(".menu-panel")) overlay.replaceChildren();
    else showMenu();
  }
  // Space also presses a focused button, so a dodge must not reopen the menu that was just closed.
  if (event.code === "Space" && !overlay.children.length) document.activeElement?.blur();
  if (event.code === "KeyR" && !overlay.children.length) {
    camera.yaw = 0;
    camera.pitch = 0.9;
    camera.distance = 18;
  }
});

const GUARD_LESSONS = {
  timed: "Timed block. Strike now for a heavy counter.",
  break: "Shield broken. Dodge until it is back.",
  round: "Round attacks go under the shield. Dodge them.",
  behind: "The shield only covers your front.",
};

/** An enemy's blow reaches the hero: the shield may stop it, take most of it, or be no use against it. */
function takeBlow(enemy, attack, { id, at, area, damage }, attributes) {
  const p = data.player, blow = guardBlow(guard, { damage, from: at === "target" ? enemy : area, hero: p, facing: aim, shape: area.shape }, attributes);
  const { result, reason } = blow, source = { attackerId: enemy.id, attack: id, boss: Boolean(enemy.boss) };
  if (result) bus.emit(`vault:guard:${result}`, { ...source, x: p.x, z: p.z, dx: aim.x, dz: aim.z, share: guardState(guard, attributes).share });
  else if (reason) bus.emit("vault:guard:bypass", { ...source, reason });
  lastMessage = GUARD_LESSONS[result ?? reason] ?? lastMessage;
  if (result === "timed") {
    openEnemy(attack, attributes.openTime);
    hitStop.impact({ heavy: true });
    if (preferences.highEffects) bus.emit("vfx:shake", { magnitude: 0.1, duration: 0.15 });
  } else bus.emit("rpg:damage:request", { targetId: "hero", attackerId: enemy.id, amount: passives.suffer(attributes, p, blow.damage), blocked: result });
}

function update(dt) {
  if (data && run.state?.status === "active" && !overlay.children.length && hitStop.consume(dt)) { smoothing.hold(); return; }
  smoothing.begin(camera.target, visualTime);
  visualTime += dt;
  effects.update(dt);
  shake.update(dt);
  for (const [id, until] of flashes) if (until <= visualTime) flashes.delete(id);
  if (!data || run.state?.status !== "active" || overlay.children.length) {
    pointer.release();
    bufferedAttack = false;
    input.endFrame();
    return;
  }
  smoothing.pose(enemyAttacks, dodge);
  const p = data.player;
  const attributes = stats();
  passives.update(dt);
  const enemies = [...data.zone.enemies, data.zone.boss];
  const motionFor = (id, actor) => {
    if (!animations.has(id)) animations.set(id, createCharacterMotion({ x: actor.x, z: actor.z }));
    return animations.get(id);
  };
  const heroMotion = motionFor("hero", p);
  for (const enemy of enemies) motionFor(enemy.id, enemy);
  if (p.hp <= 0) {
    heroMotion.update({ x: p.x, z: p.z, yaw: Math.atan2(aim.x, aim.z), dead: true }, dt);
    for (const enemy of enemies) motionFor(enemy.id, enemy).update({ x: enemy.x, z: enemy.z,
      yaw: Math.atan2(p.x - enemy.x, p.z - enemy.z), dead: enemy.hp <= 0 }, dt);
    deathTimer -= dt;
    if (deathTimer <= 0) finishRun(false);
    input.endFrame();
    return;
  }
  const rect = canvas.getBoundingClientRect();
  const point = cursor ?? { x: rect.width / 2, y: rect.height * 0.35 };
  // A held cursor can leave the page. Above it there may be no ground, so its top edge counts instead.
  const cursorGround = rect.width > 0 && rect.height > 0
    ? pickGround(createPointerRay({ x: point.x, y: Math.max(0, point.y), width: rect.width, height: rect.height, camera })) : null;
  if (cursorGround) aim = aimDirection(p, cursorGround, aim);
  const toCursor = aim;
  const attackPressed = pointer.takePress() || input.wasActionPressed("attack");
  const holdGround = preferences.controls === "click" && (attackPressed || pointer.attacking || input.isActionDown("attack"));
  if (holdGround) { path = []; mouseTarget = null; }
  const aimedEnemy = mouseTarget && enemies.find((enemy) => enemy.id === mouseTarget && enemy.hp > 0);
  if (!aimedEnemy) {
    if (mouseTarget) path = [];
    mouseTarget = null;
    pointer.dropEnemy();
  }
  routeTimer -= dt;
  if (pointer.walking && !holdGround && cursorGround && routeTimer <= 0) {
    routeTimer = 0.1;
    walkToward(cursorGround);
  }
  if (aimedEnemy) {
    aim = aimDirection(p, aimedEnemy, aim);
    if (path.length && selectAimedTarget(floor, p, aim, [aimedEnemy], attributes.range, data.zone.arenaLocked)) path = [];
  }
  let { x: dx, z: dz } = getPlayerMovement(input, camera.yaw);
  const previousX = p.x;
  const previousZ = p.z;
  if (input.wasActionPressed("dodge")) requestDodge(dodge);
  if (startDodge(dodge, dx || dz ? { x: dx, z: dz } : toCursor)) {
    // A blow that has not landed yet is given up for the dodge; one that has only loses its follow-through.
    cancelPlayerAttack(playerAttack);
    path = [];
    if (!pointer.holdingEnemy) mouseTarget = null;
    bus.emit("vault:dodge:start", { x: p.x, z: p.z, dx: dodge.dx, dz: dodge.dz, duration: DODGE.duration });
  }
  const dodging = isDodging(dodge), shielded = hasShield(), blockHeld = shielded && input.isActionDown("block");
  let raisedNow = false;
  if (shielded) {
    raisedNow = updateGuard(guard, dt, { pressed: input.wasActionPressed("block"), held: blockHeld, busy: dodging, swinging: playerAttack.cooldown > 0 }, attributes);
    if (raisedNow) {
      cancelPlayerAttack(playerAttack);
      bufferedAttack = false;
      guardStrike = false;
      bus.emit("vault:guard:raise", { x: p.x, z: p.z, dx: aim.x, dz: aim.z, timed: guard.timed });
    }
  }
  const pace = attributes.speed * (guard.raised ? attributes.blockSpeed : 1);
  if (dx || dz) { path = []; mouseTarget = null; }
  else if (path.length) {
    const target = path[0];
    const distance = Math.hypot(target.x - p.x, target.z - p.z);
    if (distance < 0.15) path.shift();
    else { dx = (target.x - p.x) / distance; dz = (target.z - p.z) / distance; }
  }
  const response = 1 - Math.exp(-12 * dt);
  velocity.x += (dx * pace - velocity.x) * response;
  velocity.z += (dz * pace - velocity.z) * response;
  const rolled = advanceDodge(dodge, dt);
  if (dodging) {
    velocity = { x: dodge.dx * attributes.speed, z: dodge.dz * attributes.speed };
    moveFar(p, { x: dodge.dx, z: dodge.dz }, rolled, moveActor, data.zone.arenaLocked);
  }
  let stepX = velocity.x * dt, stepZ = velocity.z * dt;
  if (path.length) {
    const distance = Math.hypot(path[0].x - p.x, path[0].z - p.z);
    const step = Math.hypot(stepX, stepZ);
    if (step > distance && step > 0) { stepX *= distance / step; stepZ *= distance / step; }
  }
  if (!dodging) moveActor(p, stepX, stepZ, data.zone.arenaLocked);
  if (!data.zone.bossDefeated && !data.zone.arenaLocked && insideArena(floor, p)) {
    data.zone.arenaLocked = true;
    path = [];
    routeTimer = 0;
    lastMessage = "The arena seals. Defeat the guardian!";
  }
  if (advancePlayerAttack(playerAttack, dt)) {
    if (data.classId === "warden") {
      const target = selectAimedTarget(floor, p, aim, enemies, attributes.range, data.zone.arenaLocked);
      if (target) {
        const counter = takeCounter(enemyAttacks.get(target.id));
        const struck = counter ? counterTargets(target, enemies, attributes.counterArea)
          .filter((enemy) => enemy === target || ((!enemy.boss || data.zone.arenaLocked) && clearLine(floor, target, enemy))) : [target];
        if (counter) bus.emit("vault:guard:counter", { targetId: target.id, struck: struck.map(({ id }) => id), x: target.x, z: target.z });
        strikeEnemy(target, { direction: { ...aim }, counter }, struck);
      }
    } else {
      const target = selectAimedTarget(floor, p, aim, enemies, attributes.range, data.zone.arenaLocked);
      const direction = target ? aimDirection(p, target, aim) : aim;
      const projectile = { kind: data.classId, x: p.x, z: p.z, dx: direction.x, dz: direction.z,
        speed: 18, range: attributes.range, remaining: attributes.range };
      projectiles.push(projectile);
      bus.emit("vault:projectile:spawn", { ...projectile });
    }
  }
  bufferedAttack ||= attackPressed && !raisedNow;
  guardStrike &&= Boolean(mouseTarget);
  // Behind the shield only a new press or a newly picked enemy strikes; a button that is merely still down waits.
  const guarding = shielded && (guard.raised || (blockHeld && guard.broken <= 0));
  const wantsAttack = guarding ? mayStrike(guard, attributes) && (bufferedAttack || guardStrike)
    : pointer.attacking || input.isActionDown("attack") || bufferedAttack || mouseTarget;
  if (!isDodging(dodge) && wantsAttack && playerAttack.cooldown <= 0) {
    const target = selectAimedTarget(floor, p, aim, enemies, attributes.range, data.zone.arenaLocked);
    if (target || !mouseTarget) {
      lowerGuard(guard);
      startPlayerAttack(playerAttack);
      bufferedAttack = false;
      guardStrike = false;
      heroMotion.trigger("attack");
      bus.emit("vault:attack:start", { attackerId: "hero", classId: data.classId });
    } else if (aimedEnemy && !path.length) {
      routeTo(aimedEnemy);
    }
  }
  projectiles = projectiles.filter((projectile) => {
    const result = advanceProjectile(projectile, dt, floor, enemies, data.zone.arenaLocked);
    bus.emit("vault:projectile:move", { ...projectile });
    if (result?.type === "hit") {
      strikeEnemy(result.target, { direction: { x: projectile.dx, z: projectile.dz }, projectileKind: projectile.kind });
    }
    return !result;
  });
  const playerCell = cellAt(p.x, p.z);
  const key = `${playerCell.x},${playerCell.y}`;
  if (key !== flowKey) {
    flowKey = key;
    flow = createFlowField(floor, playerCell, { isBlocked: (x, y) => blocked(floor, x, y) });
  }
  for (const enemy of enemies) {
    const enemyMotion = motionFor(enemy.id, enemy);
    if (enemy.hp <= 0 || (enemy.boss && !data.zone.arenaLocked)) {
      enemyMotion.update({ x: enemy.x, z: enemy.z, yaw: Math.atan2(p.x - enemy.x, p.z - enemy.z), dead: enemy.hp <= 0 }, dt);
      continue;
    }
    let x = p.x - enemy.x;
    let z = p.z - enemy.z;
    const distance = Math.hypot(x, z);
    let attack = enemyAttacks.get(enemy.id);
    if (distance > 16 && !enemy.boss && !isAttacking(attack)) {
      enemyMotion.update({ x: enemy.x, z: enemy.z, yaw: Math.atan2(x, z) }, dt);
      continue;
    }
    if (!attack) {
      attack = createEnemyAttack(Math.max(0, enemy.timer ?? 0));
      enemyAttacks.set(enemy.id, attack);
    }
    if (!isAttacking(attack) && !isOpen(attack) && distance > 1) {
      const current = cellAt(enemy.x, enemy.z);
      if (enemy.waypoint && Math.hypot(enemy.waypoint.x - enemy.x, enemy.waypoint.z - enemy.z) < 0.15) delete enemy.waypoint;
      if (!enemy.waypoint) {
        const next = flow.nextStep(current.x, current.y);
        if (next) enemy.waypoint = worldAt(next);
      }
      if (enemy.waypoint) {
        const waypoint = enemy.waypoint;
        x = waypoint.x - enemy.x;
        z = waypoint.z - enemy.z;
      }
      const length = Math.hypot(x, z);
      const step = Math.min(enemy.speed * dt, distance - 1);
      if (length > 0) moveActor(enemy, x / length * step, z / length * step, Boolean(enemy.boss));
    }
    const { rest, attacks } = ENEMY_ATTACKS[enemyKind(enemy)];
    const event = updateEnemyAttack(attack, dt, { attacks, rest, enemy, target: p, canStart: clearLine(floor, enemy, p) });
    enemy.timer = attack.cooldown;
    if (event === "start") {
      delete enemy.waypoint;
      bus.emit("vault:attack:start", { attackerId: enemy.id, boss: Boolean(enemy.boss), attack: attack.attack.id,
        windup: attack.windup, x: enemy.x, z: enemy.z });
    }
    if (event === "swing") enemyMotion.trigger("attack");
    const leap = leapStep(attack, dt);
    if (leap) {
      const direction = attack.attack.leap === "target" ? aimDirection(enemy, attack.area, attack.area) : { x: attack.area.dx, z: attack.area.dz };
      moveFar(enemy, direction, leap, moveActor, Boolean(enemy.boss));
    }
    if (event === "impact") {
      const { attack: { id, damage, at }, area } = attack;
      bus.emit("vault:attack:strike", { attackerId: enemy.id, attack: id, boss: Boolean(enemy.boss), area: { ...area } });
      if (areaHits(floor, area, p)) {
        if (isInvulnerable(dodge)) bus.emit("vault:dodge:evade", { attackerId: enemy.id, attack: id });
        else takeBlow(enemy, attack, { id, at, area, damage: enemy.damage * damage }, attributes);
      }
      if (p.hp <= 0) deathTimer = 0.75;
    }
    const facing = isOpen(attack) ? enemyMotion.sample().yaw : attack.area ? Math.atan2(attack.area.dx, attack.area.dz) : Math.atan2(p.x - enemy.x, p.z - enemy.z);
    enemyMotion.update({ x: enemy.x, z: enemy.z, yaw: facing, dead: enemy.hp <= 0 }, dt);
    if (p.hp <= 0) break;
  }
  const facing = isDodging(dodge) ? { x: dodge.dx, z: dodge.dz } : aim;
  heroMotion.update({ x: p.x, z: p.z, yaw: Math.atan2(facing.x, facing.z) }, dt);
  dodgeMeter.style.setProperty("--fill", `${(1 - dodge.cooldown / DODGE.cooldown) * 100}%`);
  dodgeMeter.classList.toggle("waiting", dodge.cooldown > 0);
  if (shielded) {
    const { share, broken, raised } = guardState(guard, attributes);
    blockMeter.style.setProperty("--fill", `${share * 100}%`);
    blockMeter.style.color = broken ? "#8d867b" : raised ? "#fff1d8" : "#cfc5b6";
  }
  const moved = Math.hypot(p.x - previousX, p.z - previousZ);
  if (moved) revealMap();
  camera.follow({
    x: p.x + (moved ? (p.x - previousX) / moved * 0.5 : 0),
    y: 0,
    z: p.z + (moved ? (p.z - previousZ) / moved * 0.5 : 0),
  });
  camera.update(dt);
  updateMinimap();
  saveTimer += dt;
  hudTimer += dt;
  if (saveTimer >= 1) { saveTimer = 0; checkpoint(); }
  if (hudTimer >= 0.25) { hudTimer = 0; updateHud(); }
  input.endFrame();
}

function render(alpha) {
  const target = camera.target, drawn = smoothing.sample(alpha, target, visualTime);
  audio.frame({ x: target.x, z: target.z, yaw: camera.yaw, paused: !hud.hidden && overlay.children.length > 0,
    boss: run.state?.status === "active" && Boolean(data?.zone?.arenaLocked) && !data.zone.bossDefeated && data.player.hp > 0 });
  const sway = preferences.highEffects && shake.trauma > 0 ? 0.15 : 0;
  camera.setTarget({ x: drawn.target.x + shake.offset.x * sway, y: drawn.target.y + shake.offset.y * sway, z: drawn.target.z + shake.offset.z * sway });
  const shots = projectiles.map((shot) => smoothing.projectile(shot, data?.player.hp > 0 ? drawn.alpha : 1));
  const rolled = smoothing.dodge(dodge, drawn.alpha);
  view.render({ source: camera, data, time: drawn.time, alpha: drawn.alpha, flashes, animations, projectiles: shots, enemyAttacks: smoothing.attacks(enemyAttacks, drawn.alpha),
    guard: guard.raised && data?.player.hp > 0 ? { parried: guard.parried } : null,
    dodge: rolled < DODGE.duration * ROLL.fade[2] ? { progress: rolled / DODGE.duration, yaw: Math.atan2(dodge.dx, dodge.dz) } : null,
    drawEffects: (batch) => effects.render(batch, camera.getViewProjection(view.size.width / view.size.height), { alpha: drawn.alpha, projectiles: shots }) });
  camera.setTarget(target);
}

showLoading();
try {
  await view.ready;
} catch (cause) {
  showFailure("Some of the game's files did not load. Check your connection and reload the page.");
  throw cause;
}
run = makeRun();
run.restore();
if (run.state?.status !== "active") convertOldUpgrades();
if (!data?.zone) {
  // The menu needs a room behind it before any run exists.
  const hall = generateFloor({ seed: "threshold", floor: 1 });
  enterZone(hall, "threshold");
  camera.followImmediately({ ...worldAt(hall.entrance), y: 0 });
}
showTitle();
warnStorage();
const loop = createGameLoop({ update, render });
loop.start();
audio.load();
window.addEventListener("pagehide", () => {
  checkpoint();
  loop.stop();
  resize.dispose();
  input.dispose();
  runtime?.dispose();
  effects.dispose();
  audio.dispose();
  shake.dispose();
  meta.dispose();
  view.dispose();
}, { once: true });

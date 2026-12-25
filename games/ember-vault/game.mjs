import { createEventBus } from "../../template/src/core/event-bus.js";
import { createGameLoop } from "../../template/src/core/game-loop.js";
import { createInput } from "../../template/src/core/input.js";
import { observeCanvasResize } from "../../template/src/core/resize.js";
import { createSaveStore } from "../../template/src/core/save-store.js";
import { createSceneManager } from "../../template/src/core/scene-manager.js";
import { createRenderer } from "../../template/src/graphics/index.js";
import { createRng } from "../../template/src/procgen/index.js";
import { createMetaProgression } from "../../template/src/rpg/index.js";
import { ARPG_INPUT_BINDINGS, createArpgCamera, createArpgRuntime } from "../../template/src/genres/arpg/index.js";
import { createRoguelikeRun } from "../../template/src/genres/roguelike/index.js";
import { BOSSES, CLASSES, ITEMS, META_TREE, RELICS, RUN_TREE } from "./data.mjs";
import { applyEffects, canBuyNode, generateFloor, itemEffects, pickItem, runTreeFor, unlocksFor } from "./rules.mjs";
import { treeView } from "./tree-view.mjs";

const canvas = document.querySelector("#game");
const overlay = document.querySelector("#overlay");
const hud = document.querySelector("#hud");
const status = document.querySelector("#status");
const map = document.querySelector("#map");
const actions = document.querySelector("#actions");
const message = document.querySelector("#message");
const error = document.querySelector("#error");
const bus = createEventBus();
const store = createSaveStore({ key: "unlimitedgames:ember-vault", version: 1 });
const meta = createMetaProgression(bus, { currencies: { embers: 0 } });
const scenes = createSceneManager();
const renderer = createRenderer(canvas);
const camera = createArpgCamera({ yaw: 0, distance: 18, smoothing: 8 });
const input = createInput(canvas, { bindings: ARPG_INPUT_BINDINGS, getSize: () => renderer.size });
const resize = observeCanvasResize(canvas, { onResize: (size) => renderer.resize(size) });
let run;
let runtime;
let data;
let floor;
let room;
let attackTimer = 0;
let saveTimer = 0;
let hudTimer = 0;
let lastMessage = "";
let preferences = store.load("preferences", { classId: "warden", subclass: false, relic: "" });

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
    ...nodeEntries(META_TREE, "meta:"),
    ...RUN_TREE.filter((node) => data.player.nodes.includes(node.id)),
    ...itemEffects(ITEMS.filter((item) => data.player.items.includes(item.id))),
    ...RELICS.filter((item) => item.id === data.relic),
  ];
  if (data.subclass) entries.push({ effects: hero.subclassBonus });
  return applyEffects({ health: hero.health, damage: hero.damage, range: hero.range, speed: hero.speed, enemyMultiplier: 1, rewardMultiplier: 1 }, entries);
}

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

function showHome(note = "") {
  hud.hidden = true;
  const section = panel("Prepare the descent");
  if (note) paragraph(section, note);
  paragraph(section, `Embers: ${meta.getCurrency("embers")} · Floors available: ${meta.isUnlocked("floor:3") ? 3 : 2}`);
  const choices = document.createElement("div");
  choices.className = "row";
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
  button(controls, "Start run", startRun);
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
    rooms: {}, current: "0,0",
  };
  data = initial;
  initial.player.hp = stats().health;
  run.start({ data: initial });
}

function makeRun(maxFloors = 2) {
  return createRoguelikeRun({ bus, saveStore: store, metaProgression: meta, sceneManager: scenes,
    floorGenerator: generateFloor, maxFloors, metaCurrency: "embers", metaRewardPerFloor: 0 });
}

function newRoomState(definition) {
  const rng = createRng(`${run.state.seed}:${run.state.floor}:${definition.id}`);
  const multiplier = stats().enemyMultiplier;
  const level = run.state.floor;
  let enemies = [];
  if (definition.type === "combat") {
    enemies = Array.from({ length: 2 + level }, (_, index) => ({
      id: `enemy-${index}`, x: rng.int(-4, 4), z: rng.int(-4, 4),
      hp: (25 + level * 8) * multiplier, maxHp: (25 + level * 8) * multiplier,
      damage: (5 + level * 2) * multiplier, speed: 1.15 + level * 0.1, xp: 12, timer: 0.8, color: "#b9574a",
    }));
  } else if (definition.type === "boss") {
    const boss = BOSSES[level - 1];
    enemies = [{ id: boss.id, x: 0, z: -3, hp: boss.health * multiplier, maxHp: boss.health * multiplier,
      damage: boss.damage * multiplier, speed: boss.speed, xp: boss.xp, timer: 1, color: boss.color }];
  }
  const eligible = ITEMS.filter((item) => data.itemPool.includes(item.id) && !data.player.items.includes(item.id));
  return { visited: true, enemies, item: ["treasure", "shop"].includes(definition.type) ? pickItem(eligible, rng)?.id ?? "" : "", claimed: false };
}

function enterRoom(id) {
  data.current = id;
  data.player.x = 0;
  data.player.z = 3;
  room = floor.rooms.find((entry) => entry.id === id);
  data.rooms[id] ??= newRoomState(room);
  data.rooms[id].visited = true;
  registerRoom();
  lastMessage = `${room.type.toUpperCase()} chamber. ${room.type === "boss" ? "Defeat the guardian." : "Clear enemies to travel."}`;
  checkpoint();
  updateHud();
}

function registerRoom() {
  for (const enemy of data.rooms[data.current].enemies) {
    runtime.health.register({ id: enemy.id, maxHealth: enemy.maxHp, health: enemy.hp });
  }
}

scenes.add("run", {
  enter(context) {
    floor = context.floor;
    data = context.state.data;
    const isNewFloor = data.floorNumber !== context.state.floor;
    if (isNewFloor) {
      data.floorNumber = context.state.floor;
      data.rooms = {};
      data.current = "0,0";
      data.player.x = 0;
      data.player.z = 3;
    }
    runtime?.dispose();
    runtime = createArpgRuntime({ bus, ownerId: "hero", progression: {
      level: data.player.level, xp: data.player.xp, curve: { baseXp: 24, growth: 1.1 },
    } });
    runtime.health.register({ id: "hero", maxHealth: stats().health, health: data.player.hp });
    camera.followImmediately({ x: data.player.x, y: 0, z: data.player.z });
    hud.hidden = false;
    overlay.replaceChildren();
    if (isNewFloor || !data.rooms[data.current]) enterRoom(data.current);
    else {
      room = floor.rooms.find((entry) => entry.id === data.current);
      registerRoom();
      lastMessage = "Run restored.";
      updateHud();
    }
  },
});
scenes.add("gameOver", { enter(context) { showHome(`You fell on floor ${context.state.floor}. The run is over.`); } });
scenes.add("victory", { enter(context) { showHome(`Victory! You cleared ${context.state.floor} floors.`); } });

bus.on("rpg:health:changed", ({ targetId, health }) => {
  if (!data) return;
  if (targetId === "hero") data.player.hp = health;
  else {
    const enemy = data.rooms[data.current]?.enemies.find((entry) => entry.id === targetId);
    if (enemy) enemy.hp = health;
  }
});
bus.on("rpg:level:up", ({ ownerId, level }) => {
  if (ownerId !== "hero") return;
  data.player.points += 1;
  lastMessage = `Level ${level}! Open the passive tree to spend a point.`;
});
bus.on("rpg:health:depleted", ({ targetId }) => {
  if (targetId === "hero") return;
  const enemy = data.rooms[data.current].enemies.find((entry) => entry.id === targetId);
  if (!enemy) return;
  const result = runtime.progression.gain(enemy.xp, targetId);
  data.player.level = result.level;
  data.player.xp = result.xp;
  data.player.gold += room.type === "boss" ? 6 : 2;
  const cleared = data.rooms[data.current].enemies.every((entry) => entry.hp <= 0);
  if (cleared) runtime.health.heal("hero", stats().health * 0.25, "room-clear");
  if (room.type === "boss") unlock("boss", { boss: enemy.id });
  else lastMessage = cleared ? "Room cleared. Restored 25% health." : `Enemy defeated. +${enemy.xp} XP, +2 gold.`;
  checkpoint();
  updateHud();
});

function finishRun(victory) {
  const reward = Math.floor(run.state.floor * 3 * stats().rewardMultiplier);
  meta.grant("embers", reward, victory ? "victory" : "death");
  unlock("completion", {});
  if (victory) unlock("victory", {});
  saveMeta();
  if (victory) run.advanceFloor();
  else run.die({ reason: "defeated" });
}

function nextFloor() {
  unlock("floor", { floor: run.state.floor });
  checkpoint();
  if (run.state.floor >= run.state.maxFloors) finishRun(true);
  else run.advanceFloor();
}

function takeItem() {
  const state = data.rooms[data.current];
  if (state.claimed) return;
  const price = room.type === "shop" ? 5 : 0;
  if (data.player.gold < price) return;
  const previousHealth = stats().health;
  data.player.gold -= price;
  state.claimed = true;
  const item = ITEMS.find((entry) => entry.id === state.item);
  if (!data.player.items.includes(item.id)) {
    data.player.items.push(item.id);
    updateMaxHealth(previousHealth);
    lastMessage = `Acquired ${item.name}: ${item.description}.`;
  } else lastMessage = `Already carrying ${item.name}.`;
  checkpoint();
  updateHud();
}

function updateHud() {
  if (!data || !room || run.state.status !== "active") return;
  const p = data.player;
  const state = data.rooms[data.current];
  updateStatus();
  map.replaceChildren();
  const visible = floor.rooms.filter((entry) => data.rooms[entry.id]?.visited || room.neighbors.includes(entry.id));
  const minX = Math.min(...visible.map((entry) => entry.x));
  const minY = Math.min(...visible.map((entry) => entry.y));
  for (const entry of visible) {
    const cell = document.createElement("span");
    cell.className = `map-cell${entry.id === room.id ? " current" : ""}`;
    cell.style.gridColumn = entry.x - minX + 1;
    cell.style.gridRow = entry.y - minY + 1;
    cell.textContent = data.rooms[entry.id]?.visited ? ({ start: "S", combat: "·", treasure: "T", shop: "$", boss: "B" }[entry.type]) : "?";
    cell.title = data.rooms[entry.id]?.visited ? entry.type : "Unexplored";
    map.append(cell);
  }
  actions.replaceChildren();
  button(actions, `Passives (${p.points})`, showRunTree);
  const cleared = state.enemies.every((enemy) => enemy.hp <= 0);
  if (!cleared) return;
  if ((room.type === "treasure" || room.type === "shop") && !state.claimed && state.item) {
    const item = ITEMS.find((entry) => entry.id === state.item);
    button(actions, `${room.type === "shop" ? "Buy" : "Take"} ${item.name} [${item.rarity ?? "common"}]: ${item.description}${room.type === "shop" ? " (5 gold)" : ""}`, takeItem, room.type === "shop" && p.gold < 5);
  }
  if (room.type === "boss") button(actions, run.state.floor === run.state.maxFloors ? "Finish run" : "Descend", nextFloor);
  for (const id of room.neighbors) {
    const next = floor.rooms.find((entry) => entry.id === id);
    const direction = next.x > room.x ? "East" : next.x < room.x ? "West" : next.y > room.y ? "South" : "North";
    button(actions, direction, () => enterRoom(id));
  }
}

function updateStatus() {
  const p = data.player;
  status.textContent = `Floor ${run.state.floor}/${run.state.maxFloors} · ${room.type} · HP ${Math.ceil(p.hp)}/${stats().health} · Lv ${p.level} (${p.xp}/${runtime.progression.nextLevelXp} XP) · Gold ${p.gold}`;
  message.textContent = lastMessage;
}

function update(dt) {
  if (!data || run.state?.status !== "active" || overlay.children.length) { input.endFrame(); return; }
  const p = data.player;
  const attributes = stats();
  let dx = Number(input.isActionDown("moveRight")) - Number(input.isActionDown("moveLeft"));
  let dz = Number(input.isActionDown("moveDown")) - Number(input.isActionDown("moveUp"));
  const length = Math.hypot(dx, dz);
  if (length) { dx /= length; dz /= length; }
  p.x = Math.max(-6, Math.min(6, p.x + dx * attributes.speed * dt));
  p.z = Math.max(-6, Math.min(6, p.z + dz * attributes.speed * dt));
  attackTimer -= dt;
  const enemies = data.rooms[data.current].enemies;
  if (input.isActionDown("attack") && attackTimer <= 0) {
    const target = enemies.filter((enemy) => enemy.hp > 0)
      .sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
    if (target && Math.hypot(target.x - p.x, target.z - p.z) <= attributes.range) {
      attackTimer = 0.4;
      bus.emit("rpg:damage:request", { targetId: target.id, attackerId: "hero", amount: attributes.damage });
    }
  }
  for (const enemy of enemies) {
    if (enemy.hp <= 0) continue;
    const x = p.x - enemy.x;
    const z = p.z - enemy.z;
    const distance = Math.hypot(x, z);
    if (distance > 1 && distance > 0) {
      const step = Math.min(enemy.speed * dt, distance - 1);
      enemy.x += x / distance * step;
      enemy.z += z / distance * step;
    }
    enemy.timer -= dt;
    if (distance <= 1.2 && enemy.timer <= 0) {
      enemy.timer = 1;
      bus.emit("rpg:damage:request", { targetId: "hero", attackerId: enemy.id, amount: enemy.damage });
      if (p.hp <= 0) { finishRun(false); input.endFrame(); return; }
    }
  }
  camera.follow({ x: p.x, y: 0, z: p.z });
  camera.update(dt);
  saveTimer += dt;
  hudTimer += dt;
  if (saveTimer >= 1) { saveTimer = 0; checkpoint(); }
  if (hudTimer >= 0.25) { hudTimer = 0; updateStatus(); }
  input.endFrame();
}

function render() {
  if (!renderer.beginFrame("#14131a", camera) || !data || !room) return;
  const box = (x, y, z, width, height, depth, color) => renderer.drawBox({ x, y, z, width, height, depth }, color);
  box(0, -0.3, 0, 14, 0.5, 14, "#403b3a");
  for (let i = -6; i <= 6; i += 2) {
    box(i, -0.035, 0, 0.035, 0.02, 14, "#625850");
    box(0, -0.035, i, 14, 0.02, 0.035, "#625850");
  }
  box(-7, 0.8, 0, 0.3, 1.6, 14, "#66554e");
  box(7, 0.8, 0, 0.3, 1.6, 14, "#66554e");
  box(0, 0.8, -7, 14, 1.6, 0.3, "#66554e");
  box(0, 0.8, 7, 14, 1.6, 0.3, "#66554e");
  box(data.player.x, 0.7, data.player.z, 0.8, 1.4, 0.8, CLASSES.find((entry) => entry.id === data.classId).color);
  for (const enemy of data.rooms[data.current].enemies) {
    if (enemy.hp <= 0) continue;
    const size = room.type === "boss" ? 1.6 : 0.9;
    box(enemy.x, size / 2, enemy.z, size, size, size, enemy.color);
    box(enemy.x, size + 0.2, enemy.z, size * enemy.hp / enemy.maxHp, 0.12, 0.12, "#dce393");
  }
  if (["treasure", "shop"].includes(room.type) && !data.rooms[data.current].claimed) box(0, 0.4, -2, 0.8, 0.8, 0.8, "#e4bd5f");
}

run = makeRun();
run.restore();
if (!run.state) showHome();
warnStorage();
const loop = createGameLoop({ update, render });
loop.start();
window.addEventListener("pagehide", () => {
  checkpoint();
  loop.stop();
  resize.dispose();
  input.dispose();
  runtime?.dispose();
  meta.dispose();
  renderer.dispose();
}, { once: true });

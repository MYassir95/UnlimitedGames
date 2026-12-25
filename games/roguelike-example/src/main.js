import { createEventBus } from "../../../template/src/core/event-bus.js";
import { createSaveStore } from "../../../template/src/core/save-store.js";
import { createSceneManager } from "../../../template/src/core/scene-manager.js";
import { createRng, TILE_IDS } from "../../../template/src/procgen/index.js";
import { createMetaProgression, createProgressionSystem, rollLootTable } from "../../../template/src/rpg/index.js";
import { findPath } from "../../../template/src/ai/index.js";
import { createRenderer } from "../../../template/src/graphics2d/index.js";
import { createUiStack, createMenu } from "../../../template/src/ui/index.js";
import {
  createChoiceScreen,
  createDailySeed,
  createRewardChoices,
  createRoguelikeRun,
  createShareUrl,
  readSharedSeed,
} from "../../../template/src/genres/roguelike/index.js";

const canvas = document.querySelector("#game");
const uiRoot = document.querySelector("#ui-root");
const notice = document.querySelector("#notice");
const shareButton = document.querySelector("#share-run");
const renderer = createRenderer(canvas);
const bus = createEventBus();
const scenes = createSceneManager();
const ui = createUiStack({ root: uiRoot });
const saves = createSaveStore({ key: "unlimitedgames:roguelike-example", version: 1 });
const meta = createMetaProgression(bus, { currencies: { shards: 0 } });
bus.on("rpg:meta:currency-changed", ({ currency, balance }) => {
  if (currency === "shards" && balance >= 5) meta.unlock("charged-strike");
});
const lootTable = {
  entries: [
    { weight: 5, drop: { kind: "heal", amount: 2, label: "Amber tonic" } },
    { weight: 3, drop: { kind: "shard", amount: 1, label: "Meta shard" } },
    { weight: 2, drop: { kind: "damage", amount: 1, label: "Sharpening stone" } },
  ],
};

let run;
let progression;
let unsubscribeLevelUp;
let model = null;
let floorMap = null;
let lastTime = performance.now();
let turnMessage = "Find the exit.";

function resize() {
  const bounds = canvas.getBoundingClientRect();
  renderer.resize({ width: bounds.width, height: bounds.height, dpr: window.devicePixelRatio || 1 });
}

function savedData() {
  return {
    floor: run.state.floor,
    player: { ...model.player },
    enemies: model.enemies.map((enemy) => ({ ...enemy })),
    pickups: model.pickups.map((pickup) => ({ ...pickup })),
    turns: model.turns,
  };
}

function setupFloor(context) {
  floorMap = context.floor;
  const data = context.state.data;
  const start = floorMap.metadata.start;
  const isSameFloor = data.floor === undefined || data.floor === context.state.floor;
  model = {
    player: data.player ? {
      ...data.player,
      x: isSameFloor ? data.player.x : start.x,
      y: isSameFloor ? data.player.y : start.y,
    } : {
      x: start.x,
      y: start.y,
      hp: 8,
      maxHp: 8,
      attack: meta.isUnlocked("charged-strike") ? 2 : 1,
      level: 1,
      xp: 0,
    },
    enemies: isSameFloor && data.enemies ? data.enemies.map((enemy) => ({ ...enemy })) : floorMap.metadata.enemySpawns.map((point, index) => ({
      id: `floor-${context.state.floor}-enemy-${index}`,
      x: point.x,
      y: point.y,
      hp: 1 + Math.floor((context.state.floor - 1) / 2),
      damage: 1,
    })),
    pickups: isSameFloor && data.pickups ? data.pickups.map((pickup) => ({ ...pickup })) : floorMap.metadata.lootSpawns.map((point, index) => ({
      id: `floor-${context.state.floor}-loot-${index}`,
      x: point.x,
      y: point.y,
    })),
    turns: data.turns ?? 0,
  };
  progression?.dispose();
  unsubscribeLevelUp?.();
  progression = createProgressionSystem(bus, {
    level: model.player.level,
    xp: model.player.xp,
    curve: { baseXp: 12, growth: 1.15 },
    maxLevel: 20,
  });
  unsubscribeLevelUp = bus.on("rpg:level:up", ({ level }) => {
    model.player.level = level;
    model.player.maxHp += 1;
    model.player.hp = Math.min(model.player.maxHp, model.player.hp + 1);
    turnMessage = `Level ${level}! You gained a heart.`;
  });
  shareButton.disabled = false;
  turnMessage = `Floor ${context.state.floor}: collect drops and find the exit.`;
  if (isSameFloor && model.player.x === floorMap.metadata.exit.x && model.player.y === floorMap.metadata.exit.y) {
    showFloorReward();
  }
}

function isBlocked(x, y) {
  if (x < 0 || y < 0 || x >= floorMap.width || y >= floorMap.height) return true;
  return floorMap.layers[0].data[y * floorMap.width + x] === TILE_IDS.wall;
}

function grantLoot(pickup) {
  const rng = createRng(run.state.seed).fork(`${run.state.floor}:${pickup.id}`);
  const drop = rollLootTable(lootTable, () => rng.next());
  if (drop.kind === "heal") {
    model.player.hp = Math.min(model.player.maxHp, model.player.hp + drop.amount);
    turnMessage = `${drop.label}: +${drop.amount} health.`;
  } else if (drop.kind === "damage") {
    model.player.attack += drop.amount;
    turnMessage = `${drop.label}: attack increased.`;
  } else {
    meta.grant("shards", drop.amount, "pickup");
    turnMessage = `${drop.label}: ${meta.getCurrency("shards")} total shards.`;
  }
}

function saveTurn() {
  model.turns += 1;
  run.checkpoint(savedData());
}

function enemyTurn() {
  for (const enemy of model.enemies) {
    if (enemy.hp <= 0) continue;
    const distance = Math.abs(enemy.x - model.player.x) + Math.abs(enemy.y - model.player.y);
    if (distance <= 1) {
      model.player.hp -= enemy.damage;
      turnMessage = `An enemy hits you for ${enemy.damage}.`;
      continue;
    }
    const path = findPath(floorMap, { x: enemy.x, y: enemy.y }, {
      x: model.player.x, y: model.player.y,
    }, { isBlocked, smooth: false });
    if (path?.[1]) {
      enemy.x = path[1].x;
      enemy.y = path[1].y;
    }
  }
  if (model.player.hp <= 0) {
    model.turns += 1;
    run.checkpoint(savedData());
    run.die({ floor: run.state.floor, level: model.player.level, turns: model.turns });
    return false;
  }
  return true;
}

function showFloorReward() {
  const possible = [
    { id: "health", label: "+2 maximum health", kind: "health" },
    { id: "attack", label: "+1 attack damage", kind: "attack" },
    { id: "heal", label: "Restore 4 health", kind: "heal" },
    { id: "shard", label: "Gain 2 meta shards", kind: "shard" },
  ];
  const choices = createRewardChoices(possible, {
    seed: `${run.state.seed}:upgrade:${run.state.floor}`,
    count: 3,
  });
  createChoiceScreen({
    uiStack: ui,
    title: `Floor ${run.state.floor} cleared`,
    choices,
    onChoose(choice) {
      if (choice.kind === "health") {
        model.player.maxHp += 2;
        model.player.hp += 2;
      } else if (choice.kind === "attack") model.player.attack += 1;
      else if (choice.kind === "heal") model.player.hp = Math.min(model.player.maxHp, model.player.hp + 4);
      else {
        meta.grant("shards", 2, "floor-reward");
      }
      run.checkpoint(savedData());
      run.advanceFloor();
    },
  });
}

function takeTurn(dx, dy) {
  if (!model || scenes.activeName !== "run" || ui.size > 0) return;
  const x = model.player.x + dx;
  const y = model.player.y + dy;
  if (isBlocked(x, y)) return;
  const enemy = model.enemies.find((actor) => actor.hp > 0 && actor.x === x && actor.y === y);
  if (enemy) {
    enemy.hp -= model.player.attack;
    if (enemy.hp <= 0) {
      progression.gain(6, "enemy");
      model.player.xp = progression.xp;
      turnMessage = "Enemy defeated. +6 XP.";
    } else turnMessage = `Enemy hit for ${model.player.attack}.`;
  } else {
    model.player.x = x;
    model.player.y = y;
    const pickupIndex = model.pickups.findIndex((pickup) => pickup.x === x && pickup.y === y);
    if (pickupIndex >= 0) grantLoot(model.pickups.splice(pickupIndex, 1)[0]);
    const exit = floorMap.metadata.exit;
    if (x === exit.x && y === exit.y) {
      saveTurn();
      showFloorReward();
      return;
    }
  }
  if (!enemyTurn()) {
    return;
  }
  saveTurn();
}

function drawRun() {
  renderer.beginFrame("#0a101a");
  const { width, height } = renderer.size;
  const tileSize = floorMap.tileSize;
  const originX = Math.floor((width - floorMap.width * tileSize) / 2);
  const originY = Math.floor((height - floorMap.height * tileSize) / 2) + 10;
  const terrain = floorMap.layers[0].data;
  for (let y = 0; y < floorMap.height; y += 1) {
    for (let x = 0; x < floorMap.width; x += 1) {
      const wall = terrain[y * floorMap.width + x] === TILE_IDS.wall;
      renderer.drawRect(
        originX + x * tileSize,
        originY + y * tileSize,
        tileSize,
        tileSize,
        wall ? "#26364a" : ((x + y) % 2 ? "#172333" : "#1a2938"),
      );
    }
  }
  const exit = floorMap.metadata.exit;
  renderer.drawRect(originX + exit.x * tileSize + 3, originY + exit.y * tileSize + 3, 10, 10, "#43d9a3");
  for (const pickup of model.pickups) {
    renderer.drawCircle(originX + pickup.x * tileSize + 8, originY + pickup.y * tileSize + 8, 4, "#f5c45e");
  }
  for (const enemy of model.enemies) {
    if (enemy.hp > 0) renderer.drawCircle(originX + enemy.x * tileSize + 8, originY + enemy.y * tileSize + 8, 6, "#fb7185");
  }
  renderer.drawRect(originX + model.player.x * tileSize + 3, originY + model.player.y * tileSize + 3, 10, 10, "#67e8f9");
  renderer.drawText(`FLOOR ${run.state.floor}   LV ${model.player.level}   SHARDS ${meta.getCurrency("shards")}`, 18, 24, {
    font: "bold 14px ui-monospace, monospace",
    color: "#e2e8f0",
  });
  renderer.drawText(`HP ${model.player.hp}/${model.player.maxHp}   ATK ${model.player.attack}`, 18, height - 31, {
    font: "13px ui-monospace, monospace",
    color: "#a5f3fc",
  });
  renderer.drawText(turnMessage, 220, height - 31, {
    font: "13px ui-monospace, monospace",
    color: "#cbd5e1",
    maxWidth: width - 240,
  });
  renderer.endFrame();
}

function showHome() {
  const sharedSeed = readSharedSeed();
  const element = document.createElement("section");
  element.className = "home-screen";
  const heading = document.createElement("h2");
  heading.textContent = "Enter the dungeon";
  const description = document.createElement("p");
  description.textContent = `Meta shards: ${meta.getCurrency("shards")}. ${
    meta.isUnlocked("charged-strike")
      ? "Charged Strike unlocked: new runs start with +1 attack."
      : "Collect 5 shards to unlock Charged Strike (+1 starting attack)."
  }`;
  element.append(heading, description);
  const items = [
    { id: "new", label: "New seeded run" },
    { id: "daily", label: `Daily run · ${createDailySeed()}` },
  ];
  if (sharedSeed) items.unshift({ id: "shared", label: `Play shared seed · ${sharedSeed}` });
  const menu = createMenu({
    items,
    label: "Start a roguelike run",
    parent: element,
    onSelect(item) {
      ui.pop();
      startRun(item.id === "daily" ? { daily: true } : { seed: item.id === "shared" ? sharedSeed : undefined });
    },
  });
  ui.push({ element, onEnter() { menu.focus(0); }, onExit() { menu.dispose(); } });
}

function startRun(options = {}) {
  notice.textContent = "";
  run.start(options);
}

function showEndScreen(context, title, message) {
  shareButton.disabled = true;
  const element = document.createElement("section");
  element.className = "terminal-screen";
  const heading = document.createElement("h2");
  heading.textContent = title;
  const description = document.createElement("p");
  description.textContent = `${message} Run seed: ${context.state.seed}. You kept ${meta.getCurrency("shards")} meta shards.`;
  element.append(heading, description);
  const items = [
    { id: "retry", label: "Start a new run" },
    { id: "daily", label: "Try today's daily run" },
  ];
  const menu = createMenu({
    items,
    label: title,
    parent: element,
    onSelect(item) {
      ui.pop();
      startRun(item.id === "daily" ? { daily: true } : {});
    },
  });
  ui.push({ element, onEnter() { menu.focus(0); }, onExit() { menu.dispose(); } });
}

scenes.add("run", {
  enter: setupFloor,
  render: drawRun,
  exit() {
    progression?.dispose();
    unsubscribeLevelUp?.();
  },
});
scenes.add("gameOver", {
  enter(context) {
    showEndScreen(context, "Run ended", `You fell on floor ${context.state.floor}.`);
  },
});
scenes.add("victory", {
  enter(context) {
    showEndScreen(context, "Dungeon conquered", `You cleared all ${context.state.maxFloors} floors.`);
  },
});
run = createRoguelikeRun({
  bus,
  saveStore: saves,
  metaProgression: meta,
  sceneManager: scenes,
  floorOptions: { width: 42, height: 30, tileSize: 16, generator: "roguelike", difficulty: 1 },
  maxFloors: 5,
  metaRewardPerFloor: 1,
});

shareButton.addEventListener("click", async () => {
  if (!run.state) return;
  const url = createShareUrl(window.location.href, run.state.seed);
  try {
    await navigator.clipboard.writeText(url);
    notice.textContent = "Share link copied.";
  } catch (error) {
    notice.textContent = `Share link: ${url}`;
    console.error("Could not copy the share link:", error);
  }
});

window.addEventListener("keydown", (event) => {
  if (scenes.activeName !== "run" || event.repeat) return;
  const movement = {
    ArrowUp: [0, -1], w: [0, -1],
    ArrowDown: [0, 1], s: [0, 1],
    ArrowLeft: [-1, 0], a: [-1, 0],
    ArrowRight: [1, 0], d: [1, 0],
  }[event.key];
  if (!movement) return;
  event.preventDefault();
  takeTurn(...movement);
});

function frame(time) {
  const delta = Math.min(0.05, Math.max(0, (time - lastTime) / 1000));
  lastTime = time;
  scenes.update(delta);
  scenes.render(0);
  ui.update();
  requestAnimationFrame(frame);
}

window.addEventListener("resize", resize);
resize();
if (!run.restore()) {
  showHome();
}
requestAnimationFrame(frame);

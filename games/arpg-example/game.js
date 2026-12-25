import { createEventBus } from "../../template/src/core/event-bus.js";
import { createGameLoop } from "../../template/src/core/game-loop.js";
import { createInput } from "../../template/src/core/input.js";
import { createSaveStore } from "../../template/src/core/save-store.js";
import { createSceneManager } from "../../template/src/core/scene-manager.js";
import { createCamera, createRenderer } from "../../template/src/graphics2d/index.js";
import { createAggroLeash, seek } from "../../template/src/ai/index.js";
import { createRng } from "../../template/src/procgen/index.js";
import {
  EQUIPMENT_SLOTS,
  intersectsArc2D,
  intersectsCone2D,
  rollLootTable,
} from "../../template/src/rpg/index.js";
import { createInventory, createStatusBar } from "../../template/src/ui/index.js";
import {
  ARPG_INPUT_BINDINGS,
  createArpgRuntime,
  createArpgSaveAdapter,
} from "../../template/src/genres/arpg/index.js";

const canvas = document.querySelector("#game");
const healthRoot = document.querySelector("#health-meter");
const xpRoot = document.querySelector("#xp-meter");
const inventoryPanel = document.querySelector("#inventory-panel");
const message = document.querySelector("#message");
const inventoryRoot = document.querySelector("#inventory-grid");
const equipmentRoot = document.querySelector("#equipment-grid");
const actionsRoot = document.querySelector("#actions");
const renderer = createRenderer(canvas);
const bus = createEventBus();
const camera = createCamera({
  x: 480,
  y: 300,
  smoothing: 6,
  bounds: { x: 0, y: 0, width: 960, height: 600 },
});
const input = createInput(canvas, {
  bindings: ARPG_INPUT_BINDINGS,
  getSize: () => renderer.size,
});
const scenes = createSceneManager();
const seededRng = createRng("emberfall-demo");
const rng = () => seededRng.next();
const saveStore = createSaveStore({ key: "unlimitedgames-arpg-example", version: 1 });
const worldBounds = { x: 0, y: 0, width: 960, height: 600 };
const player = {
  position: { x: 480, y: 300 },
  facing: { x: 1, y: 0 },
  speed: 165,
};
const enemies = [];
const lootDrops = [];
let lootSequence = 0;
let runtime;
let inventoryUi;
let syncingInventoryUi = false;

const healthBar = createStatusBar({
  label: "Health",
  value: 100,
  max: 100,
  parent: healthRoot,
});
const xpBar = createStatusBar({
  label: "Experience",
  value: 0,
  max: 70,
  parent: xpRoot,
  color: "#38bdf8",
});

function showMessage(text) {
  message.textContent = text;
}

function makeEnemy(id, position, maxHealth = 58) {
  return {
    id,
    position: { ...position },
    velocity: { x: 0, y: 0 },
    maxHealth,
    radius: 13,
    speed: 58 + rng() * 12,
    attackTimer: 0.4 + rng() * 0.8,
    alive: true,
    aggro: createAggroLeash({ aggroRange: 255, leashRange: 370, bus }),
  };
}

function createWorld(saved = null) {
  runtime?.dispose();
  enemies.length = 0;
  lootDrops.length = 0;
  player.position = saved?.player?.position
    ? { ...saved.player.position }
    : { x: 480, y: 300 };
  player.facing = saved?.player?.facing
    ? { ...saved.player.facing }
    : { x: 1, y: 0 };

  runtime = createArpgRuntime({
    bus,
    ownerId: "hero",
    stats: { base: { attack: 18 + ((saved?.progression?.level ?? 1) - 1) * 3, armor: 6 } },
    abilities: [
      {
        id: "slash",
        cooldown: 0.42,
        shape: { type: "melee-arc", range: 62, arcAngle: 1.8 },
        effect: { damage: 20, damageType: "physical" },
      },
      {
        id: "ember",
        cooldown: 1.25,
        shape: { type: "cone", range: 190, angle: 0.68 },
        effect: { damage: 32, damageType: "fire" },
      },
    ],
    inventoryCapacity: 20,
    progression: {
      level: saved?.progression?.level ?? 1,
      xp: saved?.progression?.xp ?? 0,
      curve: { baseXp: 70, growth: 1.28 },
    },
    rng,
  });
  runtime.health.register({
    id: "hero",
    maxHealth: 100,
    health: saved?.player?.health ?? 100,
  });

  const starts = [
    { x: 190, y: 160 },
    { x: 760, y: 165 },
    { x: 220, y: 460 },
    { x: 735, y: 440 },
    { x: 510, y: 120 },
  ];
  starts.forEach((position, index) => {
    const enemy = makeEnemy(`raider-${index + 1}`, position, index === 4 ? 72 : 58);
    enemies.push(enemy);
    runtime.health.register({ id: enemy.id, maxHealth: enemy.maxHealth });
  });

  const savedInventory = saved?.inventory;
  if (savedInventory) {
    const equipped = Object.entries(savedInventory.equipment ?? {}).filter(([, item]) => item);
    for (const [slot, item] of equipped) {
      runtime.inventory.add(item);
      runtime.inventory.equip(item.instanceId ?? item.id, slot);
    }
    for (const item of savedInventory.items) {
      if (!runtime.inventory.add(item)) throw new RangeError("Saved inventory exceeds pack capacity");
    }
    for (const item of [...savedInventory.items, ...equipped.map(([, value]) => value)]) {
      const match = /^drop-(\d+)$/.exec(item.instanceId ?? "");
      if (match) lootSequence = Math.max(lootSequence, Number(match[1]));
    }
  } else {
    runtime.inventory.add({
      id: "iron-sabre",
      instanceId: "starter-sabre",
      name: "Iron sabre",
      rarity: "common",
      slot: "mainHand",
      stats: { attack: 4 },
      description: "A reliable blade with a worn grip.",
    });
    runtime.inventory.add({
      id: "scout-hood",
      instanceId: "starter-hood",
      name: "Scout hood",
      rarity: "uncommon",
      slot: "head",
      stats: { armor: 2 },
      description: "Light leather, stitched for travel.",
    });
    runtime.inventory.add({
      id: "small-tonic",
      instanceId: "starter-tonic",
      name: "Small tonic",
      rarity: "common",
      description: "A reminder that you can carry more than weapons.",
    });
  }
  healthBar.setValue(runtime.health.get("hero").health, runtime.health.get("hero").maxHealth);
  document.querySelector("#level-label").textContent = `LEVEL ${runtime.progression.level}`;
  xpBar.setValue(runtime.progression.xp, runtime.progression.nextLevelXp ?? 1);
  refreshInventoryUi();
}

function refreshInventoryUi() {
  if (!runtime || syncingInventoryUi) return;
  inventoryUi?.dispose();
  inventoryUi = createInventory({
    items: runtime.inventory.items,
    size: 20,
    columns: 4,
    parent: inventoryRoot,
    label: "Adventurer inventory",
    onChange(change) {
      if (syncingInventoryUi || !change.source) return;
      syncingInventoryUi = true;
      try {
        for (const item of runtime.inventory.items) runtime.inventory.remove(item.instanceId ?? item.id);
        for (const item of change.items.filter(Boolean)) runtime.inventory.add(item);
      } finally {
        syncingInventoryUi = false;
      }
      refreshInventoryUi();
      refreshEquipmentUi();
    },
  });
  refreshEquipmentUi();
}

function refreshEquipmentUi() {
  equipmentRoot.replaceChildren();
  for (const slot of EQUIPMENT_SLOTS) {
    const item = runtime.inventory.equipment[slot];
    const row = document.createElement("div");
    row.className = "gear-item";
    const label = document.createElement("span");
    const slotName = document.createElement("strong");
    slotName.textContent = slot;
    label.append(slotName, ` · ${item?.name ?? "Empty"}`);
    row.appendChild(label);
    if (item) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = "Unequip";
      button.addEventListener("click", () => {
        if (!runtime.inventory.unequip(slot)) showMessage("The pack is full; make room before unequipping.");
        refreshInventoryUi();
      });
      row.appendChild(button);
    }
    equipmentRoot.appendChild(row);
  }
  for (const candidate of runtime.inventory.items) {
    const row = document.createElement("div");
    row.className = "gear-item";
    const label = document.createElement("span");
    label.textContent = candidate.name;
    row.appendChild(label);
    if (candidate.slot && EQUIPMENT_SLOTS.includes(candidate.slot)) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = "Equip";
      button.setAttribute("aria-label", `Equip ${candidate.name}`);
      button.addEventListener("click", () => {
        runtime.inventory.equip(candidate.instanceId ?? candidate.id);
        showMessage(`${candidate.name} equipped.`);
        refreshInventoryUi();
      });
      row.appendChild(button);
    }
    const discard = document.createElement("button");
    discard.type = "button";
    discard.textContent = "Discard";
    discard.setAttribute("aria-label", `Discard ${candidate.name}`);
    discard.addEventListener("click", () => {
      runtime.inventory.remove(candidate.instanceId ?? candidate.id);
      showMessage(`${candidate.name} discarded.`);
    });
    row.appendChild(discard);
    equipmentRoot.appendChild(row);
  }
}

function nearbyEnemies(position, radius) {
  return enemies.filter((enemy) => enemy.alive
    && Math.hypot(enemy.position.x - position.x, enemy.position.y - position.y) <= radius);
}

function attackWith(abilityId) {
  bus.emit("rpg:ability:cast-request", {
    ownerId: "hero",
    abilityId,
    target: { ...player.position },
    context: { position: { ...player.position }, facing: { ...player.facing } },
  });
}

function hitInArc({ effect, shape, context }) {
  const attacker = context?.position ?? player.position;
  const facing = context?.facing ?? player.facing;
  const direction = Math.atan2(facing.y, facing.x);
  const target = nearbyEnemies(attacker, shape.range + 18)
    .filter((enemy) => intersectsArc2D(attacker, direction, shape.range, shape.arcAngle, {
      x: enemy.position.x,
      y: enemy.position.y,
      radius: enemy.radius,
    }))
    .sort((left, right) => Math.hypot(left.position.x - attacker.x, left.position.y - attacker.y)
      - Math.hypot(right.position.x - attacker.x, right.position.y - attacker.y))[0];
  if (target) bus.emit("rpg:damage:request", {
    targetId: target.id,
    amount: effect.damage + runtime.stats.get("attack") * 0.18,
    damageType: effect.damageType,
    source: "hero:slash",
  });
}

function hitInCone({ effect, shape, context }) {
  const attacker = context?.position ?? player.position;
  const facing = context?.facing ?? player.facing;
  const target = nearbyEnemies(attacker, shape.range + 18)
    .filter((enemy) => intersectsCone2D(attacker, facing, shape.range, shape.angle, {
      x: enemy.position.x,
      y: enemy.position.y,
      radius: enemy.radius,
    }))
    .sort((left, right) => Math.hypot(left.position.x - attacker.x, left.position.y - attacker.y)
      - Math.hypot(right.position.x - attacker.x, right.position.y - attacker.y))[0];
  if (target) bus.emit("rpg:damage:request", {
    targetId: target.id,
    amount: effect.damage,
    damageType: effect.damageType,
    source: "hero:ember",
  });
}

bus.on("rpg:ability:melee-arc", hitInArc);
bus.on("rpg:ability:cone", hitInCone);
bus.on("rpg:ability:failed", ({ abilityId, reason }) => {
  if (reason === "cooldown") showMessage(`${abilityId === "ember" ? "Ember" : "Slash"} is recharging.`);
});
bus.on("rpg:health:changed", ({ targetId, health, maxHealth }) => {
  if (targetId === "hero") healthBar.setValue(health, maxHealth);
});
bus.on("rpg:health:depleted", ({ targetId }) => {
  const enemy = enemies.find((candidate) => candidate.id === targetId);
  if (!enemy) return;
  enemy.alive = false;
  const loot = rollLootTable({
    entries: [
      { weight: 5, drop: { id: "raider-charm", name: "Raider charm", rarity: "uncommon", slot: "accessory", stats: { attack: 2 }, description: "A battered token from the raider camp." } },
      { weight: 3, drop: { id: "hide-vest", name: "Hide vest", rarity: "common", slot: "chest", stats: { armor: 3 }, description: "Patchwork hide armor." } },
      { weight: 2, drop: { id: "ember-stone", name: "Ember stone", rarity: "rare", slot: "offHand", stats: { attack: 5 }, description: "Warm to the touch." } },
    ],
  }, rng);
  lootDrops.push({
    x: enemy.position.x,
    y: enemy.position.y,
    item: { ...loot, instanceId: `drop-${++lootSequence}` },
  });
  bus.emit("rpg:xp:gain", { ownerId: "hero", amount: 28, source: targetId });
  const remaining = enemies.filter((candidate) => candidate.alive).length;
  showMessage(`${targetId} defeated. A ${loot.name} dropped · ${remaining} foes remain.`);
});
bus.on("rpg:xp:changed", ({ xp }) => {
  const threshold = runtime.progression.nextLevelXp ?? 1;
  xpBar.setValue(Math.min(xp, threshold), threshold);
});
bus.on("rpg:level:up", ({ level }) => {
  document.querySelector("#level-label").textContent = `LEVEL ${level}`;
  const threshold = runtime.progression.nextLevelXp ?? 1;
  xpBar.setValue(Math.min(runtime.progression.xp, threshold), threshold);
  runtime.stats.setBase("attack", 18 + (level - 1) * 3);
  runtime.health.heal("hero", 24, "level-up");
  showMessage(`Level ${level}! You feel stronger and recover some health.`);
});
bus.on("rpg:equipment:changed", ({ item, previous }) => {
  for (const stat of Object.keys(previous?.stats ?? {})) {
    runtime.stats.removeModifier(`gear:${previous.instanceId}:${stat}`);
  }
  for (const [stat, value] of Object.entries(item?.stats ?? {})) {
    runtime.stats.addModifier({
      id: `gear:${item.instanceId}:${stat}`,
      stat,
      additive: value,
    });
  }
});
bus.on("rpg:inventory:changed", () => refreshInventoryUi());

const saveAdapter = createArpgSaveAdapter({
  store: saveStore,
  slot: "hero",
  capture: () => ({
    version: 1,
    player: {
      position: { ...player.position },
      facing: { ...player.facing },
      health: runtime.health.get("hero").health,
    },
    progression: { level: runtime.progression.level, xp: runtime.progression.xp },
    inventory: {
      items: runtime.inventory.items,
      equipment: runtime.inventory.equipment,
    },
  }),
  restore(data) {
    if (data?.version !== 1 || !data.player?.position || !data.progression || !data.inventory) {
      throw new TypeError("Save data is not a supported Emberfall game");
    }
    if (![data.player.position.x, data.player.position.y, data.player.health].every(Number.isFinite)
      || !Number.isInteger(data.progression.level) || !Number.isFinite(data.progression.xp)
      || !Array.isArray(data.inventory.items)) {
      throw new TypeError("Save data contains invalid character values");
    }
    createWorld(data);
    showMessage("Saved adventurer restored. The arena has respawned its raiders.");
  },
});

function saveGame() {
  try {
    saveAdapter.save();
    showMessage(saveStore.persistent
      ? "Game saved in this browser."
      : "Save is only in memory; browser storage is unavailable.");
  } catch (error) {
    showMessage(`Save failed: ${error.message}`);
  }
}

function loadGame() {
  try {
    if (!saveAdapter.load()) {
      showMessage("No saved adventurer found yet.");
      return;
    }
  } catch (error) {
    showMessage(`Load failed: ${error.message}`);
  }
}

function addActionButton(label, callback) {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = label;
  button.addEventListener("click", callback);
  actionsRoot.appendChild(button);
}

addActionButton("Pack (I)", () => toggleInventory());
addActionButton("Save (P)", saveGame);
addActionButton("Load (O)", loadGame);

function toggleInventory() {
  if (scenes.activeName === "inventory") scenes.pop();
  else scenes.push("inventory", null, { pauseBelow: true });
}

scenes.add("play", {
  update(deltaSeconds) {
    if (input.wasActionPressed("inventory")) {
      scenes.push("inventory", null, { pauseBelow: true });
      return;
    }
    updateWorld(deltaSeconds);
  },
  render() {
    drawWorld();
  },
});
scenes.add("inventory", {
  enter() {
    inventoryPanel.hidden = false;
    showMessage("Pack open · click Equip beside a piece of gear.");
  },
  update() {
    if (input.wasActionPressed("inventory") || input.wasPressed("Escape")) scenes.pop();
  },
  exit() {
    inventoryPanel.hidden = true;
  },
});

function updateWorld(deltaSeconds) {
  let dx = Number(input.isActionDown("moveRight")) - Number(input.isActionDown("moveLeft"));
  let dy = Number(input.isActionDown("moveDown")) - Number(input.isActionDown("moveUp"));
  const magnitude = Math.hypot(dx, dy);
  if (magnitude > 0) {
    dx /= magnitude;
    dy /= magnitude;
    player.facing = { x: dx, y: dy };
    player.position.x += dx * player.speed * deltaSeconds;
    player.position.y += dy * player.speed * deltaSeconds;
    player.position.x = Math.max(26, Math.min(worldBounds.width - 26, player.position.x));
    player.position.y = Math.max(26, Math.min(worldBounds.height - 26, player.position.y));
  }
  if (input.wasActionPressed("attack")) attackWith("slash");
  if (input.wasActionPressed("ability")) attackWith("ember");
  runtime.abilities.update(deltaSeconds);

  const heroHealth = runtime.health.get("hero");
  if (heroHealth.health <= 0) {
    runtime.health.heal("hero", heroHealth.maxHealth, "respawn");
    player.position = { x: 480, y: 300 };
    showMessage("You were overwhelmed and returned to the campfire.");
  }

  for (const enemy of enemies) {
    if (!enemy.alive) continue;
    enemy.attackTimer = Math.max(0, enemy.attackTimer - deltaSeconds);
    const aggro = enemy.aggro.update(enemy.position, player.position);
    if (!aggro.aggro) {
      enemy.velocity.x *= Math.max(0, 1 - deltaSeconds * 5);
      enemy.velocity.y *= Math.max(0, 1 - deltaSeconds * 5);
      continue;
    }
    if (aggro.distance <= 33) {
      enemy.velocity.x *= Math.max(0, 1 - deltaSeconds * 8);
      enemy.velocity.y *= Math.max(0, 1 - deltaSeconds * 8);
      if (enemy.attackTimer === 0) {
        enemy.attackTimer = 1.05;
        bus.emit("rpg:damage:request", {
          targetId: "hero",
          amount: 11,
          target: { armor: runtime.stats.get("armor") },
          source: enemy.id,
        });
      }
      continue;
    }
    const acceleration = seek({
      position: enemy.position,
      velocity: enemy.velocity,
      maxSpeed: enemy.speed,
      maxForce: 100,
    }, player.position);
    enemy.velocity.x += acceleration.x * deltaSeconds;
    enemy.velocity.y += acceleration.y * deltaSeconds;
    const speed = Math.hypot(enemy.velocity.x, enemy.velocity.y);
    if (speed > enemy.speed) {
      enemy.velocity.x = enemy.velocity.x / speed * enemy.speed;
      enemy.velocity.y = enemy.velocity.y / speed * enemy.speed;
    }
    enemy.position.x += enemy.velocity.x * deltaSeconds;
    enemy.position.y += enemy.velocity.y * deltaSeconds;
  }

  for (let index = lootDrops.length - 1; index >= 0; index -= 1) {
    const drop = lootDrops[index];
    if (Math.hypot(player.position.x - drop.x, player.position.y - drop.y) > 28) continue;
    if (runtime.inventory.add(drop.item)) {
      lootDrops.splice(index, 1);
      showMessage(`${drop.item.name} added to your pack.`);
    } else {
      showMessage("Your pack is full. Equip or remove gear before collecting loot.");
    }
  }
  camera.follow(player.position);
  camera.update(deltaSeconds, renderer.size);
  if (input.wasActionPressed("save")) saveGame();
  if (input.wasActionPressed("load")) loadGame();
}

function drawWorld() {
  const rect = canvas.getBoundingClientRect();
  renderer.resize({ width: rect.width, height: rect.height });
  camera.update(0, renderer.size);
  renderer.beginFrame("#101827", camera);
  renderer.drawRect(16, 16, worldBounds.width - 32, worldBounds.height - 32, "#273549");
  renderer.drawRect(22, 22, worldBounds.width - 44, worldBounds.height - 44, "#1a2738");
  for (let x = 24; x < worldBounds.width - 24; x += 48) {
    for (let y = 24; y < worldBounds.height - 24; y += 48) {
      const width = Math.min(46, worldBounds.width - 24 - x);
      const height = Math.min(46, worldBounds.height - 24 - y);
      renderer.drawRect(x, y, width, height, ((x - 24) / 48 + (y - 24) / 48) % 2 ? "#1b293c" : "#1d2b3f");
    }
  }
  renderer.drawOrdered(enemies.filter((enemy) => enemy.alive).map((enemy) => ({
    ...enemy,
    layer: 1,
    y: enemy.position.y,
    draw: () => {
      const health = runtime.health.get(enemy.id);
      renderer.drawCircle(enemy.position.x, enemy.position.y, enemy.radius, "#ef6351");
      renderer.drawCircle(enemy.position.x - 4, enemy.position.y - 3, 2.5, "#fff1e6");
      renderer.drawUiBar({
        x: enemy.position.x - 16,
        y: enemy.position.y - 24,
        width: 32,
        height: 4,
        value: health.health,
        max: health.maxHealth,
        fill: "#fb7185",
        background: "#451a2b",
      });
    },
  })), (enemy) => enemy.draw());
  for (const drop of lootDrops) {
    renderer.drawCircle(drop.x, drop.y, 8, "#fbbf24");
    renderer.drawCircle(drop.x, drop.y, 3, "#fff7c2");
  }
  renderer.drawCircle(player.position.x, player.position.y, 14, "#38bdf8");
  renderer.drawCircle(player.position.x - 4, player.position.y - 4, 3, "#e0f2fe");
  renderer.drawLine(
    player.position.x,
    player.position.y,
    player.position.x + player.facing.x * 22,
    player.position.y + player.facing.y * 22,
    "#bae6fd",
    3,
  );
  renderer.endFrame();
}

function update(deltaSeconds) {
  scenes.update(deltaSeconds);
  input.endFrame();
}

function render() {
  scenes.render(0);
}

createWorld();
scenes.change("play");
const loop = createGameLoop({ update, render });
loop.start();

window.addEventListener("pagehide", () => {
  loop.stop();
  scenes.stop();
  runtime.dispose();
  input.dispose();
  renderer.dispose();
  healthBar.dispose();
  xpBar.dispose();
  inventoryUi?.dispose();
}, { once: true });

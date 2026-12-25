import { createEventBus } from "../../template/src/core/event-bus.js";
import { createGameLoop } from "../../template/src/core/game-loop.js";
import { createInput } from "../../template/src/core/input.js";
import { observeCanvasResize } from "../../template/src/core/resize.js";
import { createRenderer, createSphereMesh } from "../../template/src/graphics/index.js";
import { createAggroLeash } from "../../template/src/ai/index.js";
import { createStatusBar } from "../../template/src/ui/index.js";
import { ARPG_INPUT_BINDINGS, createArpgRuntime, createArpgCamera, createPointerRay, pickGround, pickEntity } from "../../template/src/genres/arpg/index.js";
import { movementDirection } from "./movement.mjs";
import { groundUnderPointer, enemiesInNova } from "./aim.mjs";

const canvas = document.querySelector("#game");
const reticle = document.querySelector("#reticle");
const message = document.querySelector("#message");
const restart = document.querySelector("#restart");
const movementMode = document.querySelector("#movement-mode");
const renderer = createRenderer(canvas);
const bus = createEventBus();
const camera = createArpgCamera({ smoothing: 7 });
const input = createInput(canvas, { bindings: { ...ARPG_INPUT_BINDINGS, nova: ["e"] }, getSize: () => renderer.size });
const resize = observeCanvasResize(canvas, { onResize: (size) => renderer.resize(size) });
const healthUi = createStatusBar({ label: "Health", value: 100, max: 100, color: "#ac2632", parent: document.querySelector("#health") });
const manaUi = createStatusBar({ label: "Mana", value: 100, max: 100, color: "#2651ac", parent: document.querySelector("#mana") });
const sphere = createSphereMesh({ radius: 1, segments: 12, rings: 8 });
const player = { x: 0, z: 0 };
const enemies = [];
const drops = [];
let target = null;
let destination = null;
let runtime;
let ended = false;
let collected = 0;
let pointer = null;
let novaEffect = null;

function reset() {
  runtime?.dispose();
  runtime = createArpgRuntime({ bus, ownerId: "hero", abilities: [
    { id: "strike", cooldown: 0.45 },
    { id: "nova", cooldown: 2, costs: { mana: 30 } },
  ] });
  runtime.health.register({ id: "hero", maxHealth: 100 });
  runtime.abilities.setResource("mana", 100);
  player.x = 0;
  player.z = 0;
  camera.followImmediately({ x: 0, y: 0, z: 0 });
  enemies.length = 0;
  drops.length = 0;
  [[-4, -3], [4, -4], [-5, 4], [5, 4], [0, 7]].forEach(([x, z], index) => {
    const enemy = { id: `raider-${index}`, x, z, alive: true, timer: 0.7,
      aggro: createAggroLeash({ aggroRange: 6, leashRange: 9 }) };
    enemies.push(enemy);
    runtime.health.register({ id: enemy.id, maxHealth: 50 });
  });
  target = null;
  destination = null;
  ended = false;
  collected = 0;
  novaEffect = null;
  restart.hidden = true;
  message.textContent = "Defeat the raiders and collect their spoils.";
  healthUi.setValue(100, 100);
  manaUi.setValue(100, 100);
}

bus.on("rpg:health:changed", ({ targetId, health, maxHealth }) => {
  if (targetId === "hero") healthUi.setValue(health, maxHealth);
});
bus.on("rpg:health:depleted", ({ targetId }) => {
  if (targetId === "hero") {
    ended = true;
    target = null;
    destination = null;
    message.textContent = "You have fallen.";
    restart.hidden = false;
    return;
  }
  const enemy = enemies.find((actor) => actor.id === targetId && actor.alive);
  if (!enemy) return;
  enemy.alive = false;
  drops.push({ x: enemy.x, z: enemy.z });
  if (target === enemy) target = null;
  if (enemies.every((actor) => !actor.alive)) message.textContent = "Arena cleared! Collect your loot.";
});
bus.on("rpg:resource:changed", ({ resource, amount }) => {
  if (resource === "mana") manaUi.setValue(amount, 100);
});
bus.on("rpg:ability:cast", ({ abilityId, target: aim }) => {
  if (abilityId === "strike" && aim?.alive) {
    bus.emit("rpg:damage:request", { targetId: aim.id, attackerId: "hero", amount: 25 });
  }
  if (abilityId === "nova") {
    novaEffect = { ...aim, remaining: 0.35 };
    for (const enemy of enemiesInNova(enemies, aim)) {
      bus.emit("rpg:damage:request", { targetId: enemy.id, attackerId: "hero", amount: 35, damageType: "fire" });
    }
  }
});

function moveToward(actor, point, speed, dt, stop = 0) {
  const dx = point.x - actor.x;
  const dz = point.z - actor.z;
  const distance = Math.hypot(dx, dz);
  const step = Math.min(speed * dt, Math.max(0, distance - stop));
  if (distance > 0) { actor.x += dx / distance * step; actor.z += dz / distance * step; }
}

function update(dt) {
  if (ended) { input.endFrame(); return; }
  runtime.abilities.update(dt);
  const mana = runtime.abilities.getResource("mana");
  if (mana < 100) runtime.abilities.setResource("mana", Math.min(100, mana + 5 * dt));
  if (novaEffect) {
    novaEffect.remaining -= dt;
    if (novaEffect.remaining <= 0) novaEffect = null;
  }
  if (input.wasActionPressed("nova")) {
    const aim = groundUnderPointer(pointer, camera, renderer.size);
    if (aim) runtime.abilities.cast("nova", aim);
    else message.textContent = "Aim inside the arena before casting.";
  }
  if (movementMode.value === "keyboard") {
    const direction = movementDirection(input, camera.yaw);
    player.x = Math.max(-19, Math.min(19, player.x + direction.x * 4 * dt));
    player.z = Math.max(-19, Math.min(19, player.z + direction.z * 4 * dt));
  } else if (target?.alive) {
    moveToward(player, target, 4, dt, 1.15);
  } else if (destination) {
    moveToward(player, destination, 4, dt);
    if (Math.hypot(player.x - destination.x, player.z - destination.z) < 0.05) destination = null;
  }
  if (target?.alive) {
    if (Math.hypot(player.x - target.x, player.z - target.z) <= 1.16) runtime.abilities.cast("strike", target);
  }
  for (const enemy of enemies) {
    if (!enemy.alive) continue;
    const state = enemy.aggro.update({ x: enemy.x, y: enemy.z }, { x: player.x, y: player.z });
    if (!state.aggro) continue;
    moveToward(enemy, player, 1.5, dt, 1);
    enemy.timer -= dt;
    if (state.distance < 1.2 && enemy.timer <= 0) {
      enemy.timer = 1;
      bus.emit("rpg:damage:request", { targetId: "hero", attackerId: enemy.id, amount: 8 });
    }
  }
  for (let index = drops.length - 1; index >= 0; index -= 1) {
    if (Math.hypot(drops[index].x - player.x, drops[index].z - player.z) < 0.8) {
      drops.splice(index, 1);
      collected += 1;
      message.textContent = `Loot collected: ${collected} / ${enemies.length}`;
    }
  }
  camera.follow({ x: player.x, y: 0, z: player.z });
  camera.update(dt);
  input.endFrame();
}

function box(x, y, z, width, height, depth, color) {
  renderer.drawBox({ x, y, z, width, height, depth }, color);
}

function render() {
  if (!renderer.beginFrame("#181920", camera)) return;
  box(0, -0.3, 0, 40, 0.5, 40, "#363b37");
  for (let i = -18; i <= 18; i += 3) {
    box(i, -0.035, 0, 0.035, 0.02, 39, "#52564a");
    box(0, -0.035, i, 39, 0.02, 0.035, "#52564a");
  }
  for (const [x, z] of [[-8, -8], [8, -8], [-8, 8], [8, 8]]) {
    box(x, 1.2, z, 1, 2.4, 1, "#777166");
    box(x, 2.5, z, 1.3, 0.25, 1.3, "#998c77");
  }
  box(player.x, 0.65, player.z, 0.8, 1.3, 0.65, "#557ca0");
  renderer.drawMesh(sphere, { position: { x: player.x, y: 1.65, z: player.z }, scale: { x: 0.35, y: 0.35, z: 0.35 } }, "#e5bd96");
  for (const enemy of enemies) {
    if (!enemy.alive) continue;
    box(enemy.x, 0.55, enemy.z, 0.9, 1.1, 0.75, enemy === target ? "#e86e49" : "#963f38");
    box(enemy.x, 1.35, enemy.z, 0.55, 0.5, 0.5, "#bb9074");
  }
  for (const drop of drops) box(drop.x, 0.22, drop.z, 0.35, 0.44, 0.35, "#eac45b");
  if (novaEffect) {
    box(novaEffect.x, 0.08, novaEffect.z, 5.5, 0.12, 0.16, "#ffb54f");
    box(novaEffect.x, 0.08, novaEffect.z, 0.16, 0.12, 5.5, "#ffb54f");
    box(novaEffect.x, 0.8, novaEffect.z, 0.3, 1.6, 0.3, "#ffda79");
  }
}

function updatePointer(event) {
  const rect = canvas.getBoundingClientRect();
  const x = (event.clientX - rect.left) / rect.width;
  const y = (event.clientY - rect.top) / rect.height;
  if (x < 0 || x > 1 || y < 0 || y > 1) {
    pointer = null;
    reticle.hidden = true;
    return;
  }
  pointer = { x, y };
  reticle.style.left = `${x * 100}%`;
  reticle.style.top = `${y * 100}%`;
  reticle.hidden = false;
}

canvas.addEventListener("pointermove", updatePointer);
canvas.addEventListener("pointerleave", () => {
  pointer = null;
  reticle.hidden = true;
});
canvas.addEventListener("pointerdown", (event) => {
  if (ended || event.button !== 0) return;
  updatePointer(event);
  const rect = canvas.getBoundingClientRect();
  const { width, height } = renderer.size;
  const ray = createPointerRay({ x: (event.clientX - rect.left) * width / rect.width,
    y: (event.clientY - rect.top) * height / rect.height, width, height, camera });
  const hits = enemies.filter((enemy) => enemy.alive).map((enemy) => ({
    actor: enemy,
    bounds: { min: { x: enemy.x - 0.5, y: 0, z: enemy.z - 0.5 },
      max: { x: enemy.x + 0.5, y: 1.65, z: enemy.z + 0.5 } },
  }));
  const hit = pickEntity(ray, hits);
  if (hit) { target = hit.entity.actor; destination = null; }
  else if (movementMode.value === "mouse") {
    const ground = pickGround(ray);
    if (ground) { target = null; destination = { x: Math.max(-19, Math.min(19, ground.x)), z: Math.max(-19, Math.min(19, ground.z)) }; }
  }
});
movementMode.addEventListener("change", () => {
  target = null;
  destination = null;
});
movementMode.addEventListener("keydown", (event) => event.stopPropagation());
restart.addEventListener("click", reset);
reset();
const loop = createGameLoop({ update, render });
loop.start();
window.addEventListener("pagehide", () => { loop.stop(); resize.dispose(); input.dispose(); runtime.dispose(); healthUi.dispose(); manaUi.dispose(); renderer.dispose(); }, { once: true });

import { createEventBus } from "../../../template/src/core/event-bus.js";
import { createRng } from "../../../template/src/procgen/index.js";
import { createMetaProgression } from "../../../template/src/rpg/index.js";
import { buildFor } from "./build.mjs";
import { createWorld, STEP } from "./world.mjs";

/** Open room with an inert guardian outside the test fight. */
export function room({ classId = "warden", seed = "fixture", floorExtras, ...options } = {}) {
  const bus = createEventBus(), meta = createMetaProgression(bus);
  const player = { x: 8, z: 8, hp: 80, level: 1, xp: 0, points: 0, items: [], nodes: [] };
  const floor = { width: 16, height: 16, tileSize: 2, layers: [{ name: "terrain", data: Array(256).fill(1) }],
    arena: { center: { x: 13, y: 13 }, radius: 2 }, floor: 1, ...floorExtras };
  const enemy = { id: "one", kind: "husk", x: 8, z: 12, hp: 100, maxHp: 100, damage: 5, speed: 2, timer: 0 };
  const boss = { ...enemy, boss: true, id: "gatekeeper", kind: "gatekeeper", x: 26, z: 26 };
  const data = { classId, player, zone: { enemies: [enemy], boss, explored: [], arenaLocked: false, bossDefeated: false } };
  return createWorld({ bus, data, floor, rng: createRng(seed), build: buildFor(data, meta), ...options });
}

export function play(world, frames, intent) {
  for (let i = 0; i < frames; i++) world.update(STEP, intent);
}

export function record(world, ...events) {
  const log = [];
  for (const event of events) world.bus.on(`vault:${event}`, (payload) => log.push({ event, ...payload }));
  return log;
}

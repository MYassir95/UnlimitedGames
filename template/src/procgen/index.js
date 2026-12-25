import {
  createBspDungeon,
  createCellularCave,
  createRandomWalkDungeon,
  createRoguelikeFloor,
  ROOM_TEMPLATES,
} from "./dungeons.js";
import { validateConnectivity } from "./helpers.js";

export { createRng } from "./rng.js";
export { valueNoise2D, simplexNoise2D } from "./noise.js";
export {
  createBspDungeon,
  createCellularCave,
  createRandomWalkDungeon,
  createRoguelikeFloor,
  ROOM_TEMPLATES,
} from "./dungeons.js";
export {
  FEATURE_IDS,
  TILE_IDS,
  validateConnectivity,
} from "./helpers.js";

const GENERATORS = Object.freeze({
  bsp: createBspDungeon,
  cave: createCellularCave,
  randomWalk: createRandomWalkDungeon,
  roguelike: createRoguelikeFloor,
});

export function generateFloor(options = {}) {
  const floor = options.floor === undefined ? 1 : options.floor;
  const difficulty = options.difficulty === undefined ? 1 : options.difficulty;
  const generator = options.generator === undefined ? "roguelike" : options.generator;
  if (!Number.isInteger(floor) || floor < 1) throw new RangeError("floor must be a positive integer");
  if (!Number.isFinite(difficulty) || difficulty < 0) {
    throw new RangeError("difficulty must be a non-negative finite number");
  }
  if (!Object.hasOwn(GENERATORS, generator)) {
    throw new RangeError(`Unknown floor generator "${generator}"`);
  }

  const difficultyScale = difficulty * (1 + (floor - 1) * 0.12);
  const seed = options.seed === undefined ? `floor:${floor}` : options.seed;
  const generationOptions = { ...options, seed };
  delete generationOptions.floor;
  delete generationOptions.difficulty;
  delete generationOptions.generator;

  if (generator === "roguelike") {
    const width = generationOptions.width ?? 48;
    const height = generationOptions.height ?? 32;
    const template = Object.values(generationOptions.roomTemplates ?? ROOM_TEMPLATES)[0];
    const roomWidth = template?.[0]?.length ?? 7;
    const roomHeight = template?.length ?? 7;
    const cellSize = Math.max(roomWidth + 3, roomHeight + 3);
    const capacity = Math.floor((width - 2) / cellSize) * Math.floor((height - 2) / cellSize);
    generationOptions.roomCount ??= Math.min(capacity, Math.max(4, floor + 3));
  }
  generationOptions.enemyCount ??= Math.max(1, Math.round((4 + floor - 1) * difficultyScale));
  generationOptions.lootCount ??= Math.max(1, Math.round(3 / Math.sqrt(Math.max(difficultyScale, 1))));

  const result = GENERATORS[generator](generationOptions);
  result.metadata.floor = floor;
  result.metadata.difficulty = difficulty;
  result.metadata.difficultyScale = difficultyScale;
  validateConnectivity(result);
  return result;
}

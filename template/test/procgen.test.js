import test from "node:test";
import assert from "node:assert/strict";
import {
  FEATURE_IDS,
  TILE_IDS,
  ROOM_TEMPLATES,
  createBspDungeon,
  createCellularCave,
  createRandomWalkDungeon,
  createRng,
  createRoguelikeFloor,
  generateFloor,
  simplexNoise2D,
  validateConnectivity,
  valueNoise2D,
} from "../src/procgen/index.js";

function assertTilemap(map) {
  assert.equal(Number.isInteger(map.width), true);
  assert.equal(Number.isInteger(map.height), true);
  assert.equal(map.tileSize > 0, true);
  assert.equal(typeof map.tileset, "string");
  assert.deepEqual(map.layers.map(({ name }) => name), ["terrain", "features"]);
  for (const layer of map.layers) assert.equal(layer.data.length, map.width * map.height);
  assert.equal(map.layers[0].data.includes(TILE_IDS.empty), false);
  assert.equal(validateConnectivity(map), true);
}

test("seeded RNG supports reproducible methods, forks, and state restoration", () => {
  const first = createRng("run-seed");
  const second = createRng("run-seed");
  assert.deepEqual(Array.from({ length: 8 }, () => first.next()), Array.from({ length: 8 }, () => second.next()));

  const rng = createRng(42);
  assert.equal(rng.int(-2, -2), -2);
  assert.equal(rng.pick(["only"]), "only");
  assert.equal(rng.weighted([{ value: "chosen", weight: 1 }]), "chosen");
  const source = [1, 2, 3, 4];
  assert.deepEqual(rng.shuffle(source).slice().sort(), source);
  assert.deepEqual(source, [1, 2, 3, 4]);
  assert.equal(rng.chance(0), false);
  assert.equal(rng.chance(1), true);

  const snapshot = rng.getState();
  const next = rng.next();
  rng.setState(snapshot);
  assert.equal(rng.next(), next);
  const fork = createRng("parent").fork("loot");
  const sameFork = createRng("parent").fork("loot");
  assert.deepEqual([fork.next(), fork.next()], [sameFork.next(), sameFork.next()]);
  assert.throws(() => rng.weighted([["bad", 0]]), RangeError);
  assert.throws(() => rng.int(0, Number.MAX_SAFE_INTEGER + 1), RangeError);
});

test("seeded value and simplex noise are stable and coordinate-sensitive", () => {
  assert.equal(valueNoise2D(2.25, -8.5, "terrain"), valueNoise2D(2.25, -8.5, "terrain"));
  assert.equal(simplexNoise2D(2.25, -8.5, "terrain"), simplexNoise2D(2.25, -8.5, "terrain"));
  assert.notEqual(valueNoise2D(2.25, -8.5, "terrain"), valueNoise2D(2.25, -8.5, "other"));
  assert.notEqual(simplexNoise2D(2.25, -8.5, "terrain"), simplexNoise2D(2.75, -8.5, "terrain"));
  assert.throws(() => valueNoise2D(Number.NaN, 0), TypeError);
});

test("all dungeon styles reproduce seeded tilemaps and connect start to exit", () => {
  const cases = [
    [createBspDungeon, { width: 48, height: 32, seed: "bsp-run" }],
    [createCellularCave, { width: 48, height: 32, seed: "cave-run" }],
    [createRandomWalkDungeon, { width: 48, height: 32, seed: "walk-run" }],
    [createRoguelikeFloor, { width: 48, height: 32, seed: "rogue-run" }],
  ];
  for (const [generate, options] of cases) {
    const first = generate(options);
    const second = generate(options);
    assert.deepEqual(first, second);
    assertTilemap(first);
    assert.equal(first.metadata.seed, options.seed);
  }

  const rogue = createRoguelikeFloor({ seed: 8 });
  assert.equal(rogue.metadata.rooms.length >= 4, true);
  assert.equal(rogue.metadata.keySpawns.length, 1);
  assert.equal(rogue.metadata.secretRooms.length, 1);
  assert.equal(rogue.layers[1].data.includes(FEATURE_IDS.key), true);
  assert.equal(rogue.layers[1].data.includes(FEATURE_IDS.secret), true);
  assert.deepEqual(Object.keys(ROOM_TEMPLATES).sort(), ["combat", "exit", "key", "secret", "start", "treasure"]);
  assert.throws(() => createBspDungeon({ width: null }), RangeError);
  assert.throws(() => generateFloor({ seed: null }), TypeError);
});

test("connectivity validation rejects an obstructed route and floor hooks scale deterministically", () => {
  const map = createRandomWalkDungeon({ width: 32, height: 24, seed: 5 });
  const terrain = map.layers[0].data;
  const startIndex = map.metadata.start.y * map.width + map.metadata.start.x;
  const exitIndex = map.metadata.exit.y * map.width + map.metadata.exit.x;
  terrain.fill(TILE_IDS.wall);
  terrain[startIndex] = TILE_IDS.floor;
  terrain[exitIndex] = TILE_IDS.floor;
  assert.throws(() => validateConnectivity(map), /No passable path/);

  const first = generateFloor({ floor: 3, generator: "roguelike", seed: "campaign" });
  const repeated = generateFloor({ floor: 3, generator: "roguelike", seed: "campaign" });
  const easier = generateFloor({ floor: 1, generator: "roguelike", seed: "campaign" });
  assert.deepEqual(first, repeated);
  assertTilemap(first);
  assert.equal(first.metadata.floor, 3);
  assert.equal(first.metadata.difficultyScale > easier.metadata.difficultyScale, true);
});

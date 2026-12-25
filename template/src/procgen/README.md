# Procedural generation

This dependency-free module owns seeded randomness, 2D noise, and tile-based dungeon generation. Import from `template/src/procgen/index.js`; generation is synchronous, deterministic for a seed and options, and does not use ambient `Math.random`.

## Tilemap contract

Every dungeon generator returns a tilemap object with `{ width, height, tileSize, tileset, layers, metadata }`. Layer data is a flat row-major numeric array (`index = y * width + x`) with exactly `width * height` entries. `terrain` uses `TILE_IDS.empty` (`0`), `TILE_IDS.floor` (`1`), and `TILE_IDS.wall` (`2`). The `features` layer uses `FEATURE_IDS` for optional markers; feature IDs do not replace terrain collision data. Tile coordinates and spawn points use integer `{ x, y }` positions. The built-in tileset name is `procgen-basic`.

All generated maps include metadata fields `seed`, `generator`, `start`, `exit`, `rooms`, `doors`, `connections`, `keySpawns`, `secretRooms`, `lootSpawns`, and `enemySpawns`. Spawn arrays may contain fewer entries than requested when the map has too few free floor cells. Start and exit always occupy connected floor cells. `validateConnectivity(map)` returns `true` for a connected route or throws a `RangeError` when no route exists; it accepts optional `start`, `exit`, `layerName`, and `passableTileIds` overrides.

## Seeded random and noise

- `createRng(seed = 0)` accepts a finite number or string and returns `next()` in `[0, 1)`, inclusive-range `int(min, max)`, `pick(array)`, `weighted(entries)`, copy-producing `shuffle(array)`, and `chance(probability)`. Weighted entries are `{ value, weight }` objects or `[value, weight]` pairs with non-negative weights and a positive total.
- `fork(label)` creates a reproducible independent stream from a string label; it is stable regardless of how many values the parent has consumed.
- `getState()` returns a JSON-safe snapshot and `setState(snapshot)` restores it; snapshots may also be passed as the unsigned state integer.
- `valueNoise2D(x, y, seed = 0)` returns smooth seeded lattice noise in `[0, 1]`. `simplexNoise2D(x, y, seed = 0)` returns seeded 2D simplex noise approximately in `[-1, 1]`.

```js
import { createRng, valueNoise2D } from "./procgen/index.js";

const rng = createRng("campaign-17");
const roomVariant = rng.fork("room-4").int(0, 3);
const height = valueNoise2D(12.5, 4.25, "world") * 8;
```

## Dungeon generators

Each generator accepts `width`, `height`, `tileSize`, `tileset`, `seed`, and optional `lootCount` / `enemyCount` (defaults: 3 / 5). Dimensions must be integers at least 7; tile size must be positive and finite.

| Function | Method and options |
| --- | --- |
| `createBspDungeon(options)` | Binary space partitioning with rooms and orthogonal corridors. `minRoomSize` (3), `maxRoomSize` (10), `minLeafSize` (9), and `maxLeafSize` (20) control layout. |
| `createCellularCave(options)` | Cellular-automata cave; `wallProbability` (0.45) and `iterations` (5) tune the initial fill and smoothing. Keeps the largest connected open region. |
| `createRandomWalkDungeon(options)` | Bounded random walk; `steps` defaults to `ceil(width * height * 0.45)`. |
| `createRoguelikeFloor(options)` | Connected room graph using room templates, with start, exit, key, and secret rooms. Defaults to a 48 by 32 map, seven rooms, and a 0.25 chance of extra loops. Supports `roomCount`, `loopChance`, and `roomTemplates`. |

`ROOM_TEMPLATES` exposes the default 7 by 7 template rows for `start`, `exit`, `key`, `secret`, `treasure`, and `combat`. `roomTemplates` may override any of these with rectangular arrays of odd-sized strings. Every template must share dimensions, use only `# . S X K ? L E`, have a solid `#` border, and a walkable center. The symbols mark walls, walkable cells, start, exit, key, secret, loot, and enemy positions respectively.

## Difficulty-scaled floors

`generateFloor({ generator, floor, difficulty, seed, ...options })` selects a generator by `bsp`, `cave`, `randomWalk`, or `roguelike` (default). The one-based `floor` and non-negative `difficulty` determine `difficultyScale = difficulty * (1 + 0.12 * (floor - 1))`; this scales default enemy and loot slot counts and the default roguelike room count. Explicit slot counts and room count take precedence. The returned metadata includes `floor`, `difficulty`, and `difficultyScale`. If no seed is supplied, a stable `floor:<number>` seed is used; pass a run seed to reproduce the same floor across saves and reloads.

## Requests to other roles

- **Composition root / game owner:** import `generateFloor` or a specific generator and pass the map's terrain and feature layers to game-specific tile collision, rendering, and save systems. No changes to `template/src/main.js`, core services, or another role module are needed for this standalone API.
- **Gameplay owner:** consume `metadata.start`, `metadata.exit`, `metadata.keySpawns`, `metadata.secretRooms`, `metadata.lootSpawns`, and `metadata.enemySpawns` to place actors and objectives; keep those gameplay rules outside this module.
- **Graphics owner:** optionally add a tilemap renderer/tileset adapter for the returned numeric layers. Procedural generation returns data only and does not import graphics or own draw calls.

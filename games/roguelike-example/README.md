# Roguelike example

A small, dependency-free tile-based roguelite demonstrating the optional genre kit alongside procgen, RPG loot and progression, AI pathfinding, Canvas2D, UI, core scenes, and saves.

From the repository root, run:

```sh
python3 -m http.server 8000
```

Then open `http://localhost:8000/games/roguelike-example/`. The example imports the template's documented modules directly, so serve the repository root rather than this folder alone.

Move with WASD or the arrow keys. Attack by moving into an enemy, collect colored drops, then step onto the exit to choose an upgrade and continue. Runs are seeded and shareable from the **Copy run link** button; daily runs use the UTC date. Runs persist across reloads, death is permanent, and meta shards/unlocks carry into future runs.

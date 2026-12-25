# Start a new game from the template

## Play existing games

From the repository root, run `npm run play` with Node.js 20 or newer.
No dependency install is needed. It lists folders with an `index.html` and
opens the game most recently changed in Git (new uncommitted games use the
index file's modification time). To choose a game, run
`npm run play -- rhythm-example`, replacing the name with any listed folder.
Visit [http://127.0.0.1:8000](http://127.0.0.1:8000) for the game index.
The server serves the entire repository, including shared ES modules and CSS
under `template/`. Ctrl+C stops it; `PORT=8001 npm run play` selects another port.

For online play, the Pages workflow generates an index linking every game and
deploys `games/` plus `template/src/` on pushes to `main`. **The owner must enable
Settings > Pages > Source: GitHub Actions** before deployment. Find the live
site link in Settings > Pages or the workflow's deployment environment.

## Create a game

1. From the repository root, copy the template into a new game folder:

   ```sh
   cp -R template games/my-game
   ```

2. Run a static server from the new folder:

   ```sh
   cd games/my-game
   python3 -m http.server 8000
   ```

3. Open [http://localhost:8000](http://localhost:8000). Start adapting `src/demo/demo-scene.js`, and update `src/design/` for your own levels, HUD, config, or scene flow. Keep game-specific assets and rules here; changes that belong to every starter game go in `template/`.

The runnable roguelike composition example is in [`roguelike-example/`](roguelike-example/README.md). It serves from the repository root because its imports reuse the template's documented modules.

[`ember-vault/`](ember-vault/README.md) is a playable 3D ARPG-roguelike slice with seeded rooms, boss-gated floors, passive trees, loot, and persistent unlocks.

The demo begins at a level-select menu. The public `createGame(canvas, { skipMenu: true })` option starts directly in play. Music is opt-in, and `b` opens the balance tuning panel. See [`../docs/ARCHITECTURE.md`](../docs/ARCHITECTURE.md) for event contracts and [`../docs/ROLES.md`](../docs/ROLES.md) for module boundaries.

For an example using the optional ARPG composition kit, serve the repository root with `python3 -m http.server 8000` and open [`games/arpg-example/`](arpg-example/). It demonstrates top-down movement, AI-driven melee enemies, abilities, loot, equipment, progression, and local saves without a build step.

[`arpg-3d-example/`](arpg-3d-example/) uses the same kit with WebGL, a tilted follow camera, pointer picking, combat, AI, and loot. Serve it from the repository root in the same way. Choose click/tap movement or camera-relative WASD/arrow keys; click enemies to attack (in keyboard mode, move into range yourself). Aim at the arena and press E to cast a mana-powered nova at the cursor.

[`rhythm-example/`](rhythm-example/) is a small standalone game using the optional `template/src/genres/rhythm/` kit. Serve the repository root with `python3 -m http.server 8000` and open `/games/rhythm-example/`; it synthesizes its click track in Web Audio and bundles its chart as JSON.

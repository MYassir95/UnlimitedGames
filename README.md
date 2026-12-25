# UnlimitedGames

UnlimitedGames is a collection of small experimental browser-game projects. Each game lives in its own folder under `games/`; the reusable starting point is in [`template/`](template/).

## Start a new game

1. Copy `template/` into a new folder, for example `games/my-game/`.
2. Open a terminal in that folder and run `python3 -m http.server 8000`.
3. Visit [http://localhost:8000](http://localhost:8000) and start adapting `src/demo/demo-scene.js`.

The template uses vanilla JavaScript ES modules and WebGL for lightweight 3D rendering. It has no build step or third-party runtime dependencies. See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) for the module boundaries and [`docs/ROLES.md`](docs/ROLES.md) for phase-2 ownership.
# UnlimitedGames

UnlimitedGames is a collection of lightweight experimental browser games. Each experiment lives in its own folder under [`games/`](games/); [`template/`](template/) is the reusable, dependency-free starting point.

The template includes vanilla JavaScript ES modules, a small WebGL renderer, keyboard/mouse input, configurable levels and scene flow, gameplay/physics systems, event-driven VFX, optional audio, and balance tuning. It runs directly from a static HTTP server without a bundler or third-party runtime packages.

## Start a new game

Follow the short [new-game guide](games/README.md) to copy and launch the template. To run the template itself:

```sh
cd template
python3 -m http.server 8000
```

Open [http://localhost:8000](http://localhost:8000). Start at the level-select menu, press Space to play, use WASD or the arrow keys to move, and press `b` to open the balance panel. Music is off until enabled with the Music button.

See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) for runtime and event contracts and [`docs/ROLES.md`](docs/ROLES.md) for module ownership.

# UnlimitedGames

UnlimitedGames is a collection of lightweight experimental browser games. Each experiment lives in its own folder under [`games/`](games/); [`template/`](template/) is the reusable, dependency-free starting point.

The template includes vanilla JavaScript ES modules, a small WebGL renderer, keyboard/mouse input, configurable levels and scene flow, gameplay/physics systems, event-driven VFX, optional audio, and balance tuning. It runs directly from a static HTTP server without a bundler or third-party runtime packages.

## Play the current demo

With Node.js 20 or newer, run from the repository root (no install required):

```sh
npm run play
```

This serves the repository at [http://127.0.0.1:8000](http://127.0.0.1:8000),
lists every playable folder in `games/`, and opens the most recently changed
game in your default browser. Recency uses the latest Git commit touching each
game (the index file's modification time for uncommitted new games).
Choose a game explicitly with `npm run play -- arpg-3d-example`.
The home page links every game; Ctrl+C stops the server. If port 8000 is busy,
use `PORT=8001 npm run play` (PowerShell: `$env:PORT=8001; npm run play`).
If the browser cannot open automatically, follow the printed URL.

## Play online with GitHub Pages

The Pages workflow publishes a generated game index, `games/`, and the shared
`template/src/` modules on every push to `main`. **The repository owner must
first enable Settings > Pages > Source: GitHub Actions.** Once deployed, use
the site link shown in Settings > Pages or the workflow's `github-pages`
environment. Links are relative, so the site works under the repository's URL
prefix without a bundler.

To inspect the deployment files locally, run `npm run build:pages`; the output
is in the ignored `_site/` folder. Run launcher/index tests with `npm test`.

## Start a new game

Follow the short [new-game guide](games/README.md) to copy and launch the template. To run the template itself:

```sh
cd template
python3 -m http.server 8000
```

Open [http://localhost:8000](http://localhost:8000). Start at the level-select menu, press Space to play, use WASD or the arrow keys to move, and press `b` to open the balance panel. Music is off until enabled with the Music button.

See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) for runtime and event contracts and [`docs/ROLES.md`](docs/ROLES.md) for module ownership.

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
`template/src/` modules on every push to `main`. Play the latest version at
<https://myassir95.github.io/UnlimitedGames/>. A fork must first select
Settings > Pages > Source: GitHub Actions. Links are relative, so the site
works under the repository's URL prefix without a bundler.

To inspect the deployment files locally, run `npm run build:pages`; the output
is in the ignored `_site/` folder.

## Tests

```sh
npm test                      # scripts in this repository
npm test --prefix template    # shared modules
npm run test:games            # every game
```

`test:games` runs each file in `games/` whose name ends in `.test.js` or
`.test.mjs`, so a new game's tests need no setup. It fails if it finds none.
GitHub runs all three on every push and pull request, and again before each
deployment: if one fails, nothing is published, tagged or released.

## Game versions

Each deployment to the site gives a changed game a new version, tags the
deployed commit (for example `ember-vault-v0.1.0`) and publishes a GitHub
release with generated notes. There is nothing to do by hand:

- The first version is `v0.1.0`, then `v0.2.0`, `v0.3.0` and so on.
- A game changes when anything in its `games/<name>/` folder changes, or any
  `template/` file it loads. Otherwise it keeps its current version.
- The tag is created only after the deployment succeeds. If that last step
  fails, re-run it; repeating it never creates a duplicate.
- Changes merged in quick succession may share one version.

**Choose a big version:** raise the number in the game's `version.json`. Changing
`{ "major": 0 }` to `{ "major": 1 }` makes the next release `v1.0.0`.

**Version another game:** add a `version.json` containing `{ "major": 0 }` to its
folder. To show the version, add `<meta name="game-version" content="dev">` to its
`index.html` and display that value; the site build fills it in, and it stays
`dev` when run locally.

`node scripts/version.mjs plan` prints what the current commit would release,
based on the tags you have fetched. It changes nothing.

## Start a new game

Follow the short [new-game guide](games/README.md) to copy and launch the template. To run the template itself:

```sh
cd template
python3 -m http.server 8000
```

Open [http://localhost:8000](http://localhost:8000). Start at the level-select menu, press Space to play, use WASD or the arrow keys to move, and press `b` to open the balance panel. Music is off until enabled with the Music button.

See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) for runtime and event contracts and [`docs/ROLES.md`](docs/ROLES.md) for roles and template modules. Agents start with [`AGENTS.md`](AGENTS.md).

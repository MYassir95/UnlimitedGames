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
npm run smoke                 # real browser, Node.js 22+
```

`test:games` runs each file in `games/` whose name ends in `.test.js` or
`.test.mjs`, so a new game's tests need no setup. It fails if it finds none.
GitHub runs all four checks on pull requests and before each
deployment. A failure blocks publishing, tagging and release.

### Browser checks and screenshots

Use Node.js 22 or newer for its built-in WebSocket and an installed Chrome,
Chromium or Edge. No npm install is needed. Set `CHROME_PATH` to the browser
executable if it is in a nonstandard location. These commands work from the
repository root in PowerShell, Git Bash, macOS and Linux shells.

```sh
npm run smoke
npm run smoke -- --software
npm run shot -- title preparation start tree combat guardian --class ranger
npm run shot -- offer trader cooldown low-health death victory --size 1920x1080
npm run shot -- combat --class arcanist --quality low --size 960x540 --camera 25,8,3 --frames 30
npm run shot -- guardian --seed review --floor 3 --out _browser/arena.png
npm run shot -- skill1-cast skill1 skill1-end skill2 ultimate --class ranger
npm run shot -- --game arpg-3d-example --out _browser/examples
```

Both commands wait for the [shared game lock](AGENTS.md), serve the checkout on
a free loopback port and run one headless browser with a disposable profile.
Ctrl+C stops the command. Add `--software` to use SwiftShader as CI does.

`smoke` loads each game and checks for JavaScript errors, unhandled rejections,
console errors, failed requests and a missing or blank game canvas. It starts
the rhythm and roguelike examples so they draw. For each Ember Vault class it
enters through the title, Sanctuary and preparation screens, starts a run, moves, attacks,
dodges, opens and closes the menu and passive tree, then reloads and continues
the saved run. It also switches between High and Low quality in the settings. Failures produce a
report and, when possible, a screenshot in `_browser/failures/`.

`shot` defaults to Ember Vault, Warden, High quality, 1280×720 and `start`.
Pass one or more moment names as above or use `--moment tree`. PNGs go to a new
directory under the ignored `_browser/shots/` unless `--out` gives a directory
or a single PNG path. The command prints absolute paths.

- Use `--class warden|arcanist|ranger`, `--quality high|low` and `--size WIDTHxHEIGHT`.
- Both tools use `window.vaultTest` on `?test` when available. Without it, runs
  start through the game's buttons on floor 1 with a random seed. Choosing a
  seed or a higher floor requires the hook. Use `--campaign` to capture the fixed campaign map while keeping combat and loot seeded. With the hook, the default shot
  seed is `shot`.
- Moments before a run: `title`, `settings`, `sanctuary`, `permanent-tree`, `preparation`.
  In a run: `start`, `tree`, `combat`, `guardian`, `lesson` (what a new player
  is told), `trap-warning`, `trap` (as it strikes), `altar` and `shrine` (the
  oaths it offers), `sealed`, `ambush` and `opened` (the chest and its guards),
  `asleep` and `champion`, `chest`, `merchant` and `spoils` (what can be
  taken, as it stands in the zone), `pause`, `equipment`, `learnt` (the
  passive tree half way), `offer`, `trader`,
  `cooldown`, `refused`, `ready` (the ultimate can be used), `warded` (after a
  dodge, with a ward, a shell and a strengthened hit), `silenced` (just struck,
  with damage bonuses to lose), `low-health`, `death` and `victory`.
- For moments after `tree`, the tool changes a copy of the temporary profile's
  checkpoint, for example the player's place or health, continues through the
  title and waits for the state it should lead to. Smoke tests only read the
  game's checkpoints.
- Screens at rest are taken with reduced motion, so their picture is repeatable.
- `skill1`, `skill2` and `ultimate` stage a full-Focus cast in the arena. Append
  `-cast` or `-end` for the wind-up or final moments. The shot tool freezes the
  draw clock for these moments and advances combat in fixed steps.
- `--camera 25,8,3` turns 25 degrees, tilts up 8 degrees and zooms in three
  wheel steps from the default view. Use `--camera=-20,0,-2` for negative yaw.
- `--frames N` saves N consecutive animation-frame intervals in milliseconds
  beside each PNG as `.frames.json`. Software rendering can be much slower
  than playing with a GPU.
- For other games use `--game folder-name` with `start`, `--size`, `--frames`,
  `--software` or `--out`.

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

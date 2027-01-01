# Agent guide

UnlimitedGames is a collection of browser games. The main one is Ember Vault, a
3D action RPG in `games/ember-vault/`, playable at
<https://myassir95.github.io/UnlimitedGames/>. "The user" below is the
repository owner. These rules apply to every agent, whatever its role.

## Where things are

| Path | Contents | Read first |
|---|---|---|
| `games/<name>/` | One folder per game | [Ember Vault design](games/ember-vault/DESIGN.md), [new-game guide](games/README.md) |
| `template/` | Shared modules and starter game, no dependencies | [Architecture](docs/ARCHITECTURE.md) |
| `scripts/`, `.github/` | Launcher, site build, versions, PR helper, CI, skills | [Repository management](docs/REPO_MANAGEMENT.md) |
| `docs/` | Process and architecture | [Roles](docs/ROLES.md) |

Follow the delegation and model guidance and find your role in [Roles](docs/ROLES.md) and stay within what it owns. If the
work needs a change elsewhere, tell the owning role or the user.

## Run, test and build

Node.js 20 or newer. The browser commands need Node.js 22+ for WebSocket
and an installed Chrome, Chromium or Edge. No npm install is needed.
Run from the repository root:

```sh
npm run play -- ember-vault          # serve and open a game; Ctrl+C stops it
npm test                             # launcher, site build, version and test scripts
npm test --prefix template           # shared modules
npm run test:games                   # every game's tests
npm run smoke                        # all games in a real browser
npm run shot -- start --class ranger # screenshot in _browser/ (ignored by Git)
npm run build:pages                  # build the site into _site/ (ignored by Git)
```

**Only one copy of the game may run at a time, across all sessions.** Before
starting one, make sure no other session has one open; if you cannot tell, ask.
Agents always start it for tests with `NO_OPEN=1 npm run play -- ember-vault`, which opens no tab in the user's browser.
Close the browser, any headless browser and the server when the work and its PR
are done.

The [browser commands](README.md#browser-checks-and-screenshots) take the shared
lock automatically. Do not take it by hand around these commands. For manual
play, create the directory `ember-vault-running` inside the directory printed
by `git rev-parse --git-common-dir` before opening the game. If it exists, wait
and retry. Remove only your own lock after closing the browser and server.

CI runs the three test suites and smoke on every push and PR, and again before each deployment.
A failure there stops the deployment and the release.

## Always ask the user first

- Before installing any tool, package or third-party GitHub Action.
- Before using a paid asset. Free ones are the rule.

## Pull requests

- Work on a branch from the latest `main` and open a PR into `main`.
- Never merge, enable auto-merge, push to `main` or force-push. Only the user merges.
- Never commit secrets, personal details or paths from your computer.
- Report what you tested and what you could not.

## Versions and releases

Merging to `main` deploys the site, then tags and releases each game that
changed. Never create, move or delete those tags or releases by hand. Any change
in a versioned game's folder, even to its documents, gives it a new version. See
[Game versions](README.md#game-versions).

## Game direction

- "Ember Vault" is a placeholder title. Do not build branding or lore around it.
- The look is grounded dark fantasy with realistic proportions, moving toward the
  rich, moody look of Elden Ring. Never pixel art.
- The camera is high and top-down.
- Combat rewards skill, not stats alone.
- The game must stay playable in a browser from a link.
- Assets must be free and credited: check the licence on the source page before
  downloading, and add every asset to the game's `CREDITS.md`.

## Skills

Step-by-step procedures are in [`.github/skills/`](.github/skills/). If your tool
does not load them by itself, open the matching `SKILL.md` before you start:

- [open-pull-request](.github/skills/open-pull-request/SKILL.md)
- [add-free-asset](.github/skills/add-free-asset/SKILL.md): sounds, music, textures and models
- [build-figure](.github/skills/build-figure/SKILL.md): Ember Vault heroes, enemies and bosses

If you change a rule, command or path described here or in a skill, update it in
the same PR.

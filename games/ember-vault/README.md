# Ember Vault

Serve the repository root with `python3 -m http.server 8000`, then open
`http://localhost:8000/games/ember-vault/`. No installation or assets are
required. See [DESIGN.md](DESIGN.md) for scope and progression rules.

Move with WASD or arrows and hold Space to attack the nearest enemy in range.
After clearing a chamber, use the exit buttons to explore. Treasure is free;
shop items cost gold earned from kills. Open the passive tree to spend level-up
points. Clearing a combat room restores 25% of maximum health. The boss room
reveals stairs after its guardian dies. Meta upgrades,
subclasses, relics and unlocked floors are available between runs. Browser
storage checkpoints a run and retains meta progression; clearing site data
erases it. A storage warning is displayed if persistent saving is unavailable.

Use **Effects: High/Low** above the game to reduce decorative geometry,
particles and screen shake. This setting is saved with the class preferences.
The game's torchlight uses two local lights, and its fog is a screen overlay;
no external art or fonts are loaded.

Run the game tests from the repository root with
`node --test games/ember-vault/*.test.mjs`.

---
name: build-figure
description: Build or change an Ember Vault character model (hero, enemy, boss or merchant) with the Blender scripts in games/ember-vault/tools/figures, and load it in the game. Use when changing a figure's shape, armour, weapon or materials, or adding a new figure.
---

# Build a figure for Ember Vault

[The figure tools README](../../../games/ember-vault/tools/figures/README.md) has the
setup, the source packs, the commands and what each script does. Read it first. This
skill adds the order of work and the mistakes to avoid.

## Before you start

- You need Blender 5.3 or newer, the npm packages listed at the top of `pack.mjs`, and
  the CC0 packs. If any is missing, ask the user before installing it. Keep the packs and
  packages outside the repository.
- Previews and bakes use Metal on macOS and CPU elsewhere. Set `FIGURE_DEVICE`
  to a supported Cycles backend such as `OPTIX` to use another GPU.
- Adding or replacing source art also needs the
  [add-free-asset](../add-free-asset/SKILL.md) skill.

## Build

Run from `games/ember-vault/tools/figures/`, with `FIGURE_WORK` and `FIGURE_TOOLS` set
as in the README. The example uses `husk`.

1. Edit `husk.py`. Figure names use hyphens and script files use underscores:
   `hollow-king` is built by `hollow_king.py`. `kit.py` and the shared part scripts affect
   every figure that uses them.

2. Preview until it looks right. This is much quicker than baking:

   ```sh
   blender -b -Y --python-exit-code 1 --python build.py -- husk shot v=f,b,g,r
   ```

   The images are `$FIGURE_WORK/out/v_husk_f.png` (front) and `v_husk_b.png` (back). Other
   views are listed in `shoot()` in `build.py`. Check the high views `g,r`
   and use `p=shoot:17` or another clip and frame for key poses.

3. Bake, then pack. Use map size 1024 for heroes and 768 for enemies, bosses and the merchant:

   ```sh
   blender -b -Y --python-exit-code 1 --python build.py -- husk bake 1024
   node pack.mjs husk 768
   ```

   Blender can exit normally after a script error. Continue only if its output ends with
   `DONE husk`; otherwise `pack.mjs` may pack an older bake. `pack.mjs` writes
   `assets/models/husk.glb`.

4. Rebuild `motion.glb` only if the skeleton or clips changed. All figures share it, so
   check them all afterwards:

   ```sh
   blender -b -Y --python-exit-code 1 --python build.py -- motion
   # Check for DONE motion first.
   node pack.mjs motion --append
   ```

   `--append` preserves all existing clips. When editing an existing clip,
   pack against the last library without that clip, or omit `--append` for a
   full rebuild and check that all earlier timings and poses still agree.

## Add a hero or enemy

In addition to its script and model:

- If the left hand also grips something, add the name to `LEFT_GRIPS` in `build.py`.
- Add an entry to `FIGURES` in `render/figures.mjs`. The comment at the top of that file
  explains the fields. The game loads a model for every entry, so add the entry and the
  `.glb` together, or the game will not start.
- Add enemy gestures to `SWINGS`. Document the impact frame at progress 1.5.
  Give the name and timing to Combat, which assigns `enemy.kind` and attacks.
  The view passes hostile materials through `markEnemy` for the hidden hero outline.
- A new walking clip needs reverse timing in `MIRROR` in `figure-actor.mjs`.
  Check forward and reverse steps before selecting it as a gait.
- Add the name to `HEROES` or `ENEMIES` in `visuals.test.mjs`; otherwise the tests skip it.
- Add the name and its sources to `CREDITS.md`.

What an enemy does, including its attacks and their timing, belongs to the Combat role.

## Check the merchant and the Warden

The merchant is part of the cart. Keep the model out of `FIGURES` so that title
and class selection skip its download. Check `npm run shot -- merchant trader`
and verify that the shop still opens if the model fails to load.

The Warden's shield uses the `bow` socket. The game fits it to the forearm
after blending, so check the shield in the renderer. Inspect the sword path
during the third swing, Bash, Bastion, Earthsplitter, the roll and the fall.

## Check

From the repository root:

```sh
npm run test:games
npm run smoke
```

These tests check the weapon hand, reach when a blow lands, steps and falls, from
`motion.glb` and `FIGURES`. They do not open the figure's own `.glb`, so also look at it
in motion at `PLAY_VIEW` and up close. Check both sides, the wind-up, contact,
recovery, hurt and fall against pale and dark stone. Compare with an existing
figure in the same light. Include a screenshot in the PR.

Follow the one-copy rule in [AGENTS.md](../../../AGENTS.md). `npm run smoke`
and `npm run shot` acquire and release the lock themselves.

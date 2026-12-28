---
name: add-free-asset
description: Add or replace a sound, music track, texture, font or downloaded model in Ember Vault, with its licence check and credit. Use when bringing any third-party file into the game or wiring a new sound to an event.
---

# Add a free asset to Ember Vault

Paths are relative to `games/ember-vault/`. For heroes, enemies and bosses, use the
[build-figure](../build-figure/SKILL.md) skill as well.

## 1. Check the licence before downloading

- Open the asset's own source page and read the licence there. A search result or a
  copy on another site is not enough.
- It must allow changing the file and publishing it in a public repository and game.
  All art and sound so far is CC0; the fonts are SIL OFL 1.1. If the licence is unclear, or asks for more than a
  credit, ask the user before using it.
- Paid assets need the user's approval.

## 2. Prepare the file

`games/ember-vault/tools/sounds/` has scripts that cut, layer and master sounds; there are
none for textures or scenery. Use what is already installed; ask the user before
installing anything. Match the existing files:

| Kind | Location | Format |
|---|---|---|
| Effect | `assets/audio/<cue>.mp3`, or `<cue>-1.mp3`, `<cue>-2.mp3`... for variants | Mono MP3, 44.1 kHz, about 64 kbit/s |
| Music | `assets/audio/<name>.mp3` | Stereo MP3, 44.1 kHz, about 80 kbit/s |
| Surface texture | `assets/textures/<surface>_color.webp`, `_normal.webp` and `_arh.webp` | 1024 px WebP; `arh` holds occlusion, roughness and height in red, green and blue |
| Scenery model | `assets/models/<name>.glb` | GLB, reduced for the web |
| Font | `assets/fonts/<name>.woff2`, with its licence as `<name>-OFL.txt` | WOFF2, Latin subset |

- Match the loudness of the existing effects; a cue's `gain` then sets its place in the mix.
- What the first floor needs must stay under 4 MB, and what another floor adds under 3.5 MB.
  A test checks it.
- A loop needs extra matching sound on both sides: playback repeats from 0.1 s to
  0.1 s plus the loop's `length`, so the file must be longer than that.
- Do not commit the original download.

## 3. Wire it in

**Effect:** add a cue to `CUES` in `sound-library.mjs`. `clips` must equal the number of
variants; leave it out for a single file. Then play it from an existing game event in
`audio.mjs`, as the other cues do, or with `audio.play("<cue>")` from `ui/presentation.mjs`.
An unknown cue name throws an error.

**Loop:** add it to `LOOPS` in `sound-library.mjs`, with `channel: "music"` for music, so the
player's music volume applies to it.

**Surface texture:** surfaces are listed in `SURFACES` in `render/assets.mjs`. Each one
needs all three maps.

**Font:** add an `@font-face` in `style.css` and a preload in `index.html`.

**Scenery model:** load it in `loadVaultAssets` in `render/assets.mjs`.

A missing texture or model stops the game from starting, and no test catches it. Check
these in the running game.

## 4. Credit it

In `CREDITS.md`, add a row to the matching section: a link to the source page, the
author, and the files or cues that use it. When replacing or removing an asset, update
its row. Section introductions say the assets are CC0; correct that if yours is not.

## 5. Test

```sh
node --test games/ember-vault/*.test.mjs
```

The audio tests check that the MP3 files match the `CUES` and `LOOPS` tables exactly,
so an unused or missing file fails. Then hear or see it in the game, following the
one-copy rule in [AGENTS.md](../../../AGENTS.md).

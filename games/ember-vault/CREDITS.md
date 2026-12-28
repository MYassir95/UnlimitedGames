# Third-party content

## Environment

The environment art is from [Poly Haven](https://polyhaven.com) under
[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). Textures were
resized to 1024 px WebP; ambient occlusion, roughness and height are packed into
the red, green and blue channels of each `*_arh.webp`. Models were reduced for the web.

| Files | Source | Author |
|---|---|---|
| `assets/textures/floor_*` | [Monastery Stone Floor](https://polyhaven.com/a/monastery_stone_floor) | Amal Kumar |
| `assets/textures/ground_*` | [Dry Ground Rocks](https://polyhaven.com/a/dry_ground_rocks) | Rob Tuytel |
| `assets/textures/wall_*` | [Broken Wall](https://polyhaven.com/a/broken_wall) | Rob Tuytel |
| `assets/textures/rock_*` | [Dark Rock 02](https://polyhaven.com/a/dark_rock_02) | Amal Kumar |
| `assets/textures/stone_*` | [Rock Boulder Dry](https://polyhaven.com/a/rock_boulder_dry) | Dimitrios Savva, Rico Cilliers |
| `assets/models/rocks.glb` | [Rock Moss Set 02](https://polyhaven.com/a/rock_moss_set_02) | Kless Gyzen |
| `assets/models/statue.glb` | [Gothic Statue](https://polyhaven.com/a/gothic_statue) | Benny Weimer |
| `assets/models/cliff.glb` | [Namaqualand Cliff 02](https://polyhaven.com/a/namaqualand_cliff_02) | Dario Barresi, Rico Cilliers |

## Characters and monsters

The nine figures (`arcanist`, `cultist`, `elite`, `gatekeeper`, `hollow-king`,
`husk`, `ranger`, `vault-heart` and `warden` in `assets/models/`) and `motion.glb`
were made for this game with the scripts in [`tools/figures`](tools/figures/README.md).
Armour, cloth, weapons and materials are our own; the parts below come from
[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) packs, as stated on
each source page, and were recoloured, reshaped and reduced.

| Source | Author | Used in |
|---|---|---|
| [Universal Base Characters](https://quaternius.com/packs/universalbasecharacters.html) | Quaternius | skeleton, heads, hands and hair |
| [Modular Character Outfits - Fantasy](https://quaternius.com/packs/modularcharacteroutfitsfantasy.html) | Quaternius | `ranger` outfit; hoods of other figures |
| [Universal Animation Library](https://quaternius.com/packs/universalanimationlibrary.html) | Quaternius | idle, walk, run, roll, sword, hit and death clips |
| [Universal Animation Library 2](https://opengameart.org/content/universal-animation-library-2) | Quaternius | shambling, lurking and clawing clips |
| [Skeleton with rig](https://opengameart.org/content/skeleton-with-rig) | Gord Goodwin | bones of the undead |
| [Human Skull](https://opengameart.org/content/human-skull-0) | CDmir | skulls of the undead |

## Fonts

Both are under the [SIL Open Font License 1.1](https://openfontlicense.org), as stated
on each source page. It allows shipping them with the game but not selling them on
their own, and each licence text has to stay beside its font. The files are Google
Fonts' Latin subsets, unmodified.

| Source | Author | Used in |
|---|---|---|
| [IM Fell Double Pica SC](https://fonts.google.com/specimen/IM+Fell+Double+Pica+SC) | Igino Marini | `im-fell-double-pica-sc`: titles, menu entries ([licence](assets/fonts/im-fell-double-pica-sc-OFL.txt)) |
| [Alegreya](https://fonts.google.com/specimen/Alegreya) | Juan Pablo del Peral, The Alegreya Project Authors | `alegreya`: all other text and numbers ([licence](assets/fonts/alegreya-OFL.txt)) |

## Icon

`assets/icon/` was made for this game. `256.png` is a render of the Gothic Statue
above by `tools/icon/render.py`; the small sizes are drawn from `tools/icon/small.svg`.

## Code

`vendor/three/` is an unmodified subset of
[Three.js 0.188.0](https://github.com/mrdoob/three.js/tree/r188), MIT licence
([`vendor/three/LICENSE`](vendor/three/LICENSE)). To update it, replace
`three.module.js`, `three.core.js` and the files under `addons/` with the same
paths from the `build/` and `examples/jsm/` folders of a newer release. It includes
the [meshoptimizer](https://github.com/zeux/meshoptimizer) decoder by Arseny
Kapoulkine, also MIT.

## Sound and music

Everything in `assets/audio/` is
[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/), as stated on each
source page (checked before downloading). Effects were trimmed, pitched, layered,
filtered and given a short room echo; music and ambience were filtered, levelled
and cut to seamless loops. All were encoded as MP3. `levelup`, `victory` and
`fallen` are synthesized and use no recordings.

| Source | Author | Used in |
|---|---|---|
| [Dungeon Ambience](https://opengameart.org/content/dungeon-ambience) | yd | `music-explore` |
| [Boss Battle Music](https://opengameart.org/content/boss-battle-music) | Juhani Junkala (SubspaceAudio) | `music-boss` |
| [Loopable Dungeon Ambience](https://opengameart.org/content/loopable-dungeon-ambience) | JaggedStone | `ambience` |
| [Fireplace Sound Loop](https://opengameart.org/content/fireplace-sound-loop) | PagDev | `torch` |
| [100 CC0 Metal and Wood SFX](https://opengameart.org/content/100-cc0-metal-and-wood-sfx) | rubberduck | `hit`, `kill`, `hurt`, `bow`, `arrowhit`, `bolthit`, `fall`, `ui`, `raise`, `block`, `timed`, `guardbreak`, `counter` |
| [80 CC0 RPG SFX](https://opengameart.org/content/80-cc0-rpg-sfx) | rubberduck | `hit`, `hurt`, `cast`, `bolthit`, `death`, `fall`, `gold`, `item`, `seal`, `ui`, `raise`, `counter` |
| [80 CC0 Creature SFX](https://opengameart.org/content/80-cc0-creature-sfx) | rubberduck | `windup`, `bosswindup`, `death` |
| [80 CC0 Creature SFX 2](https://opengameart.org/content/80-cc0-creture-sfx-2) | rubberduck | `hurt`, `kill`, `windup`, `death`, `bolthit`, `seal`, `guardbreak`, `counter` |
| [Swishes Sound Pack](https://opengameart.org/content/swishes-sound-pack) | artisticdude | `swing`, `bow`, `dodge` |
| [Fantasy Weapons and Apparel SFX Library](https://opengameart.org/content/fantasy-weapons-and-apparel-sfx-library) | Vehicle | `swing`, `draw`, `bow`, `arrowhit`, `step`, `gold`, `item`, `raise`, `dodge` |
| [20 Sword Sound Effects (Attacks and Clashes)](https://opengameart.org/content/20-sword-sound-effects-attacks-and-clashes) | StarNinjas | `timed`, `counter` |
| [Fantozzi's Footsteps](https://opengameart.org/content/fantozzis-footsteps-grasssand-stone) | Fantozzi, uploaded by qubodup | `step` |
| [Magic Spell SFX](https://opengameart.org/content/magic-spell-sfx) | JaggedStone | `cast`, `portal` |
| [3 Dark Magic Spells](https://opengameart.org/content/3-dark-magic-spells) | qubodup | `portal` |
| [CC0 Deep Monster Roar](https://opengameart.org/content/cc0-deep-monster-roar) | trazzz123 | `bossdeath` |
| [Stone Door](https://opengameart.org/content/stone-door) | bonebrah | `seal`, `bossdeath` |

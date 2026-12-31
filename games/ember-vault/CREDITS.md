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

The figures (`arcanist`, `archer`, `acolyte`, `bearer`, `bulwark`, `cultist`, `elite`, `gatekeeper`, `hollow-king`,
`husk`, `merchant`, `ranger`, `stalker`, `vault-heart` and `warden` in `assets/models/`) and `motion.glb`
were made for this game with the scripts in [`tools/figures`](tools/figures/README.md).
Armour, shields, cloth, weapons and materials are our own; the parts below come from
[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) packs, as stated on
each source page, and were recoloured, reshaped and reduced.

| Source | Author | Used in |
|---|---|---|
| [Universal Base Characters](https://quaternius.com/packs/universalbasecharacters.html) | Quaternius | skeleton, heads, hands and hair, including the merchant’s face and beard |
| [Modular Character Outfits - Fantasy](https://quaternius.com/packs/modularcharacteroutfitsfantasy.html) | Quaternius | `ranger` outfit and the hoods of `archer`, `arcanist` and `cultist` |
| [Universal Animation Library](https://quaternius.com/packs/universalanimationlibrary.html) | Quaternius | idle, walk, run, roll, sword, hit and death clips |
| [Universal Animation Library 2](https://opengameart.org/content/universal-animation-library-2) | Quaternius | shambling, lurking and clawing clips |
| [Skeleton with rig](https://opengameart.org/content/skeleton-with-rig) | Gord Goodwin | bones of `husk`, `elite`, `hollow-king`, `bulwark`, `archer`, `stalker` and `bearer` |
| [Human Skull](https://opengameart.org/content/human-skull-0) | CDmir | skulls of `husk`, `elite`, `hollow-king`, `archer`, `stalker` and `bearer` |

## Fonts

Both are under the [SIL Open Font License 1.1](https://openfontlicense.org), as stated
in the licence file beside the source, and are kept here with their licence texts.
They were cut down to the Latin letters, figures and signs the game uses.
Marcellus reserves its name, so the reduced copy is called "Vault Inscription".

| Files | Source | Author |
|---|---|---|
| `assets/fonts/inscription.woff2`, [licence](assets/fonts/inscription-OFL.txt) | [Marcellus](https://github.com/google/fonts/tree/main/ofl/marcellus) | Brian J. Bonislawsky (Astigmatic) |
| `assets/fonts/commissioner.woff2`, [licence](assets/fonts/commissioner-OFL.txt) | [Commissioner](https://github.com/google/fonts/tree/main/ofl/commissioner), flared, weights 400 to 700 | The Commissioner Project Authors |

## Ornaments

The frames, the rule and the seal in `assets/ornaments/` were drawn for this game.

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
and cut to seamless loops. All were encoded as MP3. `levelup`, `victory`,
`fallen`, `heartbeat`, `star`, `starcall`, `shade`, `orbarm`, `orbfizzle`, `drained`, `refund`,
`ambience-gate` and `ambience-vault` are synthesized and use no recordings. The scripts for the newer sounds are in [`tools/sounds`](tools/sounds/README.md).

| Source | Author | Used in |
|---|---|---|
| [Dungeon Ambience](https://opengameart.org/content/dungeon-ambience) | yd | `music-gate` |
| [Dark Shrine Loop](https://opengameart.org/content/dark-shrine-loop) | qubodup, after yd | `music-court` |
| [Ancient caverns (horror ambient loop)](https://opengameart.org/content/ancient-caverns-horror-ambient-loop) | congusbongus | `music-vault` |
| [Determined Pursuit (epic orchestra loop)](https://opengameart.org/content/determined-pursuit-epic-orchestra-loop) | Emma_MA | `guardian-gate` |
| [Laments of the War](https://opengameart.org/content/laments-of-the-war) | Cethiel | `guardian-court` |
| [Cinematic percussion loop](https://opengameart.org/content/cinematic-percussion-loop) | Marwan Antonios | `fight-*` |
| [Boss Battle Music](https://opengameart.org/content/boss-battle-music) | Juhani Junkala (SubspaceAudio) | `guardian-vault` |
| [Loopable Dungeon Ambience](https://opengameart.org/content/loopable-dungeon-ambience) | JaggedStone | `ambience-court` |
| [Fireplace Sound Loop](https://opengameart.org/content/fireplace-sound-loop) | PagDev | `torch` |
| [100 CC0 Metal and Wood SFX](https://opengameart.org/content/100-cc0-metal-and-wood-sfx) | rubberduck | `hit`, `kill`, `hurt`, `bow`, `arrowhit`, `bolthit`, `fall`, `ui`, `stagger`, `wardhit`, `chest`, `learn`, `refuse`, `far-court`, `fight-*`, `ledge-warn`, `blades`, `blades-warn`, `unseal`, `wake`, `bash`, `split`, `bastion`, `reprisal`, `fan`, `loose`, `snareshut`, `raincall`, `rainhit`, `rainend`, `clang`, `turn`, `raise`, `block`, `timed`, `guardbreak`, `counter`, `orbburst`, `pin`, `pinwall`, `pinned`, `dodgenow`, `flank`, `faint`, `dread`, `buy`, `spend`, `turned-*`, `reel` |
| [80 CC0 RPG SFX](https://opengameart.org/content/80-cc0-rpg-sfx) | rubberduck | `hit`, `hurt`, `cast`, `bolthit`, `death`, `fall`, `gold`, `item`, `seal`, `ui`, `dodge`, `trade`, `lift`, `far-court`, `fight-court`, `ledge-warn`, `blades`, `vent-warn`, `unseal`, `rise`, `wake`, `bash`, `snare`, `snareshut`, `quake`, `raise`, `counter`, `orb`, `pinwall`, `pinned`, `buy`, `spend`, `turned-gate`, `reel`, `regrave` |
| [80 CC0 Creature SFX](https://opengameart.org/content/80-cc0-creature-sfx) | rubberduck | `windup`, `bosswindup`, `death`, `far-gate`, `rise`, `wake`, `leech`, `turn`, `reel`, `regrave` |
| [80 CC0 Creature SFX 2](https://opengameart.org/content/80-cc0-creture-sfx-2) | rubberduck | `hurt`, `kill`, `windup`, `death`, `bolthit`, `seal`, `far-vault`, `guardbreak`, `counter`, `faint`, `dread` |
| [Swishes Sound Pack](https://opengameart.org/content/swishes-sound-pack) | artisticdude | `swing`, `bow`, `pin`, `fan` |
| [Fantasy Weapons and Apparel SFX Library](https://opengameart.org/content/fantasy-weapons-and-apparel-sfx-library) | Vehicle | `swing`, `draw`, `bow`, `arrowhit`, `step`, `gold`, `item`, `pinned`, `primed` |
| [Fantozzi's Footsteps](https://opengameart.org/content/fantozzis-footsteps-grasssand-stone) | Fantozzi, uploaded by qubodup | `step` |
| [Magic Spell SFX](https://opengameart.org/content/magic-spell-sfx) | JaggedStone | `cast`, `portal` |
| [3 Dark Magic Spells](https://opengameart.org/content/3-dark-magic-spells) | qubodup | `portal` |
| [CC0 Deep Monster Roar](https://opengameart.org/content/cc0-deep-monster-roar) | trazzz123 | `bossdeath` |
| [Stone Door](https://opengameart.org/content/stone-door) | bonebrah | `seal`, `bossdeath`, `unseal` |
| [100 CC0 SFX #2](https://opengameart.org/content/100-cc0-sfx-2) | rubberduck | `shatter`, `far-court`, `rift`, `riftburst`, `collapse`, `starbolt`, `starend`, `orbburst` |
| [75 CC0 breaking / falling / hit sfx](https://opengameart.org/content/75-cc0-breaking-falling-hit-sfx) | rubberduck | `slam`, `far-gate`, `ledge`, `rise`, `split`, `starend`, `clang`, `turn`, `echo` |
| [Breaking Rock](https://opengameart.org/content/breaking-rock) | themightyglider | `slam`, `stagger`, `ledge`, `rise`, `split`, `starbolt`, `rainend`, `echo` |
| [Moving Boulder](https://opengameart.org/content/moving-boulder) | themightyglider | `slam`, `far-gate`, `fight-vault`, `echo` |
| [Catching fire](https://opengameart.org/content/catching-fire) | themightyglider | `learn`, `ready`, `laststand`, `vent`, `oath`, `ignite`, `flare` |
| [Cave In](https://opengameart.org/content/cave-in) | StarNinjas | `far-vault` |
| [Muffled Distant Explosion](https://opengameart.org/content/muffled-distant-explosion) | NenadSimic | `far-vault` |
| [Fire Staff Sound Effects](https://opengameart.org/content/fire-staff-sound-effects) | LEGIT Audio | `far-vault` |
| [Tree Creaking](https://opengameart.org/content/tree-creaking) | Department64, uploaded by AntumDeluge | `far-gate` |

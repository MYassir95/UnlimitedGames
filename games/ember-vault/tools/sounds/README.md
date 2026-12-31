# Sound sources

These scripts make the drums, the heartbeat, the ambience of the first and last floor,
the distant sounds and the newer effects in `assets/audio/`, and cut the newer music
to loops. The game does not load this folder; it is only needed to change a sound.

There are two sets of recipes. `build.py` came first. `build.mjs` makes the orb, the pinning
shot, the fight signals, the drums of a guardian's second half, buying and spending, a guardian
reeling at a wall, the King's returning blow, the gravebound and returned Focus; it needs only Node.js and FFmpeg.

For `build.py` you need Python 3.12 or newer with NumPy and SciPy, and FFmpeg on the path. The
recordings are not stored here. Download the CC0 packs named in
[CREDITS.md](../../CREDITS.md) and unpack each into a folder named like the end of its
source link, such as `80-cc0-rpg-sfx/`. Seven single files need the names the script uses:

| Folder | File |
|---|---|
| `cinematic-percussion-loop/` | `percussion.wav` |
| `dark-shrine-loop/` | `shrine.flac` |
| `ancient-caverns-horror-ambient-loop/` | `caverns.ogg` |
| `determined-pursuit-epic-orchestra-loop/` | `pursuit.wav` |
| `laments-of-the-war/` | `lament.flac` |
| `cave-in/` | `cave_in.ogg` |
| `muffled-distant-explosion/` | `explosion.wav` |

```sh
python build.py /path/to/recordings            # everything
python build.py /path/to/recordings slam-1 fight-gate
node build.mjs /path/to/recordings orb-1 dread
node mix.mjs                                   # are warnings heard in a busy fight?
```

- `mix.mjs` fights by the game's rules, mixes what the game would play from the real files and
  tells how many enemy warnings are drowned out. Run it after changing a level or a warning.
  `--save=folder` keeps each fight as a sound file.
- `kit.py` holds the building blocks: noise, drums, bells, rooms, loops and mastering.
  `build.py` holds one recipe for each sound, with its loudness and bit rate. `kit.mjs` and
  `build.mjs` are laid out the same way.
- Loops are printed with their exact length in samples. Copy it to `LOOPS` in
  `sound-library.mjs` when it changes, or the loop will stumble.
- Listen to the result in the game. Numbers show that a sound is loud enough and that
  a loop has no click, not that it is good.

# Figure sources

These Blender scripts build every hero, enemy and the merchant in `assets/models/`. The game
does not load this folder; it is only needed to change a figure.

You need Blender 5.3 or newer, Node.js, and a folder with the npm packages listed
at the top of `pack.mjs`. The CC0 packs in [CREDITS.md](../../CREDITS.md) are not
stored here. Unpack them like this:

| Folder in `$FIGURE_WORK` | Contents |
|---|---|
| `packs/ual/`, `packs/ual2/` | Universal Animation Library 1 (`Unreal-Godot/UAL1_Standard.glb`) and 2 (copy `Unreal-Godot/UAL2_Standard.glb` to `packs/ual2/UAL2.glb`) |
| `packs/base/` | Universal Base Characters, `Base Characters/Godot - UE/` in `g/`, `Base Characters/Textures/` in place and the rigged glTF hairstyles in `hair/` |
| `packs/outfits/g/` | Modular Character Outfits, glTF version, with its `Modular Parts/` |
| `oga/` | `fgc_skeleton.blend` and `skull/skull-obj/` from OpenGameArt |

Use the free Standard editions. Keep the packs, installed packages and an empty
`out/` directory outside the repository. Disable auto-execution with Blender's
`-Y` option when importing downloaded files. Previews and bakes use Metal on
macOS and CPU elsewhere. For an NVIDIA GPU with OptiX, set `FIGURE_DEVICE=OPTIX`
(in PowerShell, `$env:FIGURE_DEVICE='OPTIX'`). Check for `DONE <name>` in
Blender's output before packing, as a failed script can leave an older bake.

```sh
export FIGURE_WORK=/path/to/work FIGURE_TOOLS=/path/to/npm-folder
blender -b --python build.py -- warden shot v=f,b     # quick preview images
blender -b --python build.py -- warden shot v=g,r p=slash:8 mood   # high camera, a pose, light like the arena
blender -b --python build.py -- warden bake 1024      # model and maps
node pack.mjs warden 1024                             # heroes 1024, enemies 768
blender -b --python build.py -- motion && node pack.mjs motion
```

- Each figure has its own script, such as `warden.py`. `kit.py` holds the mesh and
  material helpers; `body.py`, `people.py`, `bones.py`, `armour.py`, `robe.py` and
  `weapons.py` hold parts that figures share.
- `worn.py` holds the weathered look: worn iron, heavy cloth, leather, dull steel, fur
  and stone, plus layered shoulder plates, ridged knees, pelts, torn cloaks and chains.
  Every figure uses it, and it also holds the shared boots and greaves.
  Keep wear and rivets 1-2 cm wide, because that is about one pixel in the game.
- `rig.py` fits the shared skeleton and imports the library clips. `author.py` makes
  the clips the libraries lack: bow, staff, cleave, smash, pound and heavy stances.
- `archery.py` builds the Ranger and archer bows, quivers, strings and shafts.
- `motion.glb` holds all clips once, for every figure. When adding clips to the
  same rig, use `node pack.mjs motion --append` after the Blender export to
  keep every existing sample intact. Use the full rebuild to change a clip.
- Figures are about 1.83 m tall, face -Y in Blender and hold the weapon in the right
  hand (-X) along the `weapon` bone. In game they face +z.
- Clip frames, reach and stance per figure are set in `render/figures.mjs`. After a
  change there, run the tests: they check that blows land at the damage moment and
  that steps and falls match their sounds.

## Enemy clips

`author.py` runs `enemy_motion.py` on the same skeleton. The stance supplies
the upper body during travel. Frames count from zero at 24 fps. All figures can
use `hit` for minor hurt, `death` for falling, and `stagger` for a broken guard.
The reel peaks at 5. Hold the slump at 16–21 and recover by 30.

| Figure | Stance and action | Contact |
|---|---|---|
| archer | `hunter` carries a low bow. `shoot` draws it to the jaw. | Release at 17 from the left-hand bow. The hand and weapon share the shaft weight, so turning the weapon through half a turn collapses it at 18. |
| acolyte | `prayer` keeps the censer low. `ritual` raises both hands. | Mark at 20 with the coal over the target line. |
| bulwark | `advance` holds the shield across the front. `shove` drives it forward. | Left-hand shield hits at 17, sword stays back. |
| stalker | `crouch` holds both hooks low. `prowl` is the crouched run on the 22-frame running stride. | `leap` coils at 11, clears the ground at 15 and lands at 19. |
| bearer | `laden` stoops under the fire cage. `trudge` uses the 32-frame walking stride. | `burst` folds up at 16 and opens at 20. Centre the blast on the carrier. |

## Merchant

Build `merchant.py` like an enemy with 768 px maps. `trade_motion.py` gives
the trader a 110-frame `appraise` loop and a 40-frame `greet` gesture. The
bottle reaches the customer at 18. The stall loads the mesh only for a
playable floor. Keep it out of `FIGURES` and the combat actor list.
Check the hands, the hanging cloth and the cart with `npm run shot -- merchant`.

## Skill clips

`skill_motion.py` adds short actions on the same rig. The caller supplies
displacement, projectiles, skill effects and transitions back to locomotion.

| Figure | Frames |
|---|---|
| Warden | `bash` leads with the armoured left forearm at 11. The short heater rides on the `bow` socket. `render/warden-shield.mjs` fits that socket to the forearm after blending, including when both hands hold the sword. Inspect it in game because a raw Blender clip still puts that socket in the palm. `earthsplitter` raises the sword with both hands at 10 and strikes the ground at 16. `bastion` holds guard on a 40-frame loop. |
| Arcanist | Start `blink` at the exit, catch at 4 and recover by 15. `channel` raises both arms by 12, sustains on 12–24 and lowers by 32. |
| Ranger | Release the spread in `fan` and the high shot in `rain` at 10 from the left-hand bow. `snare` throws low from the right hand at 11. Hide the shaft after release and during the trap throw. |

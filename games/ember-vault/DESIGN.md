# Ember Vault: first playable slice

Descend through continuous procedural zones as one of three exiles, defeat each floor's
guardian, and carry knowledge back after victory or permanent death. Combat is
real-time in a mouse-controlled, tilted 3D view. Three.js renders textured stone, real
shadows and torchlight; heroes and enemies are skinned, animated models.

## Slice

- Choose Warden, Arcanist, or Ranger. Move with WASD or arrows, or
  by clicking, whichever layout the player picks; the character faces the cursor
  independently of movement. A held click follows the cursor, and does so again once the
  enemy it was held on is dead. Space dodges and E attacks on the spot in both layouts.
  The camera never turns: it looks down at about 60 degrees, steep enough that a boss
  between it and the hero hides little of the hero and that warnings keep their shape. The wheel zooms
  between 16 and 24 metres (20 at the start), which keeps the space around the hero in view.
  While a guardian's arena is sealed the camera eases 4 metres further back and sets the hero
  a little higher on screen, so that at the starting zoom the longest line warning fits below
  the guardian's health bar from every side (`framing.mjs`). A new line attack longer than
  11 metres needs that framing changed; its test says so.
- Fights reward reading attacks. Every enemy attack warns, commits, hits once and
  leaves an opening, so nearly all damage can be avoided.
- The Warden can also hold right click or F to block; the two act as one
  control. Raised at the moment a dodge would work, the shield stops the blow
  and opens the enemy to one heavy counter.
- Seeded zones contain winding paths, enemy packs, treasure, a shop, and a
  guardian arena. The minimap reveals explored terrain. The arena locks during
  the fight; the defeated guardian opens a portal to the next zone. Two floors are initially available and a
  third is unlocked for future runs by winning.
- Earn XP and spend level-up points on connected nodes in an in-run tree.
  Class and unlocked subclass branches include trade-off keystones. The whole
  run tree can be reset for free. Treasure and purchased items last only for
  the run; weighted rarities and item pairs provide build choices.
- Spend persistent embers between runs on a separate, much larger tree. Hardship nodes
  make the vault harder and raise the embers earned. At most 40 other nodes can be owned,
  so every hero is a build, and any node can be returned for its full price between runs.
- Defeating a milestone guardian unlocks an item for subsequent runs and a
  subclass for the selected class. Completing a run can unlock a persistent relic that
  may be equipped before a later run.
- Active runs are checkpointed; legacy room-based saves resume at the new
  zone entrance with their character, rewards and defeated guardian preserved.
  Death and victory end the run permanently, and so does ending it from the pause menu.
  Only meta currency, unlocks, tree purchases, and owned/equipped relics persist.

## Data and composition

Classes, trees, items, bosses, and unlock rules are tables in game-owned
modules. Tree prerequisites and stat modifiers share pure functions so content
can grow without UI-specific rules. A seeded, widened cave tilemap and its
smoothed contour build each continuous zone, with connected points of
interest and grid navigation. Static surfaces and rocks are batched and remain
drawn as the camera moves. Existing zone saves retain their old layout.
The roguelike kit owns the run lifecycle and save slots. The ARPG kit
provides the 3D camera and RPG services, while core supplies the
event bus and save store. Game rules, UI, and combat remain in this folder.
Serve the repository root over HTTP because the game imports template modules.

`hud.mjs` writes the in-game display from values `game.mjs` hands it, touching the page only
when one changes. `screens.mjs` holds every full-screen menu and knows nothing of the rules: `game.mjs` gives it
the functions it needs. `GAME_TITLE` in `game.mjs` is the only place the name is set.
`title-scene.mjs` composes the view behind the start screens with the game's own renderer: the
selected hero in the first guardian's hall. `render/sky.mjs` holds the low sun, sky and mist used
only there; the levels keep their own light. A saved run stays closed until **Continue
descent**, so opening the page builds one zone either way. The 3D view stops drawing while a
tree covers it, and the whole interface scales with the window.

`tree-view.mjs` shows any passive tree from data. `tree-layout.mjs` works out places, routes,
costs and search without drawing, and `tree-art.mjs` draws the nodes. New nodes, regions and
effects need no change there. A node may add `play` (one line on how it changes your play)
and `icon`. Ownership, prices and what can be taken or returned come in as functions. The
tree is a canvas, redrawn only when something changes, with a hidden list of the same nodes for
the keyboard and screen readers. Refunds are full price but only between runs: `metaTree()` in
`game.mjs` locks the tree while a run is saved, because `passives.mjs` does not check it.

The permanent tree is a web, not a grid. `meta-tree.mjs` holds its regions, nodes, effect
wording and `BUILD_LIMIT`; `meta-layout.mjs` places each region from one template, so all
seven fill equal slices. A node can be bought when it is a `start` node or any node in its
`links` is owned; the in-run tree still needs all of `requires`. Node ids are saved, so never
rename or reuse one. A new effect needs a line in `EFFECT_TEXT` and a rule that reads it.
`classId: "warden"` marks nodes that only do something for a hero with a shield.

A descent can be left in two ways. `leaveRun()` in `game.mjs` saves it and shows the title screen.
`fight.mjs` adds the fight's timers to every checkpoint: guard, dodge, own swing, broken focus,
shots and enemy attacks. So neither leaving nor reloading the page mends the shield or calls off a
blow; a new timer that matters in a fight belongs there too. `endRun()` ends it as "You turned
back" and pays `runEmbers()` with `early`, without the fixed 3 embers, or starting and ending
descents would earn them. It unlocks nothing. Starting over a saved descent pays the same. A hero
at 0 health dies whichever way is chosen. The end of a run is saved before its embers, so closing
the page cannot pay twice.

`passives.mjs` holds buying, refunds, the ember reward and the effects on a run. All damage
bonuses are added together, a counter included, and never multiply. Being hurt stops all
damage from passives of both trees, flat or conditional, for `FOCUS_BREAK` (4) seconds; a
timed block does not hurt, so it keeps them. Damage from items, relics and subclasses stays.
A block without timing costs the same share of health however much health has been added, up
to the full blow (`suffer`). `heroStats()` builds the hero's numbers for the game and the tests. Upgrades from the old ten-node tree are returned as embers at the next start without a
run in progress; the amount waits in `preferences.refundedEmbers` for the screen to show.

`balance-search.mjs` is only for tests. It looks for the strongest builds that can really
be bought and lets them fight each guardian without dodging. No build found may win by
trading blows with the permanent tree alone. Holding the shield without timing is also tried
with every way to spend 4, 6 and 8 levels, the most a run gives by each guardian: it loses to
all three with the passives of the run, and with both trees may at best scrape past the first
two. Two gaps remain: items, whose damage does not stop when hurt, and standing still without
the shield, which can still beat the first two guardians with both trees.

`attacks.mjs` holds every enemy attack as data: timing, reach, damage and shape.
The rule that hits the player and the warning on the ground both read that shape,
and a test compares them. Every attack shows one cue, "dodge now", `DODGE_CUE` (0.4) seconds before it lands. That
is a separate moment from the lock, when the area stops following the player, which comes
0.25 to 0.95 seconds before the blow depending on the attack. The cue cannot follow the
lock: a dodge protects for only 0.22 seconds, so the same signal would mean "now" for one
attack and "wait" for another. `windupState()` in `visuals.mjs` gives both: `cueIn`,
`cued` and `flash` for the cue, `lock`, `locked` and `snap` for the lock. Anything that
restyles the warnings should take the signal to dodge from the first three. The slam locks
0.15 seconds after its cue, so `flash` holds until it has turned for the last time. `combat.mjs` runs the attacks and the dodge without
drawing anything; its `DODGE` table holds the dodge numbers. `controls.mjs` holds
the key bindings, control lists and hints of both layouts. `interact.mjs` lists what the
hero can use from where he stands; the G key, the label on the object and the buttons all
read that one list. Boss health in
`data.mjs` is set for fights of roughly 25 to 60 seconds without upgrades. Saves
from before that change keep the share of health their boss had left.

`guard.mjs` holds the Warden's shield, also without drawing. Classes with `shield` in
`data.mjs` have it. Its timed window is as long as a dodge protects, so one press after
the cue serves both. The shape of a warning says which answer works: `isBlockable()`
accepts cones and lines, while circles and rings must be dodged. A shot has no shape and
can always be blocked; a timed block stops it without opening the shooter. Holding is
kept in check by the guard it costs, the damage that leaks through, the slow walk and
the round attacks. The leak decides most of this: the guard refills between a guardian's
blows, so changing its size does little. The `GUARD` table is part of `stats()`, so an
`effects` entry named `timedWindow`, `counterArea` or any other key there adds to it;
`SHIELD` is fixed. `guardState()` gives the HUD the guard left and whether the shield is
up, broken or ready to be timed. The Block meter
shows it under the health bar and at the hero's feet; `guardLook()` in `hud.mjs` picks its state.
`shield()` in `render/figure-actor.mjs` only reads this state to pick the Warden's
poses, and `sway()` makes an open enemy reel; neither changes a rule or a time.

Combat exposes game-local bus events for presentation integrations:
`vault:attack:start` identifies the attacker and, for enemies, the attack, its
wind-up time and position; `vault:attack:strike` follows when that attack hits its
area, whether or not the player is in it. `vault:dodge:start` carries position,
direction and duration, and `vault:dodge:evade` names the attacker and attack that
a dodge's invulnerability avoided. `vault:guard:raise` says whether the shield can be
timed; `vault:guard:block`, `vault:guard:timed` and `vault:guard:break` name the attacker and
attack with the hero's position, facing and `share` of guard left; `vault:guard:bypass`
gives the `reason` a raised shield did not help, `round` or `behind`; and
`vault:guard:counter` names the target and every enemy `struck`. `vault:projectile:spawn` and
`vault:projectile:move` carry the projectile kind, position and direction,
`vault:impact` carries the attacker, target, damage, position, direction,
projectile kind, killing and `counter` flags, and `blocked` (`block` or `break`), and `vault:enemy:death` identifies the
defeated enemy and its position. Projectile kind and direction are absent for
enemy melee impacts. These transient events are not saved.

`effects.mjs` turns those events into swing trails, projectile streaks, impacts,
dodge dust, the ground thrown up by enemy blows, and falling bodies' dust and ash.
It holds state, timing, sizes and colours (`STYLES`, `SWING`) and
only writes sprites and bands into a batch, so the renderer can change without
touching it. It is capped by `EFFECT_LIMITS`, freezes during hit stop, and does
nothing while high effects are off, except for the shield. Effects are matter first (dust, stone, wood, ash) with
a few small sparks. Burning ground belongs to the wind-up warnings, which are drawn after
the effects, so effects never tint or cover them; a blow leaves no scorch or glow behind, because
that would read as another warning.

The `vault:guard:*` events have effects of their own, placed on the raised shield (`SHIELD_FACE`, which a test compares
with the posed figure). A held blow lights the shield's rim and sprays sparks and splinters off its edge. A timed one is
paler and drives everything at the attacker. A broken guard has no flash: the rim glows dull red, parts and drops among
wood and dirt thrown back past the hero. The counter is the heaviest, and only the enemy it was aimed at gets it.
The rim shows through bodies, so an enemy pressed against the shield cannot hide it. With high effects off these four
stay, with fewer particles, because a held blow would otherwise look like a missed one.

## Rendering

`render/view.mjs` draws the game state with the vendored Three.js and never
changes it. The ARPG kit's camera stays authoritative, so picking and damage
numbers match the picture.

- `terrain.mjs` builds the ground and cliffs from the collision contour.
  `scenery.mjs` places props from the zone and seed alone, never the player's
  position, so nothing appears or disappears while walking. Solid props stand
  clear of walkable ground; loose stone on it stays flat.
- `ruins.mjs` plans the great ruins, trees and the drop, and `masonry.mjs` lays their
  stones. Each guardian's hall is recognisable: pointed arches and colossi on the first
  floor, a colonnade before a giant throne on the second, the ribs of a shattered dome
  on the third. Paths repeat their hall's stonework at the entrance, treasure and shop.
  Buttresses, columns and trees stand only on solid ground, and rock stacks in the drop
  stay lower than the floor.
- Tall scenery makes way for the view. Whole stones draw back into the wall one by one,
  and trees and statues are cut along one clean edge. Neither uses a dotted fade.
  Light shafts thin out where they would cross the view of the hero.
- `materials.mjs` holds the shaders, `environment.mjs` and `props.mjs` the lights,
  flames, portal and scenery meshes, and `overlays.mjs` the health bars of ordinary enemies and
  ground warnings, which draw after everything else on both quality settings.
- `overlays.mjs` draws a warning as charred stone with heat in the gaps of the paving. The
  arena's stones come from `SLABS` in `materials.mjs`, which the floor uses too. Until the cue the gaps
  only smoulder and a hot seam closes round the border; at the cue everything ignites. The border's outer side is
  the exact edge of the hit, and only its inner side is ragged.
  At the cue to dodge the border thickens to near white, the area lights up and a "!" appears over the attacker.
  That light stays below the luminance where the glow in `post.mjs` starts, so the figures inside stay dark and
  readable. The "!" slides sideways beside its attacker's head rather than cover the hero.
  An open enemy carries a cracked iron shield instead. Its bright metal drains and its halves close as `opened` runs
  out. It also keeps clear of the hero, and lies under every "!".
- `batch.mjs` gives `effects.mjs` the same interface as the template's soft batch, and lights smoke,
  debris and blade trails with the sun, its shadows and the braziers.
- `figure-actor.mjs` draws every hero and enemy: one skinned model per kind, shared by
  all enemies of that kind, moved by the clips in `motion.glb`. `figures.mjs` sets the
  clips, frames and weapon reach per figure, and `SWINGS` the motion of each enemy attack; `motion.mjs` reads and blends them.
- Figures follow the game and never lead it. Feet follow distance covered, attacks and
  falls follow their progress, and the strike reaches forward when damage lands.
- The body always faces the aim at once; the legs catch up. Standing still, the feet stay
  planted until the body has turned too far, then step round one after the other. Moving,
  the hips swing toward the movement and each step is laid along the ground covered.
  `plant()` in `figure-actor.mjs` does this after the clips are blended, and lets go of
  the feet when a one-off clip such as a fall takes over the legs.
- Trails, projectile releases, footsteps and falls are read from the posed figure, so
  they stay on the weapon and the feet. Low quality uses the same figures.
- `smoothing.mjs` keeps motion even. The game moves in 60 steps a second and screens
  refresh at other rates, so the camera, clock, figures, projectiles, dodge roll and
  ground warnings are all drawn at the same point between two steps. Anything new that
  moves needs the same treatment, or it will judder. Dodges, charges and leaps are fast
  movement, so they glide too. Screen shake is added on top, unsmoothed, and `snap()`
  goes next to any code that places the camera instead of moving it.
- `post.mjs` draws High quality's scene once, then adds glow and tone mapping in one pass.
  Extra full-screen passes over the multisampled scene are expensive, so avoid them.
- `pacing.mjs` lowers the resolution, never below 62%, when frames arrive slower than the
  screen shows them. It goes back to full if that does not help, and tries one step
  sharper in each new zone.
- `tools/figures/README.md` explains how to rebuild or add a figure.

## Sound

`audio.mjs` plays everything through the template's audio module. It listens to
the combat events above, so sound does not depend on the quality setting;
`game.mjs` only tells it about new zones, each drawn frame, saved volumes and the
moments without an event (portal, item, victory).

- `CUES` sets each effect's level, number of variants, pitch range and how many
  copies may overlap. At most 24 effects play at once; the oldest gives way.
- Impacts start in the same call as `vault:impact`, before hit-stop, and skip the
  silence MP3 encoding adds. Footsteps follow the stride; bodies land with the dust.
- `LOOPS` holds the music, cavern and torch beds. Each file has spare audio around
  its loop points, so browsers that pad MP3s differently still loop cleanly.
- Files are requested after the title menu appears and decoded after the first
  click or key. A file that fails leaves only that sound silent.

## Deferred

Open-world streaming, additional biomes and enemy archetypes, complex skills,
a larger in-run tree, advanced loot affixes, controller
support, cloud saves, and balancing for a full release are outside this slice.
The floor cap is three; later wins do not unlock an unimplemented fourth floor.

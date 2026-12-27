# Ember Vault: first playable slice

Descend through continuous procedural zones as one of three exiles, defeat each floor's
guardian, and carry knowledge back after victory or permanent death. Combat is
real-time in a mouse-controlled, tilted 3D view. Three.js renders textured stone, real
shadows and torchlight; heroes and enemies are skinned, animated models.

## Slice

- Choose Warden, Arcanist, or Ranger. Move camera-relative with WASD or arrows, or
  by clicking, whichever layout the player picks; the character faces the cursor
  independently of movement. A held click follows the cursor, and does so again once the
  enemy it was held on is dead. Space dodges and E attacks on the spot in both layouts.
  Drag right or middle mouse to orbit, use the wheel to zoom, and press R to reset.
- Fights reward reading attacks. Every enemy attack warns, commits, hits once and
  leaves an opening, so nearly all damage can be avoided.
- Seeded zones contain winding paths, enemy packs, treasure, a shop, and a
  guardian arena. The minimap reveals explored terrain. The arena locks during
  the fight; the defeated guardian opens a portal to the next zone. Two floors are initially available and a
  third is unlocked for future runs by winning.
- Earn XP and spend level-up points on connected nodes in an in-run tree.
  Class and unlocked subclass branches include trade-off keystones. The whole
  run tree can be reset for free. Treasure and purchased items last only for
  the run; weighted rarities and item pairs provide build choices.
- Spend persistent embers between runs on a separate tree. Challenge nodes
  increase enemy power and the embers earned at the end of a run. Meta
  purchases are permanent and their combined multipliers are displayed.
- Defeating a milestone guardian unlocks an item for subsequent runs and a
  subclass for the selected class. Completing a run can unlock a persistent relic that
  may be equipped before a later run.
- Active runs are checkpointed; legacy room-based saves resume at the new
  zone entrance with their character, rewards and defeated guardian preserved.
  Death and victory end the run permanently.
  Only meta currency, unlocks, tree purchases, and owned/equipped relics persist.

## Data and composition

Classes, trees, items, bosses, and unlock rules are tables in game-owned
modules. Tree prerequisites and stat modifiers share pure functions so content
can grow without UI-specific rules. A seeded, widened cave tilemap and its
smoothed contour build each continuous zone, with connected points of
interest and grid navigation. Static surfaces and rocks are batched and remain
drawn across camera rotations. Existing zone saves retain their old layout.
The roguelike kit owns the run lifecycle and save slots. The ARPG kit
provides the 3D camera and RPG services, while core supplies the
event bus and save store. Game rules, UI, and combat remain in this folder.
Serve the repository root over HTTP because the game imports template modules.

### Running the game and simulation

`game.mjs` creates the browser services and runs the fixed loop. `ui/input.mjs`
handles picking, camera controls and the conversion to world-space intent.
`ui/presentation.mjs` owns the camera, poses, interpolation, audio and effects.
`ui/screens.mjs` connects the screens and the HUD to `session.mjs`; see [Interface](#interface).
Only the session manages run transitions, progression, purchases, rewards and saves.
In Node, the default store is in memory. In the browser the same session receives
the version 1 store under `unlimitedgames:ember-vault`.

```js
import { createSession } from "./session.mjs";
import { STEP } from "./sim/world.mjs";
const session = createSession();
session.start({ classId: "warden", seed: "example" });
session.update(STEP, { move: { x: 1, z: 0 }, aim: { x: 0, z: 1 }, attack: true });
```

`session.update` calls `world.update(dt, intent)` once, then handles checkpoint
timing, death and the optional `portal` request. `STEP` is 1/60 second. The world
returns `held` during hit stop, `dying` or `dead` during the death sequence, and
`played` otherwise. Hit stop runs before input consumption and smoothing. In play,
the world resolves aim and routing, dodge, movement, arena entry, pending blows,
skills, buffered attacks, projectiles, areas, enemies and existing statuses in order.
The browser captures the previous camera target and poses before movement and
samples all the interpolated state at the same alpha when drawing.

All intent fields are optional. `move` and `aim` are world-space directions
`{ x, z }` of unit length or zero. `cursor` is an absolute point used for aim
when `aim` is absent. `attack` is held, `attackPressed` buffers a tap, `dodge`
requests a roll and `skill` names a slot. `walkTo` is a ground click, `targetId`
an enemy click, `follow` tracks the cursor, `holdingEnemy` retains a target through
a dodge and `holdGround` clears click movement. See `descent.test.mjs` for a
scripted player that uses the ordinary portal and reward path.

`sim/world.mjs` takes `{ data, floor, build, bus, rng }`. Use the injected
`world.rng` for all rolls. The session seeds combat, contents and unlocks separately.
`world.hero` is `data.player` and `world.enemies` includes the guardian.
`world.actors.get(id)` accepts `"hero"` or a saved enemy id. `world.stats` comes
from `sim/build.mjs`. The optional world arguments `kinds`, `behaviours`,
`statuses`, `skills` (one class) and `actions` replace tables for headless fixtures.

`floorForRun` in `session.mjs` pins the restored layout, treating a missing
version on a saved zone as 1. New floors use the generator default.
`sim/zone-state.mjs` migrates rooms, recovers missing kinds with `enemyKind()`
and checks saved positions. Only `data` goes into the run checkpoint. Focus,
enemy kinds and the old enemy cooldown field `timer` persist. Paths, waypoints,
wind-ups, casts, skill cooldowns, status timers, stagger meters, trigger cooldowns,
shots and areas belong to the current world and disappear on reload or zone change.

### Content extension points

- `sim/zone-state.mjs` gives a pack member its `kind` when spawning it.
  `ENEMY_ATTACKS[kind]` in `attacks.mjs` supplies `{ behaviour, rest, attacks }`.
  `sim/enemies.mjs` calls `BEHAVIOURS[behaviour]({ world, enemy, state, distance, speed, dt })`
  from `sim/behaviours.mjs`. Use `state` for transient memory and
  `world.move(enemy, dx, dz, Boolean(enemy.boss))` for collision.
- `world.hit({ targetId, attackerId, amount, attack, direction, projectileKind, basic, statuses })`
  in `sim/damage.mjs` returns false for a protected target or evade. Only the ids and
  amount are required. Optional `direction` applies knockback to enemies.
- `world.shoot({ team, attackerId, kind, x, z, dx, dz, speed, range, damage })`
  in `sim/projectiles.mjs` accepts optional `attack`, `basic` and `statuses`.
  Use unit directions and team `"hero"` or `"enemy"`. An enemy attack may set
  `projectile: { kind, speed, range }` to launch along its committed direction on strike.
  Account for travel time when authoring warnings for a new ranged attack.
- `world.area({ team, attackerId, kind, x, z, shape, duration, damage })`
  in `sim/areas.mjs` uses the same teams and attack shapes. Optional `dx, dz`
  default to 0, 1. A burst hits once at expiry. With `interval`, it ticks every
  interval instead, including a tick at exact expiry. Both accept `statuses`
  as an array applied on contact. All timers are in seconds of unfrozen play.
- `world.statuses.apply(targetId, { kind, duration, attackerId })` refreshes one
  effect per kind. The attacker defaults to the opposing side. `root` stops movement,
  `slow` multiplies speed by `factor` (default 0.5), `mark` multiplies incoming
  damage by `factor` (1.25), and `burn` deals `damage` every `interval` (1 s).
  `stagger` adds `power` (1) until `actor.staggerLimit` (100 for guardians, 1 otherwise),
  then interrupts and disables actions for the duration. Extend `STATUSES` in
  `sim/statuses.mjs` with optional `apply`, `tick` and `end` callbacks taking
  `(world, status)`, `interval`, and `speed(status)` or `incoming(status)` multipliers.
- Put `triggers: [{ on, do, ... }]` on an item, synergy, passive or relic.
  `sim/triggers.mjs` listens for `hit`, `kill`, `dodge`, `evade`, `skill` (land),
  `stagger` and `lowHealth` (crossing down to 30% while alive). Optional
  `chance` is a fraction and `cooldown` is per entry. Add a function
  `TRIGGER_ACTIONS[name](world, entry, event, source)` in `sim/trigger-actions.mjs`.
  `focus` and `heal` use `amount`. `status` uses `status` and optionally
  `target: "hero"`, otherwise the event target or attacker.
- `sim/skills/<class>.mjs` exports each class table. `basic.land(world, { target })`
  resolves the existing attack. Other slots take `{ id, cost, cooldown, cast, land }`
  with `land(world, cast)` and optional `cast` time (default zero).
  `sim/skills.mjs` locks aim at cast start and charges Focus and starts cooldown
  on landing. A pending basic blocks casting unless `cancelBasic: true`.
  Dodge cancels a cast unless `cancelOnDodge: false` blocks the roll.
  Death and stagger always interrupt. `sim/focus.mjs` caps Focus at 100.
  A basic hit earns 6, a kill 4 and an evade 20, once per dodge. Runs start empty.
- Damage marked `overTime` (burns, and areas with an `interval`) causes no hit stop or
  knockback and fires no `hit` trigger, so an effect applied on hit cannot renew itself.
  A dodge avoids an area's ticks but not a burn already caught.

`screen` in a snapshot is `loading`, `title`, `home`, `meta`, `settings`, `play`, `menu`,
`passives`, `offer`, `dead`, `victory` or `error`.

Only a URL with the `test` query key exposes `window.vaultTest`.
`ready` becomes true when the title appears. `start({ classId, seed, floor = 1 })`
starts a normal checkpointed run, so use a separate browser profile for tests.
`advance(seconds, intent)` synchronously repeats the intent for the nearest whole
number of fixed steps. The regular browser loop continues between calls.
`snapshot()` returns a detached JSON copy with `screen`, `status`, `floor`,
`run`, `time`, `arenaLocked`, `bossDefeated`, `hero`, `enemies`, `projectiles` and `areas`.

### Interface

The interface is marks cut into dark stone. Bone is what is said, iron what rests, and one
ember accent goes only to what is chosen, ready or asked for right now. Structure comes from
space, hairlines and notches rather than boxes. State is never told by colour alone: rarity
is counted in notches, tree states have their own badge and outline, and low health says so.
Text over the scene keeps at least the WCAG AA contrast.

It reads the session and calls the functions it is given; it holds no rules. The DOM and CSS
lie over the canvas, and the title and the preparation stand in the scene itself.

| File in `ui/` | Holds |
| --- | --- |
| `screens.mjs` | Which screen leads to which |
| `elements.mjs` | Elements, buttons, the open screen and its focus, and writers that touch the page only when a value changes |
| `contracts.mjs` | The one adapter to skills, offers, relics and descriptions |
| `preparation.mjs`, `pause.mjs`, `settings.mjs`, `outcome.mjs`, `offers.mjs`, `trees.mjs` | One screen each. Both trees share `../tree-view.mjs` |
| `hud.mjs`, `hud-state.mjs` | What is drawn over the fight, and how it is worked out |
| `tree-model.mjs` | Node states, the path to a locked node, and the view's fit and limits, without the DOM |
| `navigation.mjs`, `gamepad.mjs`, `prompts.mjs` | Moving focus by direction, the controller, and the key or button shown for an action |
| `stage.mjs` | The camera shots behind the title and the preparation |
| `icons.mjs`, `icon-shapes.mjs`, `words.mjs` | The icon set, and what the interface itself says |
| `styles/` | One stylesheet per kind of screen; `../style.css` holds the colours, type and controls |

- `icon(entry)` draws an entry by its `icon` or id, then by a word in its name, its family,
  its effect or its kind. A new item therefore always has an icon; add its id to `ICON_OF` for a better one.
- A screen is opened with `openScreen(name, { label, back }, ...children)`. Escape and the
  controller's back button call `back`. Give each button a `key`, so that focus survives a redraw.
- `prompt(action)` shows the key or button of an action from `controls.mjs` and
  `PAD_BUTTONS`, and follows whatever the player used last.
- Sizes are in `rem`. The root size follows the tighter side of the window, so an ultrawide
  screen gains room rather than size, and the corners of the HUD move in with it.
- The HUD runs every step. Write through `textOf`, `variableOf` or `attributeOf`, move bars with
  transforms and never read layout there: when nothing changes, a frame must cost none.
- `presentation.showHero(shot, classId)` puts the hero in a zone of its own that is neither
  saved nor simulated.

### Combat and presentation events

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
the key bindings, control lists and hints of both layouts. Boss health in
`data.mjs` is set for fights of roughly 25 to 60 seconds without upgrades. Saves
from before that change keep the share of health their boss had left.

Combat exposes game-local bus events for presentation integrations:
`vault:attack:start` identifies the attacker and, for enemies, the attack, its
wind-up time and position; `vault:attack:strike` follows when that attack hits its
area, whether or not the player is in it. `vault:dodge:start` carries position,
direction and duration, and `vault:dodge:evade` names the attacker and attack that
a dodge's invulnerability avoided. `vault:projectile:spawn` and
`vault:projectile:move` carry the projectile kind, position and direction,
`vault:impact` carries the attacker, target, damage, position, direction,
projectile kind, the killing flag and `overTime`, and `vault:enemy:death` identifies the
defeated enemy and its position. Projectile kind and direction are absent for
enemy melee impacts. These transient events are not saved.

| Additional bus event | Payload and timing |
| --- | --- |
| `vault:attack:swing` | `{ attackerId, attack }` when the enemy swing animation starts |
| `vault:projectile:hostile` | Enemy shot after spawn. All projectile events include the shot fields and `remaining` range |
| `vault:area:created`, `vault:area:tick`, `vault:area:burst`, `vault:area:ended` | Area fields plus `remaining` and optional `untilTick`. Tick and burst precede damage |
| `vault:status:applied`, `vault:status:ended` | Status fields with `targetId`, `attackerId` and `remaining` at application or refresh, then expiry or death |
| `vault:stagger` | Full stagger status after interruption |
| `vault:skill:cast`, `vault:skill:land`, `vault:skill:cancel` | `{ slot, skill, classId, x, z, aim, cursor, duration, remaining }` and on cancel `reason`. Land precedes the skill effect |
| `vault:zone:entered`, `vault:arena:sealed` | `{ floor, seed }` with the generated zone and scenery seed on entry, `{ floor }` with its number when sealed |
| `vault:item`, `vault:portal`, `vault:outcome` | `{ kind, id }` on acquisition, no payload before a floor change, `{ victory, floor }` on the outcome screen |
| `vault:saved` | No payload. Check the store for a persistence warning after a save |

`effects.mjs` turns those events into swing trails, projectile streaks, impacts,
dodge dust, the ground thrown up by enemy blows, and falling bodies' dust and ash.
It holds state, timing, sizes and colours (`STYLES`, `SWING`) and
only writes sprites and bands into a batch, so the renderer can change without
touching it. It is capped by `EFFECT_LIMITS`, freezes during hit stop, and does
nothing while high effects are off. Effects are matter first (dust, stone, wood, ash) with
a few small sparks. Burning ground belongs to the wind-up warnings, which are drawn after
the effects, so effects never tint or cover them; a blow leaves no scorch or glow behind, because
that would read as another warning.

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
  flames, portal and scenery meshes, and `overlays.mjs` the health bars and
  ground warnings, which draw after everything else on both quality settings.
- `overlays.mjs` draws a warning as charred stone with heat in the gaps of the paving. The
  arena's stones come from `SLABS` in `materials.mjs`, which the floor uses too. Until the cue the gaps
  only smoulder and a hot seam closes round the border; at the cue everything ignites. The border's outer side is
  the exact edge of the hit, and only its inner side is ragged.
  At the cue to dodge the border thickens to near white, the area lights up and a "!" appears over the attacker.
  That light stays below the luminance where the glow in `post.mjs` starts, so the figures inside stay dark and
  readable. The "!" slides sideways beside its attacker's head rather than cover the hero.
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
large production trees, advanced loot affixes, cloud saves, and balancing for a full release are outside this slice.
The floor cap is three; later wins do not unlock an unimplemented fourth floor.

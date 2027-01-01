# Ember Vault: design

Descend through continuous procedural zones as one of three exiles, defeat each floor's
guardian, and carry knowledge back after victory or defeat. Combat is
real-time in a mouse-controlled, tilted 3D view. Three.js renders textured stone, real
shadows and torchlight; heroes and enemies are skinned, animated models.

## Pillars

1. **Read, then answer.** Every source of damage is announced and can be avoided. The "dodge now" cue comes
   `DODGE_CUE` (0.4 s) before every blow. A new enemy or trap is no exception.
2. **Each class plays differently.** A fight shows at a glance who is fighting it.
3. **Builds change verbs, not numbers.** An item or passive worth remembering changes what a button does.
   Plain bonuses are filler and stay in the minority, and no build replaces dodging.
4. **Each floor asks a new question.** Layout, enemies and traps all change between floors.
5. **Always readable.** Enemy warnings outrank every other effect. Nothing the player does looks like a warning
   on the ground, and anything new stands out from the stone by its brightness and outline.

The game should hold up next to the best action RPGs, in motion and at full size. For anything new that means:

- Light leads the eye. The fight is bright and the rest falls away, so the ground gains no brightness or contrast.
- A blow has weight through several things at once: hit stop, a push of the picture (`director.push`), sparks, a moment of
  light on the surroundings (`render/blast.mjs`), sound and a number. A skill needs all of them, scaled to its cost.
- Staged moments go through `director.stage`. They are rare, short, and can be skipped when they hold the game.
- Reduced motion and Low quality stay playable without any of this.

## Scope

- Choose Warden, Arcanist, or Ranger. Move camera-relative with WASD or arrows, or
  by clicking, whichever layout the player picks; the character faces the cursor
  independently of movement. A held click follows the cursor, and does so again once the
  enemy it was held on is dead. Space dodges, V attacks on the spot, Q and E use skills
  and R uses the ultimate. Right click or F is each class's own move: the Warden holds up
  a shield, the Arcanist blinks with Rift Step and the Ranger looses a Fan of Arrows,
  as wide at the point aimed at however far that is, so pointing far draws it tight.
  Scroll to zoom and press C to reset it. Nothing the player does turns or tilts the camera.
- Fights reward reading attacks. Every enemy attack warns, commits, hits once and
  leaves an opening, so nearly all damage can be avoided. A pack mixes ranks that ask for different
  answers, elites carry one of four traits, and a guardian changes its pattern at half its health.
- Three seeded floors, each with its own layout, light, sound and trap, contain enemy packs,
  treasure, a shop, and a guardian arena. The minimap reveals explored terrain. The arena locks during
  the fight; the defeated guardian opens a portal to the next zone. Campaign follows a repeatable three-floor route. Victory opens
  Expeditions, which roll a new route for each run. Both currently use the same combat and account rewards.
  Existing winners retain access through the original `floor:3` flag. Unfinished runs without a mode
  keep their saved floor limit and seed as legacy runs. A mode can only be chosen between runs.
- Earn XP and spend level-up points on connected nodes in an in-run tree.
  Class and unlocked subclass branches include trade-off keystones. The whole
  run tree can be reset for free. Treasure and elites offer one of three items and
  the shop sells three. The first gear in each of six slots equips immediately.
  Later pieces stay in inventory until swapped outside danger. Only equipped
  gear and slotless finds contribute effects and synergies. Existing saves
  without an equipment map keep all finds active for that descent. Items last only for the run and belong to families that
  combine with each other, with passives and with classes.
- Spend persistent embers between runs on a separate, much larger web: rewards for dodging and
  blocking, ways to start a run, new items to find, and hardships that strengthen enemies or thin out
  offers for more embers. It holds 40 nodes besides hardships, and gives any of them back for its price.
- Defeating a milestone guardian unlocks an item for subsequent runs. The first guardian also
  unlocks both subclasses for the selected class. Choose at most one before starting a run. Eight relics, each earned by a different deed,
  change how a later run starts or plays. One can be carried at a time.
- Active runs are checkpointed; legacy room-based saves resume at the new
  zone entrance with their character, rewards and defeated guardian preserved.
  Leaving a fight changes nothing in it: it goes on at the same blow, after a moment to look.
  A run that cannot be opened moves to the slot `roguelike:set-aside`, so it never keeps
  the player out of the game. Permanent progress is read apart from it.
  Campaign defeat keeps the run active and pauses it until retry or abandonment.
  Floor entry and arena sealing capture independent copies of the hero and zone.
  A retry restores full health and clears the fight. Guardian retries begin outside
  the unlocked arena with the guardian restored. Ordinary autosaves preserve the
  current fight without moving the recovery point. Falls count toward mercy and
  relics but pay no embers. Expedition and legacy deaths, victory and abandonment end the run.
  Only meta currency, unlocks, tree purchases, and owned/equipped relics persist.

## Data and composition

Classes, trees, items, bosses, and unlock rules are tables in game-owned
modules. Tree prerequisites and stat modifiers share pure functions so content
can grow without UI-specific rules. A seeded tilemap, laid out by each floor's own
generator, and its smoothed contour build each continuous zone, with connected
points of interest and grid navigation. Static surfaces and rocks are batched and remain
drawn wherever a scene turns the camera. Existing zone saves retain their old layout.
The roguelike kit owns the run lifecycle and save slots. The ARPG kit
provides the 3D camera and RPG services, while core supplies the
event bus and save store. Game rules, UI, and combat remain in this folder.
Serve the repository root over HTTP because the game imports template modules.

### Running the game and simulation

`game.mjs` creates the browser services and runs the fixed loop. `ui/input.mjs`
handles picking, camera controls and the conversion to world-space intent.
`ui/presentation.mjs` owns the camera, poses, interpolation, audio and effects.
`ui/director.mjs` frames the picture and sets how fast the game runs; see [Camera and staged moments](#camera-and-staged-moments).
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
the shield, skills, buffered attacks, projectiles, areas, enemies and existing statuses in order.
The browser captures the previous camera target and poses before movement and
samples all the interpolated state at the same alpha when drawing.

All intent fields are optional. `move` and `aim` are world-space directions
`{ x, z }` of unit length or zero. `cursor` is an absolute point used for aim
when `aim` is absent. `attack` is held, `attackPressed` buffers a tap, `dodge`
requests a roll, `block` holds the Warden's shield up, `blockPressed` raises it and `skill` names a slot.
For a hero without a shield, `withAbility` in `controls.mjs` turns that press into `skill: "secondary"` before it gets here. `walkTo` is a ground click, `targetId`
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
and checks saved positions. Only `data` goes into the run checkpoint.

`sim/fight.mjs` writes the fight into `data.fight` with each checkpoint and reads it back into a new world, so
leaving never helps: the clock, the row of random numbers, enemy attacks, shots, areas, traps, statuses, stagger
meters, cooldowns, wards, the guard and the pauses of triggers all go on. Only what the player's hands were doing is lost:
a path, a swing, a cast and the dash of a skill. Whatever gains a clock belongs in there, and `sim/fight.test.mjs`
compares fights left at random moments with the same ones never left. A checkpoint asked for in the middle of a step
waits for its end. What makes no sense in a save is left out on opening, before it can stop the game. A new zone starts without a fight. "Continue descent"
holds a fight for 0.8 seconds (`director.hold`), so nobody is struck before they can see what is coming.

A run is paid for in one write, with everything it unlocks, and ended in the next. In between, `paid` in the permanent progress names its seed, so a
run that is opened again after the second write failed cannot pay twice. A zone's offers (`zone.offers`), the
uses spent of anything limited per zone (`zone.spent`) and the blows taken in it (`zone.blows`) are saved with it.

Two tabs would overwrite each other, because each writes everything it knows. The tab opened last plays on, and any other
hears of its first write, stops and says so (`ui/one-tab.mjs`).

### Content extension points

- `sim/zone-state.mjs` gives a pack member its `kind` when spawning it.
  `ENEMY_ATTACKS[kind]` in `attacks.mjs` supplies `{ behaviour, rest, attacks }`.
  `sim/enemies.mjs` calls `BEHAVIOURS[behaviour]({ world, enemy, state, distance, speed, dt })`
  from `sim/behaviours.mjs`. Use `state` for memory, in plain values because
  it is saved with the fight, and
  `world.move(enemy, dx, dz, Boolean(enemy.boss))` for collision.
- `world.hit({ targetId, attackerId, amount, attack, direction, projectileKind, basic, statuses })`
  in `sim/damage.mjs` returns false for a protected target or evade. Only the ids and
  amount are required. Optional `direction` applies knockback to enemies.
- `world.shoot({ team, attackerId, kind, x, z, dx, dz, speed, range, damage })`
  in `sim/projectiles.mjs` accepts optional `attack`, `basic` and `statuses`.
  `pierce` counts additional enemies the shot can pass through. The shot remembers
  their ids in `contacts` and pays Focus only once. `knockback: false` keeps the
  direction for effects without moving the target.
  Use unit directions and team `"hero"` or `"enemy"`. An enemy attack may set
  `projectile: { kind, speed, range }` to launch along its committed direction on strike.
  Account for travel time when authoring warnings for a new ranged attack.
- `world.area({ team, attackerId, kind, x, z, shape, duration, damage })`
  in `sim/areas.mjs` uses the same teams and attack shapes. Optional `dx, dz`
  default to 0, 1. A burst hits once at expiry. With `interval`, it ticks every
  interval instead, including a tick at exact expiry. Both accept `statuses`
  as an array applied on contact. All timers are in seconds of unfrozen play.
  `bossStatuses` replaces that list on a guardian. `finale: { damage, statuses }`
  replaces the tick at expiry with a direct blow. A field can move toward
  `destination: { x, z }` at `speed` and pull enemies at `pull` metres per second.
  A line with `shove` pushes enemies sideways that many metres. A dash uses
  `contacts: []` to follow the hero and hit each enemy once.
- `world.statuses.apply(targetId, { kind, duration, attackerId })` refreshes one
  effect per kind. The attacker defaults to the opposing side. `root` stops movement,
  `slow` multiplies speed by `factor` (default 0.5), `mark` multiplies incoming
  damage by `factor` (1.25), and `burn` deals `damage` every `interval` (1 s).
  `stagger` adds `power` (30) until `actor.staggerLimit` (100 for guardians, 60 for elites,
  30 for ordinary enemies, 1 for the hero). After 2.5 seconds it fades by 12 per second.
  A full meter interrupts and disables actions for the duration. Guardians and champions harden,
  increasing the limit by a quarter each time. Extend `STATUSES` in
  `sim/statuses.mjs` with optional `apply`, `tick` and `end` callbacks taking
  `(world, status)`, `interval`, and `speed(status)` or `incoming(status)` multipliers.
- Put `triggers`, `bonuses` or `lastStand` on an item, synergy, passive, upgrade or relic:
  see [Loot and builds](#loot-and-builds). Add a trigger action as a function
  `TRIGGER_ACTIONS[name](world, entry, event, source)` in `sim/trigger-actions.mjs`, and its
  words in `describe.mjs`. Tests fail for an entry without words or a number missing from them.
- `sim/skills/<class>.mjs` exports each class table. `basic.land(world, { target, charge })`
  resolves an attack. Optional `basic.draw` sets the seconds to full draw. A held
  attack releases at full draw or when let go. The HUD reads `world.playerAttack.charge`
  from 0 to 1. Other slots take `{ id, cost, cooldown, cast, land }`
  with `land(world, cast, skill)` and optional `cast` time (default zero). Build entries with
  `{ skill: "secondary" | "skill1" | "skill2" | "ultimate", variant: { ...overrides } }` can change any
  definition fields including `land`. The table follows the live build. A cast keeps its
  original definition even through a tree reset. A press waits half a second for its turn, through a roll, a cast or a stagger, and may also wait out
  the last 0.3 seconds of a cooldown (`BUFFER` in `sim/hero.mjs`). After that it is forgotten, so nothing goes off late.
  `secondary` is the move on right click, for classes without a shield. It is cheaper and quicker than the others, but
  must not replace the dodge: Rift Step costs Focus, takes five times as long to come back and protects from nothing.
  An area with `charged: { arm, damage, statuses }` bursts at once with those when a basic bolt meets it `arm` seconds
  or more after it appeared, and its burst event then has `lit: true`. Pointing at one sends the bolt there instead of
  to an enemy (`aimedOrb`). Otherwise the enemy closest to the line the player points along is struck, not the nearest. A projectile with `drive` and `root` pushes the
  first enemy that many metres and pins it if something solid is in the way. `refund` returns that much Focus for
  a pin (once per shot, however many it pins), or for a lit burst that catches two enemies or a guardian: both Q skills are cheap for whoever places them well.
  `sim/skills.mjs` locks aim at cast start and charges Focus and starts cooldown
  on landing. A pending basic blocks casting unless `cancelBasic: true`,
  which Shield Bash, Last Bastion and Rift Step have, because they answer a danger.
  Dodge cancels a cast unless `cancelOnDodge: false` blocks the roll.
  Death and stagger always interrupt. `sim/focus.mjs` caps Focus at 100.
  A basic hit earns 6, a kill 4 and an evade 20, once per dodge or raised shield. Runs start empty.
  `vault:skill:cast`, `vault:skill:land` and `vault:skill:cancel` carry the slot, skill id,
  class id, aim, cursor, hero position, cost, cooldown, duration and remaining time.
  Cancellation adds a reason. `vault:skill:refused` carries `slot, skill, cost, focus, cooldown`
  and a reason of `focus`, `cooldown`, `root` or `busy`. The HUD reads seconds left from
  `world.skills.cooldowns[slot]` and the active cast from `world.skills.casting`.
- Damage marked `overTime` (burns, and areas with an `interval`) causes no hit stop or
  knockback and fires no `hit` trigger, so an effect applied on hit cannot renew itself.
  A dodge avoids an area's ticks but not a burn already caught. Anything with a `depth`,
  which counts the effects that led to it, behaves the same way.

`screen` in a snapshot is `loading`, `title`, `home`, `meta`, `settings`, `play`, `menu`,
`passives`, `offer`, `dead`, `victory` or `error`.

Only a URL with the `test` query key exposes `window.vaultTest`.
`ready` becomes true when the title appears. `start({ classId, seed, floor = 1, fixedRoute = false })`
starts a normal checkpointed run, so use a separate browser profile for tests. Set `fixedRoute` to keep the campaign map with an explicit seed.
`advance(seconds, intent)` synchronously repeats the intent for the nearest whole
number of fixed steps. The regular browser loop continues between calls.
`snapshot()` returns a detached JSON copy with `screen`, `status`, `floor`,
`run`, `time`, `arenaLocked`, `bossDefeated`, `hero`, `enemies`, `projectiles` and `areas`.

### Floors and traps

`generateZone` in `zone.mjs` calls one generator per floor: `zone-gate.mjs` (a ravine that doubles back
at three shelves), `zone-court.mjs` (a pillared nave with four chapels) and `zone-vault.mjs` (two routes round
a pit). `zone-plan.mjs` holds what they share. `layoutVersion` 1 and 2 still give the caves of older
saves, tile for tile, and 3 the floors from before the trials. Layout 4 remains the default
for expeditions. Fixed-route campaigns use layout 5 on newly entered floors. The Gate’s outer path joins
the first and last pockets, with an elite guard and an optional sealed chest. The Court adds an outer
cloister with a guarded shrine. In the Vault, two bridges lead to a champion island.
On these expanded maps the Hollow King and Vault Heart each gain a second-phase
attack chain. Both strikes have separate warnings and a clean dodge opens a counter.
A saved floor
keeps its layout on reload and retry. `zone.theme` chooses the light, stone and growth in `render/environment.mjs`.

`zone.hazards` lists the traps: ledges that drop, blades under plates and vents of fire, each with its cells and
its beat. `hazardPhase(hazard, time)` tells idle, warning and active apart, on the simulation clock. The renderer,
the map and `sim/hazards.mjs` all read it, so what is drawn is what strikes.

- A trap hits everyone on it once per beat, for the damage in `HAZARDS`. Enemies take twice as much, so luring or
  pushing them there pays. Those out of the player's sight are left alone.
- A dodge passes through unhurt but earns no Focus and sets off no item, because a trap can be rolled through for ever.
- Enemies never step onto plates that glow: a behaviour that moves an enemy asks `world.hazards.deters(enemy, x, z)`
  first. `under(point)` and `glowing(point, range)` tell what is there.
- `vault:hazard:warn` and `vault:hazard:strike` carry `{ id, kind, x, z, points }` when a phase begins.
- There is always a way from the entrance to the guardian that crosses no trap, which `zone.test.mjs` checks on 300 seeds a floor.
- The trader waits just before the guardian, so nobody walks back to spend the gold of a floor.
- `raiseCover` in `zone-cover.mjs` sets lone pillars beside some packs, with open floor all round. A Pinning Shot needs
  something to pin against, and a pillar breaks a line of fire. None stands in a lane, on a trap or in the arena.

In play the camera never turns, so what stands on its side of an arena hides the floor behind it. `createSight` in
`render/sight.mjs` tells how tall a thing may be at a spot before it covers the ground a guardian is fought on. Walls,
ruins, columns, ribs and trees ask it and end there as broken stumps, while the far side stays tall. Anything new
that stands round an arena has to ask it too; `ruins.test.mjs` counts the walls and ruins that do not.

### Enemies

`attacks.mjs` says how a kind attacks, `STRENGTH` in `sim/enemies.mjs` what it can take, `BEHAVIOURS` in
`sim/behaviours.mjs` how it moves and `FIGURES` in `render/figures.mjs` how it looks.

| Kind | From floor | What it asks of the player |
| --- | --- | --- |
| `husk`, `cultist` | 1 | Step out of a swipe, or aside from a lunge |
| `archer` | 1 | Leave a line. It backs away, but only once per shot |
| `bulwark` | 2 | Get behind it. Its shield stops every direct blow from the front, and it turns slowly |
| `acolyte` | 2 | Leave the circle under your feet. It stays behind the others |
| `stalker` | 3 | Turn round: it circles and pounces from behind, or after 2.4 seconds from anywhere |
| `bearer` | 3 | Keep away, or kill it among its friends. Its fire hurts them twice as much |

- `sim/packs.mjs` lists the packs and waves of each floor by the place they guard. The front of a rank stands before those
  who shoot. The first pack of a run is three husks, so the first fight teaches one thing.
- `takeTurns` hands out blows by when they land, not by when they begin. At most two warnings run at once on the first
  floor and three below, and there is always time to roll between two of them. Whoever waited longest goes first.
- A guardian that overreaches stands open and takes 1.4 times the damage (`EXPOSED` in `sim/shield.mjs`), for every class.
  `overreach` opens it when a blow and all it was chained to touched nobody, `crash` when a wall or the edge of the
  arena cuts a charge short. So it is worth standing in front of a wall, and worth staying near what was dodged.
- A chain can depend on the player: `chain: { within, near, far }`. After `reap` the Hollow King strikes the ground
  around him if the hero stayed close, and all but that ground if not. With `echo` the same place is struck once more,
  a dodge later. An echo is an attack of its own under `loose:<id>`, with its full warning and its turn in `takeTurns`.
- In its second half the Gatekeeper charges and charges back, however close the hero stays, the Hollow King's blows echo, and the Vault Heart ends its
  lines with a ring that only leaves the ground beside it safe.
- `WAVES` and `PACKS` hold several ranks of equal size for each place, and the seed of the run picks one. Archers and
  acolytes stand behind a living bulwark within 9 m, so the shield has to be passed or opened first (`takeCover`).
- A shield (`enemyBlocks`) stops what comes from the front, but still builds stagger, which opens it. What rains down,
  burns or bursts under or behind it gets past, and so does what an item adds to a blow. A Shield Bash opens it at once.
- Elites and champions carry one of `AFFIXES`: *swift* breaks sideways before it closes in, *warded* turns aside the first
  blow of each wind-up, *burning* leaves fire under the hero's feet after a swing, *leeching* heals by what it takes, and
  *gravebound* raises each ordinary enemy that falls within 7 m, once, with 40% of its health and nothing to give. So it goes first.
  The affix is part of the name, dyes the cloth (`AFFIX_COLORS`), gives an aura and stands on the bar of the nearest elite.
- At half its health a guardian shakes off whatever holds or burns it, and its stagger with it. The game holds while it
  strikes the ground, and it goes on with the attacks in `SECOND_PHASE`, so the new pattern is always seen. From then on
  `FURY` in `materials.mjs` lets its glow through every crack, and `FURIES` in `effects.mjs` what rises off it. `enemy.phase` is saved.
- `SOFTENED` in `sim/build.mjs` is the one easier setting: blows cost half the health, and nothing else changes. It can be
  switched at any time (`session.soften`), and the outcome screen offers it once, after three falls without a victory.
- Once the arena is sealed, an enemy that did not get in with the hero stands still.

### Events

Each floor has one or two events, never the same pair twice in a run, and one trial. `zone.events` places them, `sim/events.mjs`
holds their rules, `render/sites.mjs` what stands there, and `zone.eventStates` saves `"active"` or `"used"`.

- **Shrine of oaths.** Three `OATHS` from `loot-data.mjs`, of which one can be sworn. It lasts for the run. An oath has a
  `boon` and a `price`, two entries with the same fields as items, so every rule and word for items covers them.
  Every price makes trading blows worse, so a boon only pays for someone who dodges. `player.oaths` saves them.
- **Sealed chest.** Nothing happens until the player breaks the seal, because it cannot be undone. Two waves on the first
  floor and three below then climb out of open ground around it, the next as soon as one enemy is left.
- **Champion.** Asleep until the hero is 7 m away or strikes it, so it can be passed by. Its first reward is always rare.

A **trial** tests skill and not the build. `sim/trials.mjs` holds the rules, and each kind comes once a run. Its terms are
on the prompt before the player accepts, it can only be tried once, and its prize is always rare. Losing costs the prize
and leaves the enemies. `zone.trials` saves how far it has come.

- **Ring of candles.** Two waves without taking a blow. The candles go out with the first one that lands.
- **Vigil.** Keep a flame for 20 seconds. It dies after 3 seconds without the hero in its light, and each blow takes 2.2 off.
- **Bell.** Ringing it adds an elite to the nearest pack, and the prize lies where that elite falls. Never in the Court.

Enemies of an event carry its id in `enemy.event`, so a saved fight goes on where it was. They leave no spoils of their
own. `world.join(enemy)` adds an enemy to a zone being played, and `rise` holds it still while it climbs out.
`createEnemy` in `sim/enemies.mjs` is the one place where an enemy's strength is worked out.

A shrine and a chest cannot be walked through: `standsInTheWay` in `zone.mjs` blocks movement, and enemies path round them.

### Interface

The interface is cast metal on dark slate. `styles/forged.css` holds the materials and every
screen is put together from them: a `slab` (stone with a frame), a `medal` (the icon of one
thing), a `tile` (one of many), a `rule` (a line with a stud) and `metal` lettering, one line
of it to a screen. A thing wears the metal of its worth: iron, verdigris for `uncommon`, gold
for `rare` and `gilt`. Bone is what is said, and one ember accent goes only to what is chosen,
ready or asked for right now. State is never told by colour alone: rarity is also counted in
notches, tree states have their own badge and outline, and low health says so. Text over the
scene keeps at least the WCAG AA contrast. The numbers in a sentence stand out (`worded`),
because they are what a choice is weighed by.

Moments have a ceremony, and it never holds the player up: cards are dealt, a learnt node takes
the light, a level stands on the hero as a shaft of light, and a run's end is written out line
by line. Reduced motion shows the end of each at once.

During a fight the middle of the screen belongs to the enemies and their warnings. Lessons
stand at the left edge, a level reached in a fight is told beside the level, and a refused or
ready skill is told in a few words at the hero's feet.

It reads the session and calls the functions it is given; it holds no rules. The DOM and CSS
lie over the canvas, and the title and the preparation stand in the scene itself.

| File in `ui/` | Holds |
| --- | --- |
| `screens.mjs` | Which screen leads to which |
| `elements.mjs` | Elements, buttons, the open screen and its focus, and writers that touch the page only when a value changes |
| `contracts.mjs` | The skills a class has, and `abilitiesOf`, which adds the Warden's shield |
| `entries.mjs` | Items, passives and unlocks in the words of `describe`, the terms they leave unexplained, and the build as one more choice would make it |
| `preparation.mjs`, `pause.mjs`, `settings.mjs`, `outcome.mjs`, `offers.mjs`, `trees.mjs` | One screen each. Both trees share `../tree-view.mjs` |
| `moments.mjs` | The build by what sets it off, what an entry works together with, and the stats it changes |
| `tally.mjs` | What a run came to, counted from the bus for its last screen |
| `comfort.mjs` | Text size and motion: the player's choice, or what the system asks for |
| `hud.mjs`, `standing.mjs`, `hud-state.mjs` | What is drawn over the fight, what holds for or against the hero right now, and how both are worked out |
| `lesson-plan.mjs`, `lessons.mjs` | What a new player is told and when, and how it is worded and shown |
| `tree-model.mjs` | Node states, the path to a locked node, and the view's fit and limits, without the DOM |
| `navigation.mjs`, `gamepad.mjs`, `prompts.mjs` | Moving focus by direction, the controller, and the key or button shown for an action |
| `stage.mjs` | The camera shots behind the title and the preparation |
| `director.mjs`, `cinema.mjs` | The camera during play, the staged moments, the bars, veil and name drawn over them, and the way from one place to another (`through`) |
| `one-tab.mjs` | That only the tab opened last writes to the saved progress |
| `icons.mjs`, `icon-shapes.mjs`, `words.mjs` | The icon set, and what the interface itself says |
| `styles/` | `forged.css` holds the materials and the rest is one stylesheet per kind of screen; `../style.css` holds the colours, type and controls |

- `icon(entry)` draws an entry by its `icon` or id, then by a word in its name, its family,
  its effect or its kind. A new item therefore always has an icon; add its id to `ICON_OF` for a better one.
- A screen is opened with `openScreen(name, { label, back }, ...children)`. Escape and the
  controller's back button call `back`. Give each button a `key`, so that focus survives a redraw.
- Building a floor holds the page up for a second or so. Go there with `through`, which closes the veil first and
  names the floor on it.
- Moving focus or the pointer to a button makes a quiet tick. Use `placeFocus` when the interface moves focus by itself, which is silent.
- `prompt(action)` shows the key or button of an action from `controls.mjs` and
  `PAD_BUTTONS`, and follows whatever the player used last.
- Sizes are in `rem`. The root size follows the tighter side of the window, so an ultrawide
  screen gains room rather than size, and the corners of the HUD move in with it. **Text** in the settings
  multiplies it, so every screen must hold at 1.25 times the size.
- Ask `still()` before moving anything from script, and use `.still` on `<html>` in CSS, not the media query: the player
  can choose either way in the settings.
- A new player is told each thing once, at the moment it first matters: a lesson is an entry of `LESSONS` with
  the facts that call for it (`when`), those that show it was followed (`until`) and its words in `WORDS`. The most
  urgent comes first, one at a time and never two in a row. What has been told is kept in `preferences.lessons`.
  Explain a new rule of combat this way and not with a message. Hints can be switched off in the settings, and
  switching them on again starts them over.
- `tree-view.mjs` draws both trees from data. A tree has `requires` and stands on a grid; a web has `links` and its own
  places. A web has hundreds of nodes, so nothing in it is filtered or animated, and once a zoom rests its drawing gets a
  layer that a drag only moves.
- A tall tree spreads sideways, and its names keep their size on the screen however small the nodes get.
- The HUD runs every step. Write through `textOf`, `variableOf` or `attributeOf`, move bars with
  transforms and never read layout there: when nothing changes, a frame must cost none.
- `presentation.showHero(shot, classId)` puts the hero in a zone of its own that is neither
  saved nor simulated.

### Loot and builds

`loot-data.mjs` holds items and relics, `progression-data.mjs` the run tree and `web-data.mjs` the permanent
web, and all three explain their fields at the top. `buildFor` in `sim/build.mjs` gathers everything owned
into `build.entries`, and the simulation reads only that list.

**Triggers** answer a moment (`on`) with an action (`do`).

| Field | Meaning |
| --- | --- |
| `on` | `hit`, `kill`, `dodge`, `evade`, `skill` (land), `stagger`, `lowHealth` (a blow takes the hero across 30%), `enter` (a zone), `lit` (a shot lights the Unstable Orb), `pinned` (the Pinning Shot holds an enemy against a wall, not a guardian's own crash), `charge` (the Shield Bash ends), `counter` (a timed block is answered), `answer` (the first hit after an evade, if it comes `within` so many seconds). What `lit` and `charge` set off starts where they happened |
| `against` | Only enemies that are `burn`, `held` (slowed or rooted), `mark`, `stagger` or, on a hit, `fresh` (at full health). A kill remembers what the enemy carried |
| `every`, `chance`, `cooldown`, `perZone` | Each nth time, a fraction, seconds of game time, uses per zone |
| `do: "status"` | `status`, on the event's enemy, on `target: "hero"`, or on others within `radius`, the `nearest` n of them |
| `do: "area"` | `kind`, `radius`, `share`, a burst after `delay` or ticks every `interval` for `duration`, `statuses`, or `at: "burning"` for one on each burning enemy |
| `do: "shards"` | `count` shots of `share` damage and `range`, at the nearest enemies or `around`. `like: "shot"` flies like the ranger's arrows |
| `do: "empower"`, `"ward"`, `"shell"` | The next hit deals `damage` more within `duration`. A ward absorbs `share` of full health. A shell lets the next blow cost `gold` instead |
| `do: "heal"`, `"focus"`, `"gold"`, `"cooldowns"`, `"refresh"` | `amount` (a heal may take a `share` of full health instead), or `seconds` off every skill, or the dodge ready at once |

`share` is always a fraction of the hero's damage. An effect can set off others only
`CHAIN_LIMIT` (3) deep: its damage carries a `depth`, fires no `hit` trigger, and its kills stop
answering at the limit. One roll counts as one evade, however many ticks it avoids.

**Bonuses** (`sim/bonuses.mjs`) add damage while a condition holds. They add up, never multiply, and
stop at `MAX_BONUS`. A blow that costs the hero health silences all of them for `SHAKEN` (2 s).
`lastStand` turns a killing blow aside, for gold if it asks for it, and only soon after an
evade if it says `within`. One that is `perRun` is kept for when nothing else helps. A drawback, such as less
damage while standing still, counts even while the bonuses are silent.

**Items that change a skill** carry `skill` and `variant`, on the item or on one of its synergies, and set numbers the
skill reads: `pull` of the Unstable Orb, `pierce` and `drive` of the Pinning Shot, `length` of the Shield Bash. The
value replaces the skill's own. Together with `lit`, `pinned`, `charge` and `counter` they give each class's Q items
that ask for a good cast. An item that is only a number should name a habit instead: being behind an attacker, keeping
moving, striking while an enemy is spent.

**Healing** always goes through `world.heal`, because a build can close it (`noHeal`) or close it above a share
of full health (`healCap`). A build that changes full health leaves the hero the same share of it.

**Dodging stays necessary** by design: what helps a hero who stands still is small, and what
helps one who dodges, kills or staggers may be large. `node games/ember-vault/tools/builds.mjs`
climbs toward the strongest legal build for each class and guardian, assuming every enemy
killed and every wanted item found, and lets it trade blows without dodging. The best so far
deals 96% of a guardian's health before it falls; a plain character deals 12% to 46%. A fight is exact, so each
build tries three slightly different openings and gets the average.
With `--block` the Warden hides behind the shield, whenever a blow comes or always with a strike to a fixed rhythm, and
the best build so far deals 96%.
With `--dodge=3` it answers one blow in three instead, to show how careless a build lets a player be. Which
one is luck, so a build is tried with each and gets the average. Wards, shells and heals are sized so
that even the best build then loses more than a quarter of its health to the last guardian.
`balance.test.mjs` repeats short searches from the best ones, and checks that a plain character
who dodges defeats all three guardians. Run the tool after changing items, passives, class
numbers, skills or guardians, and put stronger finds into that test.

**Offers** (`sim/offers.mjs`) are rolled once and saved in `zone.offers`:
`{ id, kind, title?, x, z, closed, choices: [{ id, price, taken }] }`. The treasure and the shop are
rolled with the zone, an elite's where it falls, with rarity as if one floor deeper. They
leave out what is owned, already offered in the zone, for another class, or a payoff that nothing in
the build can set up (`needs`). A family already begun is 1.6 times as likely. No offer holds three of one
family while there is another, and its last choice sees to it that one item builds on what is owned, by family or
synergy, and that one starts something new. Without both there is nothing to decide. Older saves with one
treasure and one shop item become offers of one, taken or not as they were left.

**Gold** comes from kills: 3, 12 for an elite, 20 for a guardian. Prices are 25, 40 and 60 by rarity,
a fifth more on each further floor. With today's floors the first shop finds a hero with about 60 gold and
asks about 95 for all three items: two common ones, or one better one. The second finds about 105 for 115, the
third about 125 for 145, if nothing was kept. What is not spent carries over, and the gold family makes
keeping it a choice of its own.

**Trees.** In the run tree the shared part grows down from the root in three branches (stand, strike,
move) and the class branch grows up. Only one node of each `exclusive` group can be owned: `edge` picks
burning, splitting or slowing blows, and `oath` one keystone. Rows -2 to -4 with x of 2 or more on
either side are free for nodes that alter skills.

**The permanent web.** `web-data.mjs` lists seven regions as data, `web-layout.mjs` places their nodes, and
`permanent.mjs` holds the rules of buying and giving back. A node is open once a neighbour is owned; a `start`
needs none. Nothing can be given back while it holds up another node.

- `sim/web.mjs` first adds up the effects of everything owned and then folds the sums into one entry with ordinary
  `triggers`, `bonuses` and stats. Eleven small answers to a dodge are therefore one strong answer, the simulation has no
  second set of rules, and `describe.mjs` can put the whole web into a few sentences. A new effect needs a line there,
  words in `describe.mjs`, and a mark in `WEB_SHAPES` (`ui/icons.mjs`).
- A hardship names what it changes: `enemyHealth`, `enemyDamage`, `enemySpeed`, `guardianPower` or `elites`. Each of these
  elites takes the place of an ordinary enemy, and a pack gets a second one only when every pack has its first.
  `enemyPower` in `sim/enemies.mjs` turns them into numbers for everything that spawns.
- Raw strength stays small, and holding the shield up never gets better. What pays is dodging, answering, placing and
  timing. `web.test.mjs` guards this, and that the web can be read: nothing overlaps and no link crosses another.
- During a run nothing changes hands. Between runs `settle` turns what has lost its place into its price: upgrades from
  the old tree (`LEGACY_META_TREE`), nodes cut off by a change to the web, or all of it when it holds too many. So a node
  can be moved or removed, but never give an old id to something else.
- `runEmbers` pays 3 for a run seen through, 3 for each floor behind the hero and 3 for each guardian. Hardships multiply
  only the last two, so falling early on purpose earns nothing more.

**Words.** `describe(entry, { build })` writes every effect text from the data, `TERMS` explains the words
it uses, and `unlockHint(id)` says how something locked is earned.

**Unlocks.** `UNLOCK_RULES` with `event: "deed"` count what the player does; `deed()` in `session.mjs` keeps the
counts, in the run for deeds of one run and in the permanent progress for falls.

`node games/ember-vault/tools/runs.mjs` plays whole descents without a screen, for players who read a warned blow
in time with a given chance (`--care=0.5,0.7,0.9`). It shows who falls where and to what, and finds dead ends and crashes. With
nothing bought, about 7% win at 0.7, a third at 0.85 and more than four in five at 0.95. With a full web that heals and answers
dodges, and no hardship, it is one in four at 0.7 and three in four at 0.85, so upgrades help but reading the blows decides.
Pass `--campaign` to use the fixed campaign route. Campaign falls restore the last checkpoint up to three times per run;
the default remains expedition. The exported `playRun` also accepts `mode` and `maxRetries` for focused samples.

### The Warden's shield

`sim/shield.mjs` holds the rules. `GUARD` is what a build may change: every key is also a stat, so an item or a passive
with an effect of that name works at once. `SHIELD` is fixed. Only a class with `shield: true` in `data.mjs` has one.

- The shape of the warning decides, so the player knows from its first moment: cones and lines can be blocked, circles and
  rings must be dodged. The shield covers the half in front of the hero, who keeps facing the cursor and walks slowly.
- A held blow wears down the guard and leaks `blockLeak` of its damage. Health that a build adds does not make this
  cheaper. Holding the shield and striking in between loses to every guardian; answering each cue wins fastest.
- Raised within `timedWindow` seconds of a blow, the shield stops it whole, ends the attack and leaves the enemy open
  (`isOpen`) for `openTime` seconds. The first basic strike on it is a counter, multiplied by `counterDamage`. A new
  press is needed for each one, and tapping quickly gains nothing (`rearm`). A strike or a skill lowers the shield, but never
  while it still waits for its blow. It stays down while attack is held and until the swing is over, so holding both buttons
  is only attacking. A click on an enemy asks for one strike.
- A timed block counts as a close dodge: it earns the Focus, sets off `evade` triggers and counts for the deeds. Its
  `vault:dodge:evade` carries `blocked: true`, so that it does not look or sound like a roll.

### Combat and presentation events

`attacks.mjs` holds every enemy attack as data: timing, reach, damage and shape.
The rule that hits the player and the warning on the ground both read that shape,
and a test compares them. Every attack shows one cue, "dodge now", `DODGE_CUE` (0.4) seconds before it lands. That
is a separate moment from the lock, when the area stops following the player, which comes
0.25 to 1.4 seconds before the blow depending on the attack. The cue cannot follow the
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
wind-up time and position, with `again` when a blow returns to the same place;
`vault:attack:strike` follows when that attack hits its
area, whether or not the player is in it. `vault:dodge:start` carries position,
direction and duration, and `vault:dodge:evade` names the attacker and attack that
a dodge's invulnerability avoided. `vault:projectile:spawn` and
`vault:projectile:move` carry the projectile kind, position and direction,
`vault:impact` carries the attacker, target, damage, position, direction,
projectile kind, the killing flag, `overTime` and `depth`, and `vault:enemy:death` identifies the
defeated enemy and its position. Projectile kind and direction are absent for
enemy melee impacts. These transient events are not saved.

| Additional bus event | Payload and timing |
| --- | --- |
| `vault:attack:swing` | `{ attackerId, attack }` when the enemy swing animation starts |
| `vault:projectile:hostile` | Enemy shot after spawn. All projectile events include the shot fields and `remaining` range |
| `vault:area:created`, `vault:area:tick`, `vault:area:burst`, `vault:area:ended` | Area fields plus `remaining` and optional `untilTick`. Tick and burst precede damage |
| `vault:status:applied`, `vault:status:ended` | Status fields with `targetId`, `attackerId` and `remaining` at application or refresh, then expiry or death |
| `vault:stagger` | Full stagger status after interruption |
| `vault:pinned` | `{ id, x, z, dx, dz, crash }` when a Pinning Shot drives an enemy against something solid, before the second damage, or, with `crash`, a guardian's charge ends at a wall |
| `vault:focus:returned` | `{ amount }` when a well-placed orb or Pinning Shot gives Focus back |
| `vault:skill:cast`, `vault:skill:land`, `vault:skill:cancel` | `{ slot, skill, classId, x, z, aim, cursor, duration, remaining, cost, cooldown }` and on cancel `reason`. Land precedes the skill effect |
| `vault:skill:refused` | `{ slot, skill, reason, cost, focus, cooldown }` with seconds left and reason `focus`, `cooldown`, `root` or `busy` |
| `vault:zone:entered`, `vault:arena:sealed` | `{ floor, seed, resumed }` with the generated zone, the scenery seed and whether a saved zone goes on, then `vault:area:created` for each of its areas; `{ floor }` with its number when sealed |
| `vault:scene`, `vault:veil` | `{ name, guardian, floor }` as a staged moment begins and `{ name: null }` as it ends; `{ shut }` when the picture goes dark for a cut and opens again |
| `vault:item`, `vault:portal`, `vault:outcome` | `{ kind, id }` when an offered item is taken, no payload before a floor change, `{ victory, floor, abandoned }` on the outcome screen |
| `vault:evaded` | `{ attackerId, attack, x, z }` once per dodge that avoided anything. `vault:dodge:evade` may repeat |
| `vault:ward:raised`, `vault:ward:struck` | `{ amount, duration }`, then `{ amount, left, broken }` for each blow it absorbs |
| `vault:shell:raised`, `vault:shell:broken` | `{ gold, source }`, then `{ gold, amount, x, z, source }` when a blow costs gold instead of `amount` health |
| `vault:prepared`, `vault:prepared:used` | `{ damage, duration, source }` when the next hit is strengthened, `{ damage, targetId, x, z }` when it lands |
| `vault:gold` | `{ amount, gold, x, z, source }` for gold from an effect |
| `vault:gold:lost` | `{ amount, gold, x, z }` for gold a blow knocked out of the purse |
| `vault:last-stand` | `{ source, health, gold, x, z }` when a killing blow is turned aside |
| `vault:event:start`, `vault:event:end` | `{ id, kind, x, z }` when a seal breaks or a champion wakes, and when the event is over |
| `vault:event:wave` | The same with `{ wave, of }`, counted from 1, as an ambush sends its next enemies |
| `vault:enemy:join` | `{ id, kind, x, z }` for an enemy that arrives while the zone is played |
| `vault:enemy:block` | `{ id, ward, x, z, dx, dz }` when a shield, or with `ward` an elite's ward, stops a blow. No `vault:impact` is sent for it |
| `vault:shield:raise` | `{ timed, x, z }` when the shield goes up; `timed` when a blow met now would count |
| `vault:shield:block`, `vault:shield:timed`, `vault:shield:break` | `{ attackerId, attack, amount, x, z, dx, dz, left }` with the hero's facing and the share of guard left. A `vault:impact` with `blocked` follows for what leaks through |
| `vault:shield:bypass` | The same with `reason`, `"round"` or `"behind"`, when a raised shield could not help |
| `vault:enemy:open`, `vault:shield:counter` | `{ id, x, z, seconds }` when a timed block leaves an enemy open or a guardian overreaches, `{ targetId, x, z }` when the first strike lands on it. Its `vault:impact` carries `counter` |
| `vault:enemy:heal` | `{ id, amount, x, z }` when a leeching elite takes health back |
| `vault:guardian:phase` | `{ id, phase, floor }` when a guardian falls to half its health |
| `vault:oath` | `{ kind, id }` when an oath is sworn. No `vault:item` is sent for it |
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

`ability-effects.mjs` draws the skills and statuses, `effect-shapes.mjs` holds their colours and shapes. Each skill has its own:

- **Unstable Orb** draws pale motes in and cracks its shell while it forms. Once a bolt can set it off, white rings turn
  round it and stay until it goes, so the rings mean "shoot". A lit orb bursts outward, one that runs out just sinks.
- **Rift Step** leaves an upright tear where it began, dark with violet lips, and shadows along the way.
- **Pinning Shot** is one heavy steel bolt. The enemy ploughs two furrows, and the shaft stays in it, with a wisp of
  dust, exactly as long as it is held. Enemies rooted by anything else stand among stakes.
- **Fan of Arrows** throws no light at the bow, so its five shafts are what is seen.
- **Focus given back** by a well-placed orb or Pinning Shot runs to the hero as a few pale blue motes.
- **Statuses** differ in shape, not only in colour: burn licks up the body, slow is frost round the feet, mark is four brackets and
  root a closed ring with wood or a shaft in it. They show with effects off too, and none of them puts orange on the ground.

`weight.mjs` ranks every blow the hero lands as light, medium, heavy, kill or counter. Sparks and debris, the camera's push, the shake
and the light in `blast.mjs` all read that rank, so a basic hit stays small and a counter is felt. When many are hit at
once, later impacts throw less.

## Camera and staged moments

`PLAY_VIEW` in `ui/director.mjs` is the framing of play: high and top-down (`pitch` 1.02, `distance` 15.5), as
close as it can be while a fight still fits. It always looks the same way: only scenes turn or tilt it, and they give it back. The view leans towards the movement, the aim and the nearest
enemies, and steps back as far as a fight needs. A guardian's lines run through the hero and far beyond him, so with one
the camera stands a little further back, keeps the hero above the middle and leans towards the guardian only once it is
further off. In its second half, when the marks cross the arena, the camera stands further back still. At the usual zoom, whatever a guardian marks within 6 metres of the hero, and every line up to 9.5 metres to
its far end, stays clear of the health bar and the skills. Only the far ends of longer lines and cones may leave the
picture. `director.test.mjs` checks this for every guardian's attack at 16:9 and 16:10. The player's zoom
scales all of this, and Reset goes back to it. Each blow also pushes the picture the way it went.

`SCENES` holds the staged moments and what each does to the clock through `director.pace`:

- Meeting a guardian holds the game. A veil shuts, the picture cuts to a low shot of the
  guardian from the hero's side, it strikes the ground under its name, and the veil shuts again.
  Dodge, attack or interact cuts it short. Nothing in the rules moves meanwhile.
- A guardian's death runs in slow motion. The camera swings to the side, so neither fighter hides the
  other, and the portal opens only once the body has fallen.
- The hero's death does the same until the outcome opens.

`game.mjs` multiplies the time it gives the session by `pace`, and the camera keeps real time.
Players whose system asks for less motion get none of the scenes and no push. A gesture that belongs to a
scene and not to an attack goes to the figure through `gestures` in `view.render`.

## Rendering

`render/view.mjs` draws the game state with the vendored Three.js and never
changes it. The ARPG kit's camera stays authoritative, so picking and damage
numbers match the picture.

- `terrain.mjs` builds the ground and cliffs from the collision contour.
  `scenery.mjs` places props from the zone and seed alone, never the player's
  position, so nothing appears or disappears while walking. Solid props stand
  clear of walkable ground; loose stone on it stays flat.
- What can be taken is a thing in the world, never a floating sign. `sites.mjs` builds the chest, the merchant's
  stall, the event places and the pack an elite drops. `ROOM` in `zone.mjs` says how much space each takes: nobody
  walks through them, and the layouts keep the ground all round them free. They stand at the back of their room,
  behind whoever guards them.
- `ruins.mjs` plans the great ruins, trees and the drop, and `masonry.mjs` lays their
  stones. Each guardian's hall is recognisable: pointed arches and colossi on the first
  floor, a colonnade before a giant throne on the second, the ribs of a shattered dome
  on the third. Paths repeat their hall's stonework at the entrance, treasure and shop.
  Buttresses, columns and trees stand only on solid ground, and rock stacks in the drop
  stay lower than the floor.
- Tall scenery makes way for the view. Whole stones draw back into the wall one by one,
  and trees and statues are cut along one clean edge. Neither uses a dotted fade.
  Light shafts thin out where they would cross the view of the hero.
- Light leads the eye. `sunAt()` in `materials.mjs` lets the sun through in slow pools and never takes it off the
  fight, every fighter carries a light of its own over the ground it stands on (`uKey`), and `post.mjs`
  grades shadows cold, light warm and the corners dark. Make a surface duller before making a figure brighter.
  Beyond the fight sun and sky sink into dusk (`fightAt()`), while torchlight keeps its strength.
  Ordinary enemies within 3.4 m of the hero lose up to half their light and some colour (`crowdLight()`), so he
  stands out in a pack. One that winds up a blow is lit again.
- Seen from above, a figure is its head and shoulders, so they catch the light and the legs fall away into the ground.
- `blast.mjs` lets a blow light everything around it for a moment, through two uniforms and not a lamp, so it
  costs next to nothing. It is out within 0.4 seconds, because a glow that stays would read as a warning.
- `silhouette.mjs` draws the hero's outline through an enemy that stands in front. Enemies mark their pixels in
  the stencil buffer, so nothing else lets the hero show through.
- `drift.mjs` fills the air round the camera with ash and embers, without simulating any of it.
- `sky.mjs` is only seen in the low shots. Its colours come from the haze, so far ruins melt into it.
- `materials.mjs` holds the shaders, `environment.mjs` and `props.mjs` the lights,
  flames, portal and scenery meshes, and `overlays.mjs` the health bars and
  ground warnings, which draw after everything else on both quality settings.
- `scars.mjs` holds what a fight leaves on the floor: broken stone, soot, ash, spent arrows and burning ground.
  `SCARS` says how each blow marks it, by area kind, guardian id or enemy attack. A mark only darkens the stone and its glow is gone
  within a second, so it never passes for a warning. A guardian's new blow clears the soot of its last one there. The oldest go first, so the cost stays the same however long a fight lasts.
- `overlays.mjs` draws a warning as charred stone with heat in the gaps of the paving. The
  arena's stones come from `SLABS` in `materials.mjs`, which the floor uses too. Until the cue the gaps
  only smoulder and a hot seam closes round the border; at the cue everything ignites. The border's outer side is
  the exact edge of the hit, and only its inner side is ragged. Lines that cross share one outline.
  The heat spreads from the attacker and fills the area as the blow lands. Of several warnings the next to land is on
  top, and later ones stay darker until their own cue. Above `FULL_HEAT` square metres an area gives off no more light in all
  than a normal one: only patches of it burn, and less hotly. Warnings stop where the walkable ground does (`setGround`).
  That is drawing only and changes nothing about who is hit.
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
- Weight is added to the clips in code. A key's third value lets the clip gather speed on the way there or settle into it.
  `BODY` says how the body coils and drives through each kind of blow, over planted feet. Being hit throws the body away
  from the attacker. The rules end a blow before a heavy weapon is back on guard, so its clip runs on for `RECOVERY`,
  and the next blow, dodge or step takes over at any time.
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
  sharper in each new zone. A machine that still crawls is `overwhelmed`: outside a fight the
  game then takes Low quality and says so, unless the player has chosen a quality.
- `tools/figures/README.md` explains how to rebuild or add a figure.

## Sound

`audio.mjs` plays everything through the template's audio module. It listens to
the combat events above, so sound does not depend on the quality setting;
`ui/presentation.mjs` only tells it about new zones, each drawn frame, saved volumes
and the moments without an event (portal, item, victory). `sound-library.mjs` lists
every sound and its place in the mix.

- `SKILL_SOUNDS` and `AREA_SOUNDS` name what a skill or an area sounds like at each of its moments, `FOE_SOUNDS` how an
  enemy's attack warns and lands, so a pack can be read with the eyes elsewhere.
- `CUES` sets each effect's level, number of variants, pitch range and how many
  copies may overlap. At most 24 effects play at once; the least important and oldest gives way.
- Enemy warnings come first (`rank`): they are never cut, and while one sounds the hero's own effects step back for a moment.
  Check changes to the mix with `tools/sounds/mix.mjs`.
- `fight-signals.mjs` tells what the screen may not: when to dodge (`dodgenow`), a warning from outside the picture (`flank`,
  from its side), a slow skill coming ready (`primed`), too little Focus (`drained`) and low health (`faint`).
- Impacts start in the same call as `vault:impact`, before hit-stop, and skip the
  silence MP3 encoding adds. Footsteps follow the stride; bodies land with the dust.
- `PLACES` gives each floor its own music, ambience, guardian theme, trap, distant sounds
  and echo: a ravine rings briefly, the hall for more than two seconds. Only the floor
  being played is downloaded and kept in memory.
- Drums (`fight-*`) join the music while enemies are near, louder for a pack or an
  elite, and play on for four seconds so two rooms feel like one fight.
- A guardian is met in silence with a rising breath (`dread`), and his music starts on his first blow. In his second half
  drums (`turned-*`) join in step with it. The Hollow King's blow that returns to the same place has its own warning (`echo`),
  which ends as it lands. His death leaves a silence before the floor's music returns.
- The music steps back for a moment when a heavy blow lands (`duck`). Below 30% health
  a heartbeat is heard, stronger as health runs out.
- `LOOPS` holds the music, ambience and torch beds. Each file has spare audio around
  its loop points, so browsers that pad MP3s differently still loop cleanly.
- `tools/sounds/README.md` explains how the newer sounds were made and how to change them.
- Files are requested after the title menu appears and decoded after the first
  click or key. A file that fails leaves only that sound silent.

## Not planned yet

A fourth floor, further classes, an open world, items with random properties, cloud saves and playing together.
The floor cap is three, and later wins do not unlock a floor that does not exist.

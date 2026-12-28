# Ember Vault overhaul

The shared brief for everyone working on the overhaul. It is a working document: once a part has
landed, its lasting facts move to [DESIGN.md](DESIGN.md), and this file is deleted at the end.
Where this file and DESIGN.md disagree, this file wins.

## Goal

Turn a good-looking slice into a game worth replaying. The base is sound (rules apart from drawing,
attacks as data, real tests). What is thin is the play: one attack per class, three melee enemies,
items that only change four numbers, and three floors that differ mostly in scenery.

**Must stay recognizable:** the three classes, the three guardians, grounded dark fantasy with
realistic proportions, the high camera, seeded runs, and fights won by reading a warning and
answering it. "Ember Vault" stays a placeholder title with no lore built on it.

## Pillars

1. **Read, then answer.** Every source of damage to the hero is announced and avoidable. The
   "dodge now" cue comes `DODGE_CUE` (0.4 s) before every blow. No exceptions for new enemies.
2. **Each class plays differently.** A player should know the class from how a fight looks.
3. **Builds change verbs, not numbers.** An item or passive worth remembering changes what a
   button does. Plain stat bonuses are filler and stay a minority.
4. **Each floor asks a new question.** Layout, enemies and hazards all change between floors.
5. **Always readable.** Enemy warnings outrank every other effect on screen. Player effects never
   look like a warning on the ground. Anything new must stand out from
   the stone by value and outline.

## The bar for look and feel

The target is AAA. Judge your work in motion and at full size, next to the best action RPGs,
not by whether it works. What is already in place, and what it asks of you:

- The camera is closer and lower than it was (`PLAY_VIEW` in `ui/director.mjs`), and guardians are shown from the
  ground in close-up. Figures, weapons and effects are now seen well: rough shapes and weak silhouettes show.
- Light leads the eye. The fight is bright and the rest falls away. Do not raise the ground's brightness or contrast.
- A blow has weight through several things at once: hit stop, a push of the picture (`director.push`), sparks, a moment
  of light on the surroundings (`render/blast.mjs`), sound and a number. A skill needs all of them, scaled to its cost.
- Moments worth remembering are staged through `director.stage`. Use it rarely, keep it short, and let it be skipped
  whenever it holds the game.
- Reduced motion and Low quality must stay playable without any of this.

## Design

Numbers are starting points for tuning, not commitments.

### Classes

All classes gain **Focus** (0 to 100, empty at the start of a run, kept between zones): +6 for a
basic attack that hits, +4 for a kill, +20 for dodging through an attack. No regeneration over time,
so playing well is what pays for skills.

| | Basic attack | Skill 1 (20 Focus, 4 s) | Skill 2 (35 Focus, 8 s) | Ultimate (100 Focus) |
|---|---|---|---|---|
| **Warden** | Three-blow chain; the third is a wide, heavy cleave | **Shield Bash**: short charge that staggers what it hits and interrupts ordinary wind-ups | **Earthsplitter**: a shockwave along a line that throws enemies aside | **Last Bastion**: 6 s of heavy damage reduction; each blow taken answers with a shock ring |
| **Arcanist** | Bolt | **Rift Step**: blink up to 5 m; the place left behind bursts a moment later | **Hollow Star**: a slow orb that drags enemies together, then collapses | **Starfall**: a storm of bolts over a chosen area |
| **Ranger** | Arrow; holding draws a stronger, piercing shot | **Fan of Arrows**: five arrows in a spread, deadly up close | **Snare**: a thrown trap that roots and marks; marked enemies take more damage | **Arrow Rain**: covers an area for 4 s while the ranger keeps moving |

Keys in both layouts: `Q` skill 1, `E` skill 2, `R` ultimate, `Space` dodge, `F` basic attack on the
spot (it was `E`), `C` resets the camera (it was `R`). Controllers are supported.

**Stagger:** heavy blows fill a stagger meter on enemies. A full meter interrupts and opens them for
a short time. Guardians have a large meter and cannot be interrupted outside it.

### Enemies

| Kind | Figure | Behaviour | Question it asks |
|---|---|---|---|
| `husk` | exists | Swarms, quick rake | Can you handle several at once? |
| `cultist` | exists | Lunges along a line | Can you sidestep? |
| `elite` | exists | Sweep and thrust, leads a pack, has one affix | Can you duel under pressure? |
| `archer` | new | Keeps 7 to 10 m away, fires a real arrow along a warned line, relocates | Can you close the distance? |
| `acolyte` | new | Keeps its distance, marks circles under the hero; fragile | Can you keep moving, and pick targets? |
| `bulwark` | new | Slow, tower shield stops damage from the front; shoves | Can you flank or stagger? |
| `stalker` | new | Circles to the hero's back, leaps, retreats | Can you watch the edges? |
| `bearer` | new | Walks at the hero carrying fire; bursts after a clear warning, also when killed | Can you choose where it dies? |

- Packs are composed on purpose (a bulwark before an acolyte, archers above husks), not mixed at random.
- At most two ordinary enemies may be winding up at once on floor 1 and three later, so
  several warnings never overlap into an unavoidable blow. The rest reposition.
- Elite affixes: `swift`, `warded`, `burning`, `leeching`. Visible on the figure and in its name.
- Guardians get a second phase at half health: a short, clear transition, then new attacks.

### Loot and builds

- Treasure and elites offer a choice of **one of three** items. The shop sells three.
- About 36 items over common, uncommon and rare. At least two thirds change behaviour through
  triggers: on hit, on kill, on dodge, on evade, on skill, on low health, on stagger.
- The ten existing item ids stay valid and get more interesting effects where they are dull.
- The in-run tree gets nodes that alter skills (two exclusive variants per skill). Existing node ids
  stay valid. Synergies between items, nodes and classes are deliberate and described on the item.
- Several relics instead of one, each changing how a run starts or plays.

### Floors

| Floor | Place | Layout | Hazard | Enemies |
|---|---|---|---|---|
| 1 | **The Broken Gate** | Winding ravine paths through ruins with side pockets | None at first; collapsing ledges near the end | husk, cultist, archer, elite |
| 2 | **The Hollow Court** | Wide halls, colonnades and side chapels, near symmetrical | Blade plates on a steady, visible rhythm | husk, bulwark, acolyte, archer, elite |
| 3 | **The Vault** | Islands of stone joined by bridges round a great pit | Fire vents that warn, then erupt | stalker, bearer, acolyte, bulwark, elite |

Each zone also has one or two **events**: a shrine that offers power for a price, an ambush over a
sealed chest, or a champion guarding a rare item. Never the same pair twice in a run.

### Interface

A clear title and preparation screen; a HUD with health, Focus, skill slots with cooldowns, carried
items and a guardian health bar with its phase mark; item choice cards that say what changes; and a
passive tree that is pleasant to read. Keyboard, mouse and controller all reach everything.

## Architecture

The simulation runs without a browser. This is what makes the rest possible: whole fights can be
tested and balanced in Node.

- `game.mjs` only composes: it creates services, connects them and runs the loop.
- `sim/` holds the world and imports neither DOM nor Three.js. `world.update(dt, intent)` advances one
  fixed step. The intent is plain data: movement, aim, and which actions are pressed or held.
  All randomness comes from a seeded generator that is passed in.
- `session.mjs` holds the run and what outlives it: saves, unlocks, embers, rewards.
- `ui/` holds the screens and HUD. It reads state and calls the functions it is given; no rules.
- `render/` draws state and never changes it.
- Content is data in tables: classes, skills, enemies, attacks, packs, items, passives, floors.
- Systems talk through the event bus with `vault:` events, documented in DESIGN.md.

Seams the foundation provides, each with a test:

| Seam | Shape |
|---|---|
| Enemy kinds | `enemy.kind` is saved. `enemyKind()` remains only as the fallback for older saves |
| Behaviours | A named movement behaviour per enemy kind; today's chase is the first |
| Teams | Projectiles and areas carry `team: "hero"` or `"enemy"` |
| Ground areas | Timed areas that tick or burst, for skills, hazards and burning ground |
| Statuses | Timed effects on any actor: stagger, slow, root, mark, burn |
| Triggers | `{ on, do, ... }` entries on items, passives and relics, run by one registry |
| Skills | Per-class table and a runner with cost, cooldown and cancel rules |
| Test hook | With `?test` in the address, `window.vaultTest` (below) |

```js
// Only with ?test in the URL. Nothing else in the game may depend on it.
window.vaultTest = {
  ready,                              // true once files are loaded and the title is up
  start({ classId, seed, floor }),    // starts a run without menus; floor defaults to 1
  snapshot(),                         // JSON-safe: hero, enemies, projectiles, areas, run status, screen
  advance(seconds, intent),           // runs fixed steps at once with this intent
};
```

### Zone data

The generator returns today's fields (`width`, `height`, `layers`, `metadata`, `floor`, `layoutVersion`,
`entrance`, `arena`, `treasure`, `shop`, `encounters`) and adds:

```js
zone.layoutVersion = 3;               // 1 and 2 keep generating exactly as they do now, for saved runs
zone.theme = "gate" | "court" | "vault";
zone.hazards = [{ id, kind: "ledge" | "blades" | "vent", cells: [{ x, y }], period, warn, active, offset }];
zone.events = [{ id, kind: "shrine" | "ambush" | "champion", cell: { x, y }, radius }];
zone.encounters = [{ id, cells, elite, role: "path" | "pocket" | "guard" }];   // kinds are chosen by the packs table
```

`hazardPhase(hazard, time)` is a pure function returning `{ phase: "idle" | "warn" | "active", progress }`.
The simulation deals the damage and the renderer draws the warning from this same function.
The main path from entrance to arena can always be walked without taking hazard damage.

### Figures

New kinds are `archer`, `acolyte`, `bulwark`, `stalker` and `bearer`: `tools/figures/<kind>.py` and
`assets/models/<kind>.glb`, on the shared skeleton. New clips go into `motion.glb`.

## Contracts between agents

Classes, loot and interface are built at the same time. Each side codes against these shapes, and copes
when the other side has not landed yet. Changing one means changing it here and saying so.

**Skills** (classes own them, the interface shows them):

```js
world.skills.table[slot]              // slot: "skill1" | "skill2" | "ultimate"
  // { id, name, description, cost, cooldown, cast? }, cost and cooldown as this build has them
world.skills.cooldowns[slot]          // seconds left, absent when ready
world.skills.canCast(slot)
world.hero.focus                      // 0 to 100
bus "vault:skill:refused"             // { slot, skill, reason: "cooldown" | "focus" | "root" | "busy", cost, focus, cooldown }
```

**Offers** (loot owns them, the interface shows them). An offer is anything the hero can take or buy
while standing near it. Walking away leaves it there.

```js
session.offers()                      // those within reach, nearest first
  // [{ id, kind: "treasure" | "shop" | "elite" | "event", title, mode: "pick" | "buy",
  //    choices: [{ id, entry, price, affordable, taken }] }]
  // "pick": taking one closes the offer. "buy": each choice is bought on its own.
session.takeOffer(offerId, choiceId)  // true when it was taken; emits "vault:item" { kind, id }
world.zone.offers                     // all of them, for drawing: [{ id, kind, x, z, closed, ... }]
```

**Descriptions** (loot owns the words, for items, passives and relics alike), from `describe.mjs`:

```js
describe(entry, { build })
  // { name, kind, rarity?, icon?, lines: ["..."], synergies: [{ text, active }] }
  // lines[0] says what changes in play. No other file writes effect text.
TERMS                                 // { stagger, ward, marked, ... }: what each word in the lines means
unlockHint(id)                        // how something locked is earned, in one sentence
```

**Trees** keep `session.runTree()` and `session.metaTree()`. Nodes keep `id`, `name`, `requires`, `x`, `y`,
`cost?` and `kind`, and may add `exclusive: "<group>"` (one per group) and `skill: "<slot>"`.

**Relics** come from `session.relics()`: `[{ id, entry, unlocked, equipped, hint }]`, with `session.equipRelic(id | "")`.

**Enemies** may carry `affix` (elites) and `phase` (guardians, 1 or 2, changing at half health).

**Actions** have one name in `controls.mjs`: `attack`, `dodge`, `skill1`, `skill2`, `ultimate`, and
`interact` (`G`), which opens the nearest offer or enters the portal.

## Working rules

- Read [AGENTS.md](../../AGENTS.md) first. Its rules hold, with these additions.
- Work only on your own branch and in the files your task gives you. If you need a change
  elsewhere, make the smallest one possible and name it in your report.
- Commit in small steps with imperative subjects. **Do not push, open a PR, or merge.** The
  coordinator does that.
- **One game at a time.** `npm run smoke` and `npm run shot` take the shared lock and wait for it by
  themselves; use them to check and look at your work, and extend them if a moment is missing. They
  are described in the root README. If you must open the game another way, take the lock by hand:
  `mkdir "$(git rev-parse --git-common-dir)/ember-vault-running"`. If it exists, wait. Hold it for a
  few minutes at most, always remove it, and only ever remove your own.
- No third-party code in the game or in CI. No global installs. Tools needed only to build
  figures may be installed in a folder outside the repository.
- Assets must be free and credited, with the licence checked at the source.
- Existing saves must load: permanent progress always, and active runs from layouts 1 and 2.
- Tests describe behaviour. Never weaken one to make it pass; if the design changed, say so.
- Match the code around you. Comments explain why, briefly. Keep DESIGN.md and README.md true for
  what you change.
- All three suites pass before you finish: `npm test`, `npm test --prefix template`, `npm run test:games`.

- The coordinator's branch is `overhaul/ember-vault`. Merge it into yours before you finish, and
  resolve conflicts with care for the other side's intent.

## Order of work

The foundation and the browser checks have landed. DESIGN.md describes the seams as built; trust it
over the table above.

1. **Foundation**, **browser checks**, **figures** and **floors**, side by side.
2. On the new foundation: **classes**, **enemies**, **loot and builds**, **interface**.
3. **Sound and effects**, **balance** with simulated players, and an independent **playtest and review**.

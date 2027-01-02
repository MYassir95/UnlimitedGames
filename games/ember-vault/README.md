# Ember Vault

Serve the repository root with `python3 -m http.server 8000`, then open
`http://localhost:8000/games/ember-vault/`. No installation is
needed; Three.js, textures, models and sounds are stored in this folder. See
[DESIGN.md](DESIGN.md) for scope, progression and rendering, and
[CREDITS.md](CREDITS.md) for sources and licences.

**Sanctuary** is the hub between descents. Enter from the title or return after
victory, an expedition defeat or abandonment. Spend embers at the permanent tree,
read the unlock conditions for each relic, and select one unlocked relic to carry.
Select it again to leave it behind. Choose **Prepare the next descent** to pick a
hero and mode. Continue and checkpoint retries go straight back to the active run.

**Campaign** follows the same route through three floors so you can learn the way.
Defeat the last guardian and leave through the portal to unlock **Expeditions**.
Choose an expedition on the preparation screen for a fresh layout each time.
Clear all three floors at your highest expedition depth to open the next one.
Choose any unlocked depth before starting. Defeat or abandonment ends the run
without taking away your unlocked depths.

| Depth | Threats | Extra floor and guardian embers |
| --- | --- | --- |
| 1 · Threshold | Standard expedition | 0% |
| 2 · Patrol | One extra elite per floor | 20% |
| 3 · Pursuit | Patrol plus 12% faster enemies | 40% |
| 4 · Reckoning | Two extra elites per floor, 12% faster enemies, advanced Hollow King and Vault Heart attacks | 60% |
| 5 · Abyss | Reckoning plus 15% extra enemy and trap damage, with an additional 25% guardian health and damage | 80% |

These bonuses add to permanent upgrades. The flat run payout stays the same.

Campaign saves a recovery point at each floor entrance and when the guardian arena
closes. After defeat, retry at full health with the levels, gold, items and passives
you had at that point. Later gains are lost. Leaving to the title lets you retry
later. Abandoning ends the campaign. Expedition and legacy deaths end the run.
On a new campaign, follow the outer path from the first bend of the Broken
Gate to find an elite patrol and a sealed chest. Breaking the seal starts
an ambush. The path rejoins the main route near the trader. You can also
skip the detour and go straight to the guardian. Existing saves keep their map.

In the Hollow Court, follow the outer cloister to a guarded shrine where you
can swear an oath. In the Vault, cross the narrow bridges to challenge an island
champion. Both detours are optional. Below half health the Hollow King can cut
both flanks before striking down the middle. The Vault Heart can blast the
outer ring and then the center. Watch for the second warning before committing
to a counterattack.

Both modes share permanent unlocks.
Previous winners can already select either mode. An unfinished descent keeps its original length.

**Inventory** opens with **I**, the bag on the HUD or Inventory in the pause
menu. Select any carried item to inspect it. The character sheet shows combat
stats, active synergies, temporary effects and the upgrades behind your build.

Your first weapon, offhand, helmet, chest piece, boots and amulet equip
automatically. For occupied slots, compare the effects and choose **Equip**
or **Keep in backpack**. Both choices cost the same at a shop. Backpack gear
is inactive until equipped. Swap outside combat. Slotless finds are always
active. Checkpoints remember your gear and inventory.
Descents started before equipment was introduced keep every item active.

**Settings**, on the title screen and in the menu, offers two control layouts, saved
with your other preferences:

| | WASD to move | Click to move |
| --- | --- | --- |
| Move | WASD or arrows | Left click, or hold to follow the cursor |
| Attack | Left click or V, or hold either | Click an enemy to walk into range and attack it. Keep holding to walk on once it is dead |
| Attack without moving | The same | Shift + left click or V, or hold either |
| Skills and ultimate | Q, E and R | Q, E and R |
| Dodge | Space: the way you are moving, or toward the cursor | Space: toward the cursor |
| Your class's own move | Right click or F. The Warden holds it to keep the shield up | The same |

In both layouts **G** opens a chest or trader within reach, or enters the portal, **T**
opens and closes the passive tree, and **Esc** opens the menu and steps back.

A controller works too, in the fight and in every screen. Prompts show its buttons as
soon as you use it, and keys again once you touch the keyboard or mouse:

| Xbox | PlayStation | In play | In screens |
| --- | --- | --- | --- |
| Left stick | Left stick | Move | Choose, or change a slider |
| Right stick | Right stick | Aim; left alone, the hero faces where it walks | Pan a tree |
| RT | R2 | Attack, or hold | Zoom in |
| LT | L2 | Your class's own move | Zoom out |
| A | Cross | Dodge | Open, take or learn |
| B | Circle | Dodge | Back |
| LB, RB | L1, R1 | First and second skill | Other hero |
| Y | Triangle | Ultimate | |
| X | Square | Open what is near | |
| D-pad, right stick press | The same | Zoom the camera (up and down), reset it | Choose |
| View, Menu | Create, Options | Passive tree, menu | Close them |

Every screen can be used with the keyboard alone: arrows or Tab choose, Enter or
Space presses, Esc goes back. In a tree, + and − zoom and 0 shows all of it.

Your character faces the cursor, including when strafing or walking backward.
Attacks connect at the swing's impact; the ranger's arrows and arcanist's bolts
travel to their targets and stop at walls. Impacts briefly pause the action
and push enemies back; guardians resist knockback, and ignore it while attacking.

A dodge rolls 3.6 metres in 0.32 seconds. Nothing hurts you for its first 0.22
seconds, and the dodge mark beside your health is whole again 0.8 seconds after it
starts. It interrupts your own swing unless the blow has already landed.

Right click is each class's own move. The Arcanist blinks with Rift Step, and the Ranger looses a Fan of Arrows.
Both cost a little Focus and neither protects you like a dodge.

The Warden holds up a shield. The arc at the hero's feet shows the side it covers and how much guard is
left. A held blow costs guard and still hurts for two fifths; when the guard runs out the shield breaks and is
gone for a moment. Raise it within 0.22 seconds of a blow and nothing gets through: the attacker stands open for
1.5 seconds, and your first strike on it does three times the damage. An arrow met in time flies back. Striking lowers
the shield, and it comes back up when the swing is over. Only blows marked by a line or a wedge can be blocked. Round marks strike out of the ground, so dodge those.

Every enemy attack first marks the ground it will hit. The cracks only smoulder at
first, and a hot seam runs round the edge as a countdown. Then the edge snaps thick,
the ground ignites and a glint appears over the enemy: dodge now. The signal always
comes 0.4 seconds before the blow, whatever the attack, and dodging before it is
usually too early. Some attacks turn with you for a last moment after it, staying lit
until they settle. Strike while the enemy recovers. Each guardian has its own attacks,
which come round in a set order, and trading blows with one loses. The game waits while a
guardian shows itself; dodge, attack or interact to cut that short.

Build Focus by hitting with a basic attack (+6), killing (+4), or dodging through a blow or blocking it in time (+20).
Aim skills at the cursor or with the right stick. Roll during a cast to cancel it for free.
The Warden's third swing hits the whole front. Charge through a pack with Shield Bash,
scatter it with Earthsplitter or spend full Focus on Last Bastion to take less damage
and return blows for six seconds. The Arcanist can blink away with Rift Step and
leave a delayed burst, float an Unstable Orb among enemies and shoot it to blow it up, draw enemies together with Hollow Star or drop Starfall
on the pack. The Ranger can tap to shoot or hold for a piercing shot. Get close
for Fan of Arrows, slam an enemy into a wall with Pinning Shot, mark a group with Snare, then keep shooting through Arrow Rain.
The bright part of a skill's circle shows how much time is left.

Heavy attacks fill the stagger bar and interrupt a
guardian when full. After you take a direct hit, guardians resist 60% of your damage and
80% of your stagger for two seconds. Each interruption makes a guardian or
champion 25% harder to stagger next time.

Scroll to zoom, and press C to reset it. The camera keeps looking down the same way. Explore the continuous zone to find a treasure, which offers items to choose
from, and a merchant, who sells them for the gold you earn from kills. An elite leaves an
offer where it falls. Gold you keep carries over to the next merchant. The cards say what each
thing changes. The first press lifts a card and the second takes it, so a stray press costs
nothing, and the keys 1 to 3 pick a card too. The fight waits while any screen is open. Open the
passive tree to spend level-up points.
The guardian's arena locks during combat; defeat it and enter the portal to
descend. Each floor has a trap of its own, ledges, blades or fire: its plates
glow amber before they strike and red while they do, and they catch enemies as well as you.
Floors also hold events: a shrine that trades power for a price, a sealed chest whose guards come
when you open it, and a sleeping champion that guards a rare item. All three can be left alone.
The minimap reveals explored terrain: gold marks treasure, green the
shop, red the arena and blue the open portal. Traps show there too. It faces the same
way as the picture, so the white player marker moves the way you do.
Meta upgrades, subclasses, relics and unlocked modes are available between runs. Browser
storage checkpoints a run, also in the middle of a fight, and retains meta progression; clearing site data
erases it. The menu and the title screen also let you abandon a run, which pays embers only for the floors
already cleared and says how many. A storage warning is displayed if persistent saving is unavailable.
Room-based active saves migrate to the zone entrance, retaining character
progress, claimed rewards and guardian state; ordinary enemies respawn.
Existing continuous-zone runs keep their original layout when resumed.

Clear floor 1 with a class to unlock both of its subclasses. Before your next run,
choose one for a starting bonus, an innate trait and an optional keystone, or leave
both off. Resetting passive points keeps your subclass until the run ends.
Earlier saves keep their original subclass and unlock both choices for future runs.

Innate traits work immediately, including when you resume with a subclass.
Check the preparation screen or pause during a fight for a reminder.

| Class | First subclass | Alternate subclass |
|---|---|---|
| Warden | Bastion gains a ward on a shield counter. | Vanguard gains speed by connecting with Shield Bash. |
| Arcanist | Pyre burns enemies near an orb you ignite. | Riftweaver gains extra Focus by dodging through attacks. |
| Ranger | Stalker marks the first enemy hit within two seconds of an evade. | Trapper shortens skill cooldowns by pinning enemies against terrain. |

Each class has a shared branching passive tree plus a class branch. Point at a node, or move to
it, to read what it does; a locked one shows the way there and what it costs in all.
Drag to pan and scroll to zoom. Passive points may be fully reset for free during a run. Of some
passives, only one can be learnt at a time, and the tree says which ones a choice shuts out.

The permanent tree is one large web of seven regions, bought with embers between runs. Begin at any node
in the middle and grow outward; press a region's name to go there, and `/` to search all of it. It holds 40
nodes at once. Hardships take no place, make every run harder and pay more embers. Anything can be given
back for its full price, so a web can be rebuilt for the next run. The side of the screen adds up what
everything learned does. Upgrades from the tree before the web come back as embers by themselves.

Items are common, uncommon or rare, and rarer ones turn up more often further down. Most change
what happens when you strike, kill, dodge, dodge through an attack, stagger an enemy or run low on
health, and many work better together with another item, passive or class. Damage bonuses fall silent
for two seconds after a blow costs you health, so no build replaces dodging: the bottom of the screen
says so while it lasts, next to a ward, a shell or a strengthened next hit. Relics are carried
from the start of a run, one at a time, and each is earned in its own way.

The game fills the browser window, from 1024×640 up to ultrawide screens. **Settings**
lists the controls and holds the layout, hints, sound and quality. The game explains
each thing once, when it first matters; switch **Hints** off and on to hear it all again. **Camera** softens or stops the shake of heavy blows, which also stops when the
system asks for less motion. **Text** makes all writing larger, **Motion** asks for less movement whatever the system says, and **Damage** hides the numbers. **Blows** can be softened, so that they cost half the health; what you earn stays the same. **High quality** adds shadows, bloom, mist, swing
trails, impact and death effects, and screen shake. **Low quality** turns those
off and renders fewer pixels for modest laptops. The choice is saved with the
class preferences. If frames still arrive late, the picture softens slightly by
itself to stay smooth. Nothing is loaded from other sites.

**Settings** also holds separate **Music** and **Effects** volumes and **Mute all
sound**, saved the same way. Sound starts with the first click or
key, not with a controller button, because browsers wait for one of those. It
gets quieter while a menu is open and stops while the tab is hidden. If your system asks
for less motion, screens change at once, the title camera stands still, and guardians
appear without a scene.

"Ember Vault" is a placeholder; the displayed title comes from `GAME_TITLE` in
`game.mjs`.

Run the game tests from the repository root with `npm run test:games`. After changing items,
passives, classes or guardians, `node games/ember-vault/tools/builds.mjs` looks for builds that win
without dodging.

### Checking balance

- Run `node games/ember-vault/tools/specializations.mjs` to compare each subclass
  against all three guardians. Each hero buys only the path to their keystone,
  with no gear, relic or permanent upgrades. The four scripts dodge no warnings,
  alternating warnings (both offsets), or every warning. Wins describe these
  scripts only. They do not predict player win rates or measure crowd control
  against packs.
- Run `node games/ember-vault/tools/runs.mjs 5 --care=0.75 --campaign` to sample
  the campaign route with up to three retries per run. Each floor reports
  retries separately from final defeats, including how many retries occurred
  in its guardian arena. Omit `--campaign` for expeditions and use `--depth=5` to test the deepest one.
  Care controls how often the simulated player notices an attack warning.
- The build search models an active loadout. Two items in the same equipment
  slot cannot both contribute. Slotless finds remain active together, as they
  do in a new run. Older saves without equipment slots keep their original rules.

### Measuring performance

Run `node games/ember-vault/tools/performance.mjs` from the repository root.
It moves a hero between known encounter positions in a seeded Vault and measures
map revisits, camera target selection and threat checks. Compare medians on the
same machine and Node version. The checksums should agree across runs of the
same workload. These timings cover individual CPU operations only.

For browser frame intervals, use `npm run shot -- champion second-phase --floor 3 --campaign --size 1920x1080 --frames 180`.
The two samples cover short staged encounters. Frame intervals measure browser
callbacks and do not establish sustained GPU throughput.

### Diagnosing combat stalls

Append `?diagnostics` to the game URL before opening it. Play until the
freeze repeats, pause, then select **Export diagnostics** before reloading.
The button counts active gameplay frame gaps of at least 100 ms. The JSON
file contains the last 60 stalls, recent enemy attack markers and game version.
Recording stays in memory. Nothing is sent automatically. Remove the query
parameter and reload to disable it.

Timings use milliseconds from page load. A gap spans two animation callbacks.
The first callback includes update (including checkpoint saves and enemy
attack announcements) and render (including overlays and draw submission).
Do not add nested times together. Time outside the callback can include browser
scheduling, other scripts or GPU waits. Draw time does not measure GPU completion.
Attack markers indicate proximity, not causation.

Within `draw`, `scene` covers the world and combat, `glow` covers bloom, and
`composite` combines them for display. Low quality draws the scene directly.
`resources` counts renderer programs, geometries and textures at the end of
the draw. `resourceChange` gives net changes since the previous active frame.
`recentPrograms` lists the last 128 shader programs first observed during
floor precompilation (`warmup`) or after rendering (`draw`). A stall's
`newPrograms` lists just that frame's additions, if any. IDs are local to a
session; names describe the first material using a program or its type.
Timestamps mark observation, not GPU completion. The `warmup` duration, when
present, is part of `render` but outside `draw`. Compare floor-entry stalls
separately from stalls during play.
A program increase can suggest first use, but these counts cannot establish
whether the graphics driver compiled a shader or waited for earlier work.

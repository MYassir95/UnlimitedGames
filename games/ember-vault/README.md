# Ember Vault

Serve the repository root with `python3 -m http.server 8000`, then open
`http://localhost:8000/games/ember-vault/`. No installation is
needed; Three.js, textures, models and sounds are stored in this folder. See
[DESIGN.md](DESIGN.md) for scope, progression and rendering, and
[CREDITS.md](CREDITS.md) for sources and licences.

**Settings**, on the title screen and under **Menu** in a descent, offers two control layouts, saved with your other
preferences:

| | WASD to move | Click to move |
| --- | --- | --- |
| Move | WASD or arrows | Left click, or hold to follow the cursor |
| Attack | Left click or E, or hold either | Click an enemy to walk into range and attack it; keep holding to walk on once it is dead |
| Attack without moving | The same | Shift + left click or E, or hold either |
| Dodge | Space: the way you are moving, or toward the cursor | Space: toward the cursor |
| Block (Warden) | Hold right click or F | Hold right click or F |
| Take, buy or enter | G, or click its label | The same |

G uses the nearest treasure, shop item or portal within three metres. A label on that
object says what G will do and what it costs. Each press does one thing.

Your character faces the cursor, including when strafing or walking backward.
Attacks connect at the swing's impact; the ranger's arrows and arcanist's bolts
travel to their targets and stop at walls. Impacts briefly pause the action
and push enemies back; guardians resist knockback, and ignore it while attacking.

A dodge rolls 3.6 metres in 0.32 seconds. Nothing hurts you for its first 0.22
seconds, and the line under **Dodge**, below your health, refills 0.8 seconds after it
starts. It interrupts your own swing unless the blow has already landed.

Every enemy attack first marks the ground it will hit. The cracks only smoulder at
first, and a hot seam runs round the edge as a countdown. Then the edge snaps thick,
the ground ignites and a glint appears over the enemy: dodge now. The signal always
comes 0.4 seconds before the blow, whatever the attack, and dodging before it is
usually too early. Some attacks turn with you for a last moment after it, staying lit
until they settle. Strike while the enemy recovers. Each guardian has its own attacks,
which come round in a set order, and trading blows with one loses.

The Warden can also hold right click or F to raise a shield toward the cursor. It takes blows from
the front: 40% of the damage still gets through, the rest wears down the Block meter,
and you walk at under half speed. Extra health does not soften those blows: they cost
the same share of it. Being hurt also stops all damage from passives for 4 seconds, for
every class. Hiding behind the shield is no way to win. The meter is under your
health, and at your feet while it matters: steel when sound, orange when low, red and
empty when broken. An empty meter breaks the shield for 1.6 seconds. Pointed warnings, cones and lines, can be blocked; round ones, circles and
rings, have to be dodged. Raise the shield at the same moment you would dodge and the
block is timed: no damage, the attack ends and the enemy reels for 1.5 seconds with a
broken mark over it. Your first hit on it then does triple damage. The shield has to
be down for 0.6 seconds before it can be timed again, so tapping quickly gains
nothing. Attacking lowers the shield, and dodging always works from behind it.

The camera looks down from one fixed angle; scroll to zoom. Explore the
continuous zone to find free treasure and a shop (items
cost gold earned from kills). Open the passive tree to spend level-up points.
The guardian's arena locks during combat; defeat it and enter the portal to
descend. The minimap reveals explored terrain: gold marks treasure, green the
shop, red the arena and blue the open portal. The top of the
map is always the top of the screen, and the white marker is you.

**Menu** also lets you leave. **Save and leave** keeps the descent exactly as it is, down to an
attack already on its way, for **Continue descent** on the title screen. **End this descent** asks
first, then ends it for good: you lose the hero but bring home the embers for floors and
guardians behind you, which is none before the first guardian. Beginning a new descent over a
saved one pays the same. Embers can be spent once no descent is saved.

Meta upgrades, subclasses, relics and unlocked floors are available between runs. Browser
storage checkpoints a run and retains meta progression; clearing site data
erases it. A storage warning is displayed if persistent saving is unavailable.
Room-based active saves migrate to the zone entrance, retaining character
progress, claimed rewards and guardian state; ordinary enemies respawn.
Existing continuous-zone runs keep their original layout when resumed.

Each class has a shared branching passive tree plus a class branch and an
additional subclass keystone once unlocked and selected. This tree and the much larger
one between runs share a full-screen view. Point at a node to see what it does, the way
to it and what that costs; click it and use the button on its card to take it. Drag to
move, scroll to zoom. With the keyboard, arrows move between nodes, Enter takes one,
Page Down and Page Up step through the nodes you can take, Home goes to the start, `+`, `-`
and `0` zoom, `/` searches the large tree, Delete returns a permanent passive and Escape
goes back. Passive points may be fully reset for free during a run;
permanent passives can be returned for their full price between runs. Hardship nodes increase both enemy health and
damage and the ember reward, with current totals shown beside the permanent tree.
Treasure and shop items have weighted rarities; some gain bonuses when paired
with another item. Their effects and synergies are shown on the item.

The game fills the browser window. Controls are listed under **Menu**, which
also opens the settings. **High quality** adds shadows, bloom, mist, swing
trails, impact and death effects, and screen shake. **Low quality** turns those
off and renders fewer pixels for modest laptops. The choice is saved with the
class preferences. If frames still arrive late, the picture softens slightly by
itself to stay smooth. Nothing is loaded from other sites.

**Settings** also holds separate **Music** and **Effects** volumes
and **Mute all sound**, saved the same way. Sound starts with the first click or
key, gets quieter while a menu is open and stops while the tab is hidden.

"Ember Vault" is a placeholder; the displayed title comes from `GAME_TITLE` in
`game.mjs`.

Run the game tests from the repository root with
`node --test games/ember-vault/*.test.mjs`.

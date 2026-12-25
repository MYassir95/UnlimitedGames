# Ember Vault: first playable slice

Descend through continuous procedural zones as one of three exiles, defeat each floor's
guardian, and carry knowledge back after victory or permanent death. Combat is
real-time in a mouse-controlled, tilted 3D view. Procedural stone and primitive characters keep
the presentation asset-free.

## Slice

- Choose Warden, Arcanist, or Ranger. Move camera-relative with WASD, arrows,
  or left-click; the character faces the cursor independently of movement.
  Click an enemy or hold Space to attack toward the cursor. Drag right or middle mouse to orbit,
  use the wheel to zoom, and press R to reset.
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
provides the 3D camera and RPG services, while core supplies the renderer,
event bus and save store. Game rules, UI, and combat remain in this folder.
Serve the repository root over HTTP because the game imports template modules.

Combat exposes game-local bus events for presentation integrations:
`vault:attack:start` identifies the attacker, `vault:projectile:spawn` and
`vault:projectile:move` carry the projectile kind, position and direction,
`vault:impact` carries the attacker, target, damage, position, direction,
projectile kind and killing flag, and `vault:enemy:death` identifies the
defeated enemy and its position. Projectile kind and direction are absent for
enemy melee impacts. These transient events are not saved.

`effects.mjs` turns those events into swing trails, projectile glow, impacts and
death embers. It holds state, timing, sizes and colours (`STYLES`, `SWING`) and
only writes sprites and bands into a batch, so the renderer can change without
touching it. It is capped by `EFFECT_LIMITS`, freezes during hit stop, and does
nothing while high effects are off. Wind-up warnings own saturated red-orange
and are drawn after the effects, so effects never tint or cover them.

## Deferred

Open-world streaming, additional biomes and enemy archetypes, complex skills,
large production trees, animations/audio, advanced loot affixes, controller
support, cloud saves, and balancing for a full release are outside this slice.
The floor cap is three; later wins do not unlock an unimplemented fourth floor.

# Role ownership

Each module owns its public API and focused tests. `template/src/main.js` is the composition root; `template/src/demo/` demonstrates cross-role integration. Cross-role communication uses documented exports or core event-bus messages, with contracts recorded in [`ARCHITECTURE.md`](ARCHITECTURE.md).

| Role | Folder | Ownership |
| --- | --- | --- |
| Core systems | `template/src/core/` | Shared runtime, scene stack, action/timestamped input, entity lifecycle, save slots, and deterministic snapshots. |
| Design | `template/src/design/` | Validated game configuration, level data/loading, HUD updates, and scene flow. |
| Gameplay | `template/src/gameplay/` | Player intent, score/combo/lives/objective rules, round outcomes, and pickup/hazard/enemy archetypes. |
| Physics | `template/src/physics/` | 2D/3D overlap, bounds, rays, spatial queries, motion integration, resolution, and triggers. |
| VFX | `template/src/vfx/` | Event-driven particles, screen shake, tweens, and flash/fade effects. |
| Audio | `template/src/audio/` | Asset-backed or synthesized SFX/music, gesture unlock, and lifecycle management. |
| Graphics | `template/src/graphics/` | WebGL renderer, cameras, meshes/materials, procedural geometry, and context recovery. |
| 2D graphics | `template/src/graphics2d/` | Canvas2D renderer, camera, sprites/animation, tilemaps, visual helpers, and rhythm-track drawing. |
| RPG systems | `template/src/rpg/` | Reusable stats, combat, abilities, effects, items, loot, and progression primitives. |
| AI and pathfinding | `template/src/ai/` | Pathfinding, steering, perception, state machines, behavior trees, and reusable brains. |
| Procedural generation | `template/src/procgen/` | Seeded random utilities, noise, map helpers, and data-only dungeon generation. |
| UI toolkit | `template/src/ui/` | Accessible DOM screen stack, menus, controls, inventory, status widgets, and theming. |
| Rhythm | `template/src/rhythm/` | Chart validation/building, song-time scheduling, judgement, and replay support. |
| Genre composition kits | `template/src/genres/` | Optional genre-specific composition over documented role APIs; `genres/rhythm/` adds a note highway, score/results UI, calibration, chart loading, and pause/resume without changing role internals. |
| Balance | `template/src/balance/` | Validated tunable data, difficulty curves, and the optional `b` tuning panel. |
| ARPG genre kit | `template/src/genres/arpg/` | Optional composition of core input/save conventions with RPG combat, health, inventory, stats, and progression services. |
| Roguelike genre kit | `template/src/genres/roguelike/` | Optional run lifecycle, seeded floors, persistence, shareable/daily seeds, and reward-choice composition over existing modules. |
| Repository manager | `docs/`, `.github/`, `scripts/` | Repository-wide delivery process, safe branch and pull-request automation, and CI policy. |

Core runtime under `template/src/core/` remains shared infrastructure; avoid changing it for game-specific features unless the owner agrees the behavior belongs in the template. The audio role (`template/src/audio/`) owns playback and latency calibration; the rhythm role consumes that clock and timestamped input. Keep game-specific rules and assets in the copied game folder, and use the demo as a starting point rather than a required architecture.

The ARPG genre kit is an optional role-level composition layer, not a new dependency or a reason to modify core/RPG internals. Games remain responsible for their specific combat behavior, world simulation, presentation, and saved-state shape.

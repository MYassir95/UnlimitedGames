# Roles

Each agent works in one of these roles. This is the only list of roles; other
documents link here. [`AGENTS.md`](../AGENTS.md) has the rules they all follow.

| Role | Owns |
| --- | --- |
| Project lead | Architecture, integration, milestone planning and final review |
| Combat | Attacks, enemies and skills |
| Visuals | Characters, lighting and the overall look |
| World | Zones, bosses, portals and the minimap |
| Progression | Equipment, passive trees, balance and character progression |
| UI | Start screen, class selection, tree screens, pause and settings, outcome screens and the in-game display (HUD); not what the passives do or the minimap's contents |
| VFX | Trails, impacts and particles |
| Audio | Sound and music |
| DevOps | Pull requests, CI, deployment and versions; `.github/`, `scripts/` and the process documents |
| Testing | Independent checks. Reports problems; the owning role fixes them |

## Delegation and usage

For Ember Vault, the lead maintains the [current handoff](EMBER_VAULT_HANDOFF.md)
across provider changes and milestones. Count Copilot and Codex specialists
together when applying the active specialist limit.

Name each specialist thread with its role and area, for example
`World — Zones and encounters` or `UI — Menus and HUD`. Reuse that specialist
across related milestones when available. Start a fresh thread with a short
handoff if its history gets unwieldy or the assignment changes roles.

The lead assigns only the roles needed for the current milestone. Use low reasoning
effort by default and at most two active specialists at once. Give each a short
standalone brief with its files, responsibilities and acceptance criteria. Keep
idle roles inactive. Escalate complex decisions to the lead and report blockers,
changed files and test results concisely.

| Responsibility | Preferred model |
| --- | --- |
| Project lead | GPT-6.3 Astra |
| Combat, Progression, World | GPT-6.2 Sol |
| Visuals (graphics), UI/UX, VFX | GPT-6.1 Terra |
| Audio, Testing (QA), DevOps | GPT-6 Luna |

If a model is unavailable, tell the owner before changing assignments. Track
responsibilities and completion in milestone updates. Run focused tests during
development and all suites at each milestone. The lead coordinates the single
browser session and records verification gaps in the PR.

## Template modules

This table describes the shared code in `template/`, not the roles above. Each module owns its public API and focused tests. `template/src/main.js` is the composition root; `template/src/demo/` demonstrates how they fit together. Communication between modules uses documented exports or core event-bus messages, with contracts recorded in [`ARCHITECTURE.md`](ARCHITECTURE.md).

| Module | Folder | Responsibility |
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
| Genre composition kits | `template/src/genres/` | Optional genre-specific composition over documented module APIs; `genres/rhythm/` adds a note highway, score/results UI, calibration, chart loading, and pause/resume without changing module internals. |
| Balance | `template/src/balance/` | Validated tunable data, difficulty curves, and the optional `b` tuning panel. |
| ARPG genre kit | `template/src/genres/arpg/` | Optional composition of core input/save conventions with RPG combat, health, inventory, stats, and progression services. |
| Roguelike genre kit | `template/src/genres/roguelike/` | Optional run lifecycle, seeded floors, persistence, shareable/daily seeds, and reward-choice composition over existing modules. |

Core runtime under `template/src/core/` remains shared infrastructure; avoid changing it for game-specific features unless the owner agrees the behavior belongs in the template. The audio module (`template/src/audio/`) owns playback and latency calibration; the rhythm module consumes that clock and timestamped input. Keep game-specific rules and assets in the copied game folder, and use the demo as a starting point rather than a required architecture.

The ARPG genre kit is an optional composition layer, not a new dependency or a reason to modify core/RPG internals. Games remain responsible for their specific combat behavior, world simulation, presentation, and saved-state shape.

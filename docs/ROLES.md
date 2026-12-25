# Phase 2 role ownership

Each specialist should work within the listed folder and its focused tests. Cross-role communication uses documented public APIs and core event-bus messages; coordinate proposed event names/payloads before adding them.

| Role | Folder | Phase 2 deliverables |
| --- | --- | --- |
| Design | `template/src/design/` | Game configuration, level data/layout, HUD/UI, and scene requirements. |
| Gameplay | `template/src/gameplay/` | Player behavior, rules, win/lose conditions, and scoring systems. |
| Physics | `template/src/physics/` | Collision queries/resolution and movement helpers for AABBs and circles. |
| VFX | `template/src/vfx/` | Particles, screen shake, and reusable tweens driven by game events. |
| Audio | `template/src/audio/` | Asset-backed sound effects/music, gesture unlock, and lifecycle management. |
| Graphics | `template/src/graphics/` | WebGL renderer, reusable meshes/materials, cameras, and procedural 3D art. |
| Balance | `template/src/balance/` | Tunable data tables and difficulty curves informed by playtests. |

The core runtime under `template/src/core/` remains shared infrastructure; avoid changing it for game-specific features unless the owner agrees that the behavior belongs in the template.

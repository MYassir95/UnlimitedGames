# Role ownership

Each module owns its public API and focused tests. `template/src/main.js` is the composition root; `template/src/demo/` demonstrates cross-role integration. Cross-role communication uses documented exports or core event-bus messages, with contracts recorded in [`ARCHITECTURE.md`](ARCHITECTURE.md).

| Role | Folder | Ownership |
| --- | --- | --- |
| Design | `template/src/design/` | Validated game configuration, level data/loading, HUD updates, and scene flow. |
| Gameplay | `template/src/gameplay/` | Player intent, score/combo/lives/objective rules, round outcomes, and pickup/hazard/enemy archetypes. |
| Physics | `template/src/physics/` | 2D/3D overlap, bounds, rays, spatial queries, motion integration, resolution, and triggers. |
| VFX | `template/src/vfx/` | Event-driven particles, screen shake, tweens, and flash/fade effects. |
| Audio | `template/src/audio/` | Asset-backed or synthesized SFX/music, gesture unlock, and lifecycle management. |
| Graphics | `template/src/graphics/` | WebGL renderer, cameras, meshes/materials, procedural geometry, and context recovery. |
| Balance | `template/src/balance/` | Validated tunable data, difficulty curves, and the optional `b` tuning panel. |
| Repository manager | `docs/`, `.github/`, `scripts/` | Repository-wide delivery process, safe branch and pull-request automation, and CI policy. |

Core runtime under `template/src/core/` remains shared infrastructure; avoid changing it for game-specific features unless the owner agrees the behavior belongs in the template. Keep game-specific rules and assets in the copied game folder, and use the demo as a starting point rather than a required architecture.

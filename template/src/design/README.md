# Design

Owns game-specific configuration, level layouts, HUD/UI, and scene composition requirements.

- `DEMO_CONFIG` is the starter's immutable game tuning/configuration.
- `createDemoLevel(targetSize)` returns 3D level data; it does not render or import gameplay systems.
- `updateHud(element, { score, title })` updates the starter DOM HUD.
- `SCENE_IDS` names the design-owned scenes registered by the composition root.

Design can publish intent or player-facing signals on the core event bus, but should not import gameplay, physics, VFX, audio, graphics, or balance internals. Phase 2 can replace the sample level and HUD while preserving these inputs.

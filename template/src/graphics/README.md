# Graphics

Owns WebGL rendering, camera transforms, meshes, materials, and procedural 3D art. It consumes game/level state but does not own simulation or rules.

- `createRenderer(canvas)` creates a dependency-free WebGL renderer with a lit procedural cube mesh; it exposes `resize({ width, height, dpr })`, `beginFrame(backgroundHex, camera)`, `drawBox({ x, y, z, width, height, depth }, colorHex)`, `dispose()`, and logical `size`.
- `createCamera({ yaw, pitch, distance, fov })` provides `follow(position)` and `getViewProjection(aspect)` for a perspective third-person camera.
- `drawProceduralBox(renderer, bounds, color)` draws a procedural 3D box through the renderer contract.

Coordinates are world units; box positions are centers and dimensions are full extents. Phase 2 can add reusable mesh/material and camera modes behind these interfaces.

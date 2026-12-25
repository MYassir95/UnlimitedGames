# Graphics

Graphics owns WebGL rendering, meshes, materials, cameras, lighting, and procedural 3D art. It does not own simulation, game rules, or browser lifecycle services. The module uses WebGL 1 and has no runtime dependencies.

## Renderer

- `createRenderer(canvas, context?, options?)` creates a WebGL renderer. The optional `context` supports embedding/testing; `options` may include `bus`, `onContextLost`, and `onContextRestored`.
- `resize({ width, height, dpr })` stores the logical viewport size. The core resize service owns the canvas backing resolution.
- `beginFrame(backgroundHex, camera, lighting?)` clears the frame and applies the camera and directional lighting. It returns `false` while the WebGL context is lost and `true` when ready.
- `drawBox({ x, y, z, width, height, depth }, colorOrMaterial)` draws an axis-aligned box by center and full dimensions. `drawProceduralBox(renderer, bounds, color)` remains an alias helper for existing scenes.
- `drawMesh(mesh, transform?, material?)` draws a mesh returned by a geometry helper. Transform uses `{ position: { x, y, z }, rotation: { x, y, z }, scale: { x, y, z } }`; rotation values are radians and scale values must be non-zero.
- `dispose()` releases GPU resources and event listeners. `size`, `ready`, and `contextLost` are read-only properties.

The default material is lit. Colors accept six-digit hex (for example `"#60a5fa"`) or a normalized RGB array. Meshes are CPU-side data and may be shared between renderers; GPU buffers are cached per renderer.

## Meshes, materials, and art

- `createBoxMesh()` creates a flat-normal unit box.
- `createPlaneMesh({ width, depth })` creates an XZ ground plane.
- `createSphereMesh({ radius, segments, rings })` and `createCylinderMesh({ radius, height, segments })` create reusable procedural primitives.
- `createOrganicRockMesh({ segments, rings, seed })` creates a deterministic, smoothly shaded irregular unit rock.
- `createTerrainMesh({ width, depth, segmentsX, segmentsZ, heightAt })` generates indexed terrain and normals from a height callback. The callback must return finite values.
- `createContourMeshes({ width, height, cellSize, isOpen, wallHeight, subdivisions, heightAt })` builds ground and low wall meshes from a smoothed binary grid. `sampleSmoothGrid(x, z, isOpen)` exposes the same scalar field in grid coordinates; collision should use its `0.5` threshold. The generated mesh approximates that field with subdivided triangles (four subdivisions per cell by default).
- `mergeScaledMeshes(mesh, instances)` batches translated, non-uniformly scaled copies into one non-indexed mesh, transforming and normalizing their normals. Each instance has `{ x, y, z, sx, sy, sz }` with positive scales.
- `createLitMaterial(color)`, `createUnlitMaterial(color)`, and `createOutlineMaterial(color, { outlineColor, outlineWidth })` provide standard shading choices. Outline materials draw a back-face shell and then a lit fill.
- `createStoneMaterial(color)` adds world-space procedural grain to a lit material, without a texture asset.
- `createLighting({ ambient, direction, color, pointLights })` configures one directional light and up to two optional point lights. Each point light has `position` (xyz array), `color`, positive `range`, and non-negative `intensity`; `beginFrame` accepts the lighting as an optional third argument.
- `createPalette(colors)` wraps a validated color list, while `createProceduralPalette(options)` creates a deterministic palette from a seed.

## Cameras

- `createCamera({ yaw, pitch, distance, fov, near, far })` retains the original follow-orbit camera contract: call `follow({ x, y, z })` and pass it to `beginFrame`.
- `createOrbitCamera(options)` adds `setTarget({ x, y, z })` and `orbit(deltaYaw, deltaPitch)` to the same orbit rig.
- `createFollowCamera({ smoothing, ...cameraOptions })` adds `update(deltaSeconds)` for smooth target tracking and `followImmediately(position)` for a snap.
- `createFixedCamera({ position, target, fov, near, far })` renders from a fixed eye and look-at point.

All cameras expose `getViewProjection(aspect)`. Positions and targets use world units.

## Character motion

`createCharacterMotion({ x, z, yaw })` tracks fixed-step position, shortest-path turning, locomotion blend, stride, and attack/hit/death envelopes. Call `trigger("attack" | "hit")`, then `update({ x, z, yaw, dead }, deltaSeconds)` each simulation step and `sample(interpolation)` while rendering. Forward and strafe values describe movement relative to facing. It produces pose data only; the game owns its rig, collision, and combat. `turnToward(current, target, rate, deltaSeconds)` exposes the same exponential angular smoothing.

## Context lifecycle and integration requests

The renderer prevents the browser's default context-loss behavior, reports `contextLost` / `ready`, skips draws until restoration, recreates its shader programs and cached mesh buffers, and then resumes rendering. Optional callbacks receive an empty payload. When an event bus is injected, the renderer emits `graphics:context-lost` and `graphics:context-restored` with empty payloads. `dispose()` removes both browser listeners.

### Requests to other roles

- The composition root may pass its event bus when constructing the renderer (`createRenderer(canvas, undefined, { bus })`) if other systems need to observe the optional graphics lifecycle events. No core event or composition-root changes are required for renderer recovery.

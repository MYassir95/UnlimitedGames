# 2D Graphics

The 2D graphics module is an opt-in Canvas 2D alternative alongside `graphics/`. It is dependency-free, uses vanilla ES modules, and owns drawing, camera transforms, sprite presentation, tile rendering, and screen-space visual helpers. It does not own simulation, collision, input, game rules, or asset loading.

## Renderer and camera

- `createRenderer(canvas, context?, { maxDpr = 2 })` gets a 2D context when one is not supplied. `resize({ width, height, dpr })` sets the logical viewport and canvas backing resolution; DPR is capped at `maxDpr` and defaults to `devicePixelRatio`.
- `beginFrame(background?, camera?)` clears the logical viewport, optionally fills its background, then applies a camera. It returns `true`; `endFrame()` restores the screen-space transform. `dispose()` is idempotent; drawing or resizing after disposal throws. The renderer exposes `size`, `context`, `canvas`, and `ready`.
- `createCamera({ x, y, zoom, smoothing, bounds, shakeOffset })` follows a target with `follow()` plus `update(deltaSeconds, viewport)`, or snaps with `followImmediately()`. `apply()` centers the camera, applies zoom, clamps to optional world bounds, and calls the optional shake-offset hook. Bounds are `{ x, y, width, height }`.
- `projectIsometric(x, y, tileWidth, tileHeight = tileWidth / 2)` projects grid coordinates to screen coordinates; it does not change simulation coordinates or perform depth ordering.

## Sprites and maps

- `createSprite(image, options)` describes an image/canvas source rectangle, destination size, and normalized anchor. `drawSprite(context, sprite, x, y, options)` supports scaling, alpha, rotation, and flips.
- `createSpritesheet(image, { frameWidth, frameHeight, columns, rows, margin, spacing })` creates indexed frames. `createAnimation(sheet, { frames, framesPerSecond, loop })` and `updateAnimation(animation, deltaSeconds)` provide a small explicit-time animation clock.
- `createPlaceholderSprite({ width, height, seed, palette })` creates deterministic, built-in pixel-art placeholder art using `OffscreenCanvas` or a DOM canvas; no external assets are required.
- `drawTilemap(context, map, { x, y, layer, tileScale })` accepts `{ width, height, tileSize, tileset, layers: [{ name, data }] }`. `tileset` is an image or `{ image, tileWidth, tileHeight, columns, rows }`. Layer data is row-major, each layer has exactly `width * height` non-negative integer IDs, and tile ID `0` is empty. Positive IDs index tiles from the first spritesheet cell (ID `1` is cell `0`).

## Text, ordering, lighting, and rhythm

- `renderer.drawText(text, x, y, options)` draws vector text. `drawUiPanel`, `drawUiButton`, and `drawUiBar` are bitmap-free Canvas helpers; the renderer provides context-bound versions.
- `renderer.drawOrdered(items, draw)` sorts by ascending `layer`, then ascending `y`, preserving input order for ties. Use distinct layers to keep ground, actors, and foreground effects in a controlled order.
- `drawDarknessOverlay(context, { width, height, ambient, color, lights })` paints a dark overlay and subtracts radial light gradients; each light has `{ x, y, radius, intensity }`. Pass screen-space light positions when drawing a fixed screen overlay.
- `createRhythmTrack({ x, y, width, height, laneCount, hitLineY })` returns a lane highway. Its `draw(context, { notes, currentTime, travelTime })` expects notes `{ lane, time, color? }` with times in seconds and scrolls them toward the hit line.

## Example

Serve the repository's `template/` directory over HTTP and open `examples/graphics2d.html`. The page generates its artwork locally and demonstrates the renderer, camera, sprites, tilemap, darkness, HUD, and a scrolling rhythm track.

## Requests to other roles

- **Procgen** should emit maps in the documented tilemap contract, including a tileset descriptor and row-major layers with `0` for empty cells; tile IDs start at `1` for the first drawn tile.
- **Gameplay** should provide world-space actor positions and stable layer/y metadata for render ordering, plus rhythm notes as lane indices and hit times in seconds.
- **Core/composition root** can instantiate this renderer for a 2D game and call `resize()` with the shared logical viewport and DPR. No core, role module, or `template/src/main.js` changes are needed for this standalone API.

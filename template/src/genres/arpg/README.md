# ARPG genre kit

The optional ARPG kit composes existing core and RPG services without changing their ownership or adding dependencies. Import from `template/src/genres/arpg/index.js`; it is designed for top-down action RPGs and can also be mixed with roguelike or rhythm systems.

```js
import { createEventBus } from "../../core/event-bus.js";
import { createSaveStore } from "../../core/save-store.js";
import {
  ARPG_INPUT_BINDINGS,
  createArpgRuntime,
  createArpgSaveAdapter,
} from "./index.js";

const bus = createEventBus();
const arpg = createArpgRuntime({
  bus,
  ownerId: "hero",
  stats: { base: { attack: 12, armor: 4 } },
  abilities: [{ id: "slash", cooldown: 0.4 }],
  inventoryCapacity: 18,
  progression: { curve: { baseXp: 80, growth: 1.4 } },
});
const saves = createArpgSaveAdapter({
  store: createSaveStore({ key: "my-arpg-save", version: 1 }),
  capture: () => ({ position: { x: 0, y: 0 } }),
  restore: (state) => moveHero(state.position),
});
```

`ARPG_INPUT_BINDINGS` supplies common movement, attack, ability, inventory, save, and load actions for `createInput(canvas, { bindings })`. It is a default only; pass a copied/overridden mapping for game-specific controls.

`createArpgRuntime(options)` groups stats, combat, health, abilities, inventory, and XP progression around one event bus and owner ID. Options accept `stats` (`base`/`derived`), `abilities`, `inventoryCapacity`, `progression`, and the combat `rng`/`armorConstant`. Register game actors with `runtime.health.register(...)`, request combat through `rpg:damage:request`, grant XP through `rpg:xp:gain`, and dispose the runtime when the game ends. The returned runtime owns only the systems it creates.

`createArpgSaveAdapter({ store, slot, capture, restore })` connects game-owned JSON-compatible state to the core save store. `save()` returns the stored copy; `load()` returns `false` when the slot is empty and otherwise calls `restore(state)` and returns `true`; `remove()` deletes the slot. The game decides what to save and how to migrate or validate it.

The kit deliberately does not own movement, collision, enemy behavior, maps, rendering, UI layout, or game-specific balancing. Its runtime and keyboard bindings do not depend on either renderer. Compose core scene/input/save services with `graphics2d` or `graphics`, `rpg`, `ai`, and `ui` from the game's entry point.

## 3D camera and picking

`createArpgCamera(options)` wraps the graphics follow camera with a tilted perspective. It accepts the same options and methods, including `follow`, `followImmediately`, and `update`. Simulation positions use world X/Z for the ground and Y for height.

Use `getPlayerMovement(input, camera.yaw)` for normalized camera-relative keyboard movement. The camera's yaw defines ground forward (away from the camera) and screen right; at yaw zero these are +Z and -X respectively. W/Up and D/Right use those directions, so movement agrees with picking at any yaw. This assumes a tilted camera above the ground with pitch between zero and 90 degrees. For slight lookahead, add a small offset in the actual movement direction to the position passed to `follow`; `update` smooths both the follow and offset.

`createPointerRay({ x, y, width, height, camera })` unprojects logical canvas pixels through the camera's view-projection matrix into a ray between its near and far planes. Mouse and touch both arrive as pointer events; use core input's `pointer.screen` or convert client coordinates using the canvas bounding rectangle. `pickGround(ray, height = 0)` returns `{ x, y, z }` or `null` for a parallel or clipped intersection. `pickEntity(ray, entities)` returns the closest `{ entity, distance }` or `null`; each entity supplies `bounds: { min: { x, y, z }, max: { x, y, z } }` in world space. This is a bounds query, not mesh-accurate or occlusion-aware picking.

Core input's existing `pointer.world` is 2D; do not use it to hold 3D positions. Adapt X/Z to `{ x, y }` when using the 2D AI or RPG geometry helpers. The games decide movement, attacks, and hit filtering.

See [`games/arpg-example/`](../../../../games/arpg-example/) for the 2D composition and [`games/arpg-3d-example/`](../../../../games/arpg-3d-example/) for a WebGL click-to-move example.

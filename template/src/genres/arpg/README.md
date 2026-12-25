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

The kit deliberately does not own movement, collision, enemy behavior, maps, rendering, UI layout, or game-specific balancing. Compose core scene/input/save services with `graphics2d`, `rpg`, `ai`, and `ui` from the game's entry point. See [`games/arpg-example/`](../../../../games/arpg-example/) for a small playable composition.

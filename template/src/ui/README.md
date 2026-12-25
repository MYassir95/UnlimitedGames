# UI toolkit

A dependency-free DOM overlay for game menus and HUDs. The module does not import core or role modules; create its UI only after the page has a DOM. Importing `index.js` is safe in headless Node contexts.

```js
import {
  createUiStack,
  createMenu,
  createStatusBar,
  createInventory,
} from "./ui/index.js";
import "./ui/ui.css";

const stack = createUiStack({ root: document.querySelector("#ui-root") });
const screen = document.createElement("section");
screen.className = "game-screen";
const menu = createMenu({
  parent: screen,
  items: [{ id: "start", label: "Start game" }],
  onSelect(item) {
    if (item.id === "start") startGame();
  },
});
stack.push({
  element: screen,
  onEnter() { menu.focus(); },
  onExit() { menu.dispose(); },
});

// Call once per game/render frame to poll gamepad navigation.
function updateUi() {
  stack.update();
}

// On shutdown:
stack.dispose();
```

## API

| Export | Purpose |
| --- | --- |
| `createUiStack({ root })` | Push/pop DOM screens beside the game's scene stack. Hides and marks background screens inert, restores focus after pop, closes a child screen on Escape, and polls gamepads through `update()`. The active screen's focusable elements are navigated with D-pad/left stick; A/primary activates the focused element. |
| `createMenu({ items, label, onSelect, parent })` | Labeled button list. Arrow keys, Home/End, pointer focus, and native activation work without a separate input service. `setItems()`, `focus(index)`, and `dispose()` manage it. |
| `createButton({ label, onClick, disabled, parent, className })` | Accessible native button with `setDisabled()`. |
| `createSlider({ label, min, max, step, value, onChange, parent })` | Labeled range input. `setValue()` validates bounds; `getValue()` reads it. |
| `createToggle({ label, checked, onChange, parent })` | Labeled checkbox toggle with `setChecked()`. |
| `createTabs({ tabs, selected, onChange, parent, label })` | Accessible tablist with arrow-key selection. Tabs are `{ id, label }`; call `select(id)` or `setTabs(tabs)`. |
| `createDialog({ title, message, confirmLabel, cancelLabel, onConfirm, onCancel, parent })` | Modal-style accessible dialog with focus hand-back, Escape cancellation, `show()`, `hide()`, and `setMessage()`. Mount the UI stylesheet for its fixed overlay presentation. |
| `createDialogue({ lines, speed, onComplete, parent, label })` | Dialogue region with typewriter text. `next()` completes the current line or advances; reduced-motion preference skips the typewriter effect. |
| `validateItem(item)` | Validates `{ id, name, rarity, icon?, stats?, description? }` and returns the item. The three required fields are non-empty strings. An `icon` may be an image URL/path or a short text glyph. |
| `createInventoryModel({ items, size, equipmentSlots, onChange })` | DOM-free inventory/equipment state with `getItems()`, `getEquipment()`, `setItems()`, and `move(source, destination)`. Locations are `{ type: "inventory", index }` or `{ type: "equipment", slot }`; a move swaps the destination item. |
| `createInventory({ items, size, columns, equipmentSlots, onChange, parent, label })` | Drag/drop and click-to-move inventory/equipment grids. Item name, rarity, description, and stats are exposed through the slot tooltip and accessible label. `move()` also supports programmatic moves. |
| `createStatusBar({ label, value, max, color, parent, className })` | ARIA progress bar with `setValue(value, max?)`. |
| `createCooldownIcon({ label, icon, remaining, duration, parent })` | Accessible icon with a remaining-cooldown shade; call `setRemaining(remaining, duration?)`. |
| `createFloatingDamageNumber({ amount, x, y, duration, parent, label })` | Positioned, self-removing damage notification. Call `dispose()` to remove it early. |
| `createMinimap({ parent, width, height, label, draw })` | Labeled canvas widget. `draw(context, canvas)` owns map rendering; call `render()` or `resize(width, height)`. |
| `createBossBar({ name, value, max, parent })` | Named boss health bar with `setValue()`. |
| `createSettingsScreen({ parent, volume, onVolumeChange, title })` | Master/music/SFX volume sliders and a documented keybind placeholder. Volume changes call `onVolumeChange(channel, value)`; no audio dependency is imported. |
| `applyTheme(element, variables)` | Applies CSS custom properties such as `{ "--ui-accent": "#f0abfc" }` and returns a function that restores previous inline values. |

UI factory functions return an `element` to compose into a screen. Call each returned handle's `dispose()` when that component is no longer needed. The stack can own a screen through `{ element, onEnter, onExit }`; its `onExit` is a suitable place to dispose screen-local components. Invalid arguments throw instead of silently creating incomplete controls.

## Accessibility and theming

Controls use native buttons/inputs, labels, and ARIA roles/names. Dialogs restore focus to the opener, navigation remains keyboard-accessible, and `ui.css` provides a visible `:focus-visible` indicator. The stylesheet includes `prefers-reduced-motion` rules and theme tokens (`--ui-bg`, `--ui-panel`, `--ui-text`, `--ui-accent`, `--ui-health`, and others); override them on the game root with `applyTheme()` or plain CSS. Keep labels descriptive and avoid using color alone to communicate state.

## Standalone demo

Serve the `template/` directory over HTTP and open `examples/ui.html`. The demo exercises screen-stack navigation, controls, modal/dialogue, inventory transfers, status/cooldown/boss bars, minimap drawing, settings, and gamepad focus.

## Requests to other roles

- **Composition root / scene owner:** mount a dedicated DOM root beside the render canvas, push/pop UI screens when scenes change, call `stack.update()` once per frame for gamepad focus, and dispose the stack during game shutdown. The UI stack intentionally remains independent of the core scene manager; no scene-manager or `main.js` changes are made here.
- **Audio owner:** optionally connect `createSettingsScreen`'s `onVolumeChange(channel, value)` callback to the audio system's volume API. The UI module does not import audio or set game audio policy.
- **Design / HUD owner:** optionally compose the status, cooldown, boss, and minimap widgets into game-specific screens. The minimap's draw callback and widget values are driven by the consuming game; no gameplay events or HUD implementation are changed here.

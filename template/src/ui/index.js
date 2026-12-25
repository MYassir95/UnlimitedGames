const FOCUSABLE_SELECTOR = 'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
let dialogId = 0;

function requireDocument() {
  if (typeof document === "undefined") {
    throw new Error("The UI toolkit requires a browser document when creating UI elements");
  }
  return document;
}

function makeElement(tag, className, text) {
  const element = requireDocument().createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = String(text);
  return element;
}

function mount(parent, element) {
  if (parent) parent.appendChild(element);
  return element;
}

function assertCallback(callback, label) {
  if (callback !== undefined && typeof callback !== "function") {
    throw new TypeError(`${label} must be a function`);
  }
}

function assertFinite(value, label) {
  if (!Number.isFinite(value)) throw new TypeError(`${label} must be a finite number`);
}

function getFocusable(element) {
  return Array.from(element.querySelectorAll(FOCUSABLE_SELECTOR))
    .filter((node) => !node.hidden && !node.closest("[inert]"));
}

function setVisible(element, visible) {
  element.hidden = !visible;
  element.inert = !visible;
  element.setAttribute("aria-hidden", String(!visible));
}

export function createUiStack({ root } = {}) {
  if (!root || typeof root.appendChild !== "function" || typeof root.addEventListener !== "function") {
    throw new TypeError("createUiStack requires a DOM root element");
  }
  const stack = [];
  const previousButtons = new Map();

  function moveFocus(direction) {
    const current = stack.at(-1);
    if (!current) return;
    const focusable = getFocusable(current.element);
    if (!focusable.length) {
      current.element.focus?.();
      return;
    }
    const index = focusable.indexOf(document.activeElement);
    focusable[(index + direction + focusable.length) % focusable.length].focus();
  }

  function onKeyDown(event) {
    if (event.key === "Escape" && stack.length > 1) {
      event.preventDefault();
      api.pop();
    }
  }

  root.addEventListener("keydown", onKeyDown);

  function push(screen) {
    const hasHandle = screen && Object.prototype.hasOwnProperty.call(screen, "element");
    const element = hasHandle ? screen.element : screen;
    if (!element || typeof element.setAttribute !== "function") {
      throw new TypeError("A screen must be a DOM element or an object with an element");
    }
    if (hasHandle) {
      assertCallback(screen.onEnter, "onEnter");
      assertCallback(screen.onExit, "onExit");
    }
    const current = stack.at(-1);
    const previousFocus = typeof document !== "undefined" ? document.activeElement : null;
    if (current) setVisible(current.element, false);
    if (element.parentNode !== root) root.appendChild(element);
    setVisible(element, true);
    const entry = {
      element,
      onEnter: hasHandle ? screen.onEnter : undefined,
      onExit: hasHandle ? screen.onExit : undefined,
      previousFocus,
    };
    stack.push(entry);
    entry.onEnter?.();
    (getFocusable(element)[0] ?? element).focus?.();
    return element;
  }

  function pop() {
    if (!stack.length) return null;
    const entry = stack.pop();
    entry.onExit?.();
    entry.element.remove();
    const current = stack.at(-1);
    if (current) setVisible(current.element, true);
    if (entry.previousFocus?.isConnected !== false) entry.previousFocus?.focus?.();
    else (current && getFocusable(current.element)[0])?.focus?.();
    return entry.element;
  }

  function update() {
    const current = stack.at(-1);
    const gamepads = typeof navigator !== "undefined" && navigator.getGamepads
      ? navigator.getGamepads()
      : [];
    const pad = Array.from(gamepads ?? []).find(Boolean);
    if (!pad || !current) return;
    const pressed = (index) => Boolean(pad.buttons[index]?.pressed || (pad.buttons[index]?.value ?? 0) > 0.5);
    const wasPressed = (index) => previousButtons.get(index) === true;
    const edges = (indices) => indices.some((index) => pressed(index) && !wasPressed(index));
    const horizontal = pad.axes?.[0] ?? 0;
    const vertical = pad.axes?.[1] ?? 0;
    const directions = [
      [14, horizontal < -0.55],
      [15, horizontal > 0.55],
      [12, vertical < -0.55],
      [13, vertical > 0.55],
    ];
    for (const [index, active] of directions) {
      const key = `axis-${index}`;
      if (active && !previousButtons.get(key)) {
        moveFocus(index === 12 || index === 14 ? -1 : 1);
        break;
      }
      previousButtons.set(key, active);
    }
    if (edges([12, 14])) moveFocus(-1);
    else if (edges([13, 15])) moveFocus(1);
    if (edges([0, 1])) document.activeElement?.click?.();
    for (let index = 0; index < (pad.buttons?.length ?? 0); index += 1) {
      previousButtons.set(index, pressed(index));
    }
  }

  const api = {
    push,
    pop,
    update,
    get current() {
      return stack.at(-1)?.element ?? null;
    },
    get size() {
      return stack.length;
    },
    dispose() {
      while (stack.length) pop();
      root.removeEventListener("keydown", onKeyDown);
      previousButtons.clear();
    },
  };
  return api;
}

export function createMenu({ items = [], label = "Menu", onSelect, parent } = {}) {
  assertCallback(onSelect, "onSelect");
  const element = mount(parent, makeElement("nav", "ui-menu"));
  element.setAttribute("aria-label", label);
  const list = makeElement("div", "ui-menu__list");
  list.setAttribute("role", "menu");
  element.appendChild(list);
  let menuItems = [];
  let buttons = [];

  function setItems(nextItems) {
    if (!Array.isArray(nextItems)) throw new TypeError("Menu items must be an array");
    menuItems = nextItems.map((item) => {
      if (!item || typeof item.label !== "string" || !item.label.trim()) {
        throw new TypeError("Each menu item requires a non-empty label");
      }
      return item;
    });
    list.replaceChildren();
    buttons = menuItems.map((item, index) => {
      const button = makeElement("button", "ui-menu__item", item.label);
      button.type = "button";
      button.setAttribute("role", "menuitem");
      button.disabled = Boolean(item.disabled);
      button.addEventListener("click", () => onSelect?.(item, index));
      list.appendChild(button);
      return button;
    });
  }

  function onMenuKeyDown(event) {
    const currentIndex = buttons.indexOf(event.target);
    if (currentIndex < 0 || !buttons.length) return;
    let nextIndex = currentIndex;
    if (event.key === "ArrowDown" || event.key === "ArrowRight") nextIndex = (currentIndex + 1) % buttons.length;
    else if (event.key === "ArrowUp" || event.key === "ArrowLeft") nextIndex = (currentIndex - 1 + buttons.length) % buttons.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = buttons.length - 1;
    else return;
    event.preventDefault();
    buttons[nextIndex].focus();
  }

  list.addEventListener("keydown", onMenuKeyDown);
  setItems(items);
  return {
    element,
    setItems,
    focus(index = 0) {
      buttons[index]?.focus();
    },
    get buttons() {
      return buttons.slice();
    },
    dispose() {
      list.removeEventListener("keydown", onMenuKeyDown);
      element.remove();
    },
  };
}

export function createButton({ label, onClick, disabled = false, parent, className = "" } = {}) {
  if (typeof label !== "string" || !label.trim()) throw new TypeError("Button label must be a non-empty string");
  assertCallback(onClick, "onClick");
  const element = mount(parent, makeElement("button", `ui-button ${className}`.trim(), label));
  element.type = "button";
  element.disabled = Boolean(disabled);
  element.setAttribute("aria-label", label);
  if (onClick) element.addEventListener("click", onClick);
  return {
    element,
    setDisabled(value) {
      element.disabled = Boolean(value);
    },
    dispose() {
      element.remove();
    },
  };
}

export function createSlider({ label, min = 0, max = 1, step = 0.01, value = min, onChange, parent } = {}) {
  if (typeof label !== "string" || !label.trim()) throw new TypeError("Slider label must be a non-empty string");
  [min, max, step, value].forEach((number) => assertFinite(number, "Slider value"));
  if (max <= min || step <= 0 || value < min || value > max) throw new RangeError("Slider range or value is invalid");
  assertCallback(onChange, "onChange");
  const element = mount(parent, makeElement("label", "ui-slider"));
  const caption = makeElement("span", "ui-slider__label", label);
  const input = makeElement("input", "ui-slider__input");
  input.type = "range";
  Object.assign(input, { min, max, step, value });
  input.setAttribute("aria-label", label);
  element.append(caption, input);
  input.addEventListener("input", () => onChange?.(Number(input.value)));
  return {
    element,
    input,
    setValue(nextValue) {
      assertFinite(nextValue, "Slider value");
      if (nextValue < min || nextValue > max) throw new RangeError("Slider value is outside its range");
      input.value = nextValue;
    },
    getValue() {
      return Number(input.value);
    },
    dispose() {
      element.remove();
    },
  };
}

export function createToggle({ label, checked = false, onChange, parent } = {}) {
  if (typeof label !== "string" || !label.trim()) throw new TypeError("Toggle label must be a non-empty string");
  assertCallback(onChange, "onChange");
  const element = mount(parent, makeElement("label", "ui-toggle"));
  const input = makeElement("input");
  input.type = "checkbox";
  input.checked = Boolean(checked);
  input.setAttribute("aria-label", label);
  const caption = makeElement("span", "ui-toggle__label", label);
  element.append(input, caption);
  input.addEventListener("change", () => onChange?.(input.checked));
  return {
    element,
    input,
    setChecked(value) {
      input.checked = Boolean(value);
      input.dispatchEvent(new Event("change", { bubbles: true }));
    },
    get checked() {
      return input.checked;
    },
    dispose() {
      element.remove();
    },
  };
}

export function createTabs({ tabs = [], selected, onChange, parent, label = "Sections" } = {}) {
  assertCallback(onChange, "onChange");
  const element = mount(parent, makeElement("div", "ui-tabs"));
  element.setAttribute("role", "tablist");
  element.setAttribute("aria-label", label);
  let tabData = [];
  let buttons = [];
  let activeId = selected;

  function select(id, notify = true) {
    if (!tabData.some((tab) => tab.id === id)) throw new RangeError(`Unknown tab "${id}"`);
    activeId = id;
    buttons.forEach((button, index) => {
      const active = tabData[index].id === id;
      button.setAttribute("aria-selected", String(active));
      button.tabIndex = active ? 0 : -1;
    });
    if (notify) onChange?.(id);
  }

  function setTabs(nextTabs) {
    if (!Array.isArray(nextTabs) || !nextTabs.length) throw new TypeError("Tabs must be a non-empty array");
    const ids = new Set();
    tabData = nextTabs.map((tab) => {
      if (!tab || typeof tab.id !== "string" || !tab.id || typeof tab.label !== "string" || !tab.label) {
        throw new TypeError("Each tab requires a non-empty id and label");
      }
      if (ids.has(tab.id)) throw new TypeError(`Duplicate tab id "${tab.id}"`);
      ids.add(tab.id);
      return tab;
    });
    element.replaceChildren();
    buttons = tabData.map((tab, index) => {
      const button = makeElement("button", "ui-tabs__tab", tab.label);
      button.type = "button";
      button.setAttribute("role", "tab");
      button.addEventListener("click", () => select(tab.id));
      button.addEventListener("keydown", (event) => {
        if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
        event.preventDefault();
        const target = event.key === "Home" ? 0
          : event.key === "End" ? buttons.length - 1
            : (index + (event.key === "ArrowRight" ? 1 : -1) + buttons.length) % buttons.length;
        buttons[target].focus();
        select(tabData[target].id);
      });
      element.appendChild(button);
      return button;
    });
    if (!ids.has(activeId)) activeId = tabData[0].id;
    select(activeId, false);
  }

  setTabs(tabs);
  return {
    element,
    select,
    setTabs,
    get selected() {
      return activeId;
    },
    dispose() {
      element.remove();
    },
  };
}

export function createDialog({ title, message = "", confirmLabel = "OK", cancelLabel, onConfirm, onCancel, parent } = {}) {
  if (typeof title !== "string" || !title.trim()) throw new TypeError("Dialog title must be a non-empty string");
  assertCallback(onConfirm, "onConfirm");
  assertCallback(onCancel, "onCancel");
  const element = mount(parent, makeElement("section", "ui-dialog"));
  element.setAttribute("role", "dialog");
  element.setAttribute("aria-modal", "true");
  const titleId = `ui-dialog-title-${++dialogId}`;
  element.setAttribute("aria-labelledby", titleId);
  element.hidden = true;
  const heading = makeElement("h2", "ui-dialog__title", title);
  heading.id = titleId;
  const body = makeElement("p", "ui-dialog__message", message);
  const actions = makeElement("div", "ui-dialog__actions");
  const confirm = makeElement("button", "ui-button", confirmLabel);
  confirm.type = "button";
  confirm.addEventListener("click", () => {
    onConfirm?.();
    api.hide();
  });
  actions.appendChild(confirm);
  let cancel = null;
  if (cancelLabel) {
    cancel = makeElement("button", "ui-button ui-button--secondary", cancelLabel);
    cancel.type = "button";
    cancel.addEventListener("click", () => {
      onCancel?.();
      api.hide();
    });
    actions.appendChild(cancel);
  }
  element.append(heading, body, actions);
  let previousFocus = null;
  let backgroundState = [];
  let open = false;
  const api = {
    element,
    show() {
      if (open) return;
      previousFocus = document.activeElement;
      backgroundState = Array.from(element.parentElement?.children ?? [])
        .filter((sibling) => sibling !== element)
        .map((sibling) => ({
          sibling,
          inert: sibling.inert,
          ariaHidden: sibling.getAttribute("aria-hidden"),
        }));
      for (const state of backgroundState) {
        state.sibling.inert = true;
        state.sibling.setAttribute("aria-hidden", "true");
      }
      open = true;
      element.hidden = false;
      element.inert = false;
      element.setAttribute("aria-hidden", "false");
      confirm.focus();
    },
    hide() {
      if (!open) return;
      open = false;
      element.hidden = true;
      element.setAttribute("aria-hidden", "true");
      for (const { sibling, inert, ariaHidden } of backgroundState) {
        sibling.inert = inert;
        if (ariaHidden === null) sibling.removeAttribute("aria-hidden");
        else sibling.setAttribute("aria-hidden", ariaHidden);
      }
      backgroundState = [];
      if (previousFocus?.isConnected !== false) previousFocus?.focus?.();
    },
    setMessage(nextMessage) {
      body.textContent = String(nextMessage);
    },
    dispose() {
      api.hide();
      element.remove();
    },
  };
  element.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      onCancel?.();
      api.hide();
    } else if (event.key === "Tab") {
      const focusable = getFocusable(element);
      if (!focusable.length) {
        event.preventDefault();
        element.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable.at(-1);
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  });
  return api;
}

export function createDialogue({ lines = [], speed = 28, onComplete, parent, label = "Dialogue" } = {}) {
  if (!Array.isArray(lines) || !lines.every((line) => typeof line === "string")) {
    throw new TypeError("Dialogue lines must be an array of strings");
  }
  assertFinite(speed, "Dialogue speed");
  if (speed < 0) throw new RangeError("Dialogue speed must be non-negative");
  assertCallback(onComplete, "onComplete");
  const element = mount(parent, makeElement("section", "ui-dialogue"));
  element.setAttribute("role", "region");
  element.setAttribute("aria-label", label);
  const text = makeElement("p", "ui-dialogue__text");
  text.setAttribute("aria-live", "polite");
  const nextButton = makeElement("button", "ui-button", "Next");
  nextButton.type = "button";
  element.append(text, nextButton);
  let lineIndex = -1;
  let characterIndex = 0;
  let timer = null;
  let typing = false;
  const reducedMotion = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

  function cancelTimer() {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  }

  function typeCurrentLine() {
    const line = lines[lineIndex] ?? "";
    if (reducedMotion || speed === 0 || characterIndex >= line.length) {
      text.textContent = line;
      typing = false;
      return;
    }
    typing = true;
    characterIndex += 1;
    text.textContent = line.slice(0, characterIndex);
    timer = setTimeout(typeCurrentLine, 1000 / speed);
  }

  function next() {
    cancelTimer();
    if (typing) {
      text.textContent = lines[lineIndex] ?? "";
      typing = false;
      return true;
    }
    lineIndex += 1;
    if (lineIndex >= lines.length) {
      onComplete?.();
      return false;
    }
    characterIndex = 0;
    typeCurrentLine();
    return true;
  }

  nextButton.addEventListener("click", next);
  next();
  return {
    element,
    next,
    get lineIndex() {
      return lineIndex;
    },
    get typing() {
      return typing;
    },
    dispose() {
      cancelTimer();
      element.remove();
    },
  };
}

export function validateItem(item) {
  if (!item || typeof item !== "object" || Array.isArray(item)) throw new TypeError("Item must be an object");
  for (const key of ["id", "name", "rarity"]) {
    if (typeof item[key] !== "string" || !item[key].trim()) {
      throw new TypeError(`Item ${key} must be a non-empty string`);
    }
  }
  if (item.icon !== undefined && item.icon !== null && typeof item.icon !== "string") {
    throw new TypeError("Item icon must be a string when provided");
  }
  if (item.stats !== undefined && (!item.stats || typeof item.stats !== "object" || Array.isArray(item.stats))) {
    throw new TypeError("Item stats must be an object when provided");
  }
  if (item.description !== undefined && typeof item.description !== "string") {
    throw new TypeError("Item description must be a string when provided");
  }
  return item;
}

export function createInventoryModel({ items = [], size = Math.max(12, items.length), equipmentSlots = [], onChange } = {}) {
  assertCallback(onChange, "onChange");
  if (!Array.isArray(items) || !Array.isArray(equipmentSlots)) throw new TypeError("Inventory items and equipment slots must be arrays");
  if (!Number.isInteger(size) || size < 0 || items.length > size) throw new RangeError("Inventory size must fit all items");
  if (equipmentSlots.some((slot) => typeof slot !== "string" || !slot.trim())) {
    throw new TypeError("Equipment slot names must be non-empty strings");
  }
  if (new Set(equipmentSlots).size !== equipmentSlots.length) throw new TypeError("Equipment slot names must be unique");
  let inventory = Array.from({ length: size }, (_, index) => items[index] == null ? null : validateItem(items[index]));
  const equipment = Object.fromEntries(equipmentSlots.map((slot) => [slot, null]));

  function readLocation(location) {
    if (!location || typeof location !== "object") throw new TypeError("Inventory locations must be objects");
    if (location.type === "inventory" && Number.isInteger(location.index) && location.index >= 0 && location.index < inventory.length) {
      return { get: () => inventory[location.index], set: (item) => { inventory[location.index] = item; } };
    }
    if (location.type === "equipment" && Object.hasOwn(equipment, location.slot)) {
      return { get: () => equipment[location.slot], set: (item) => { equipment[location.slot] = item; } };
    }
    throw new RangeError("Inventory location is outside the inventory or equipment slots");
  }

  return {
    getItems() {
      return inventory.slice();
    },
    getEquipment() {
      return { ...equipment };
    },
    setItems(nextItems) {
      if (!Array.isArray(nextItems) || nextItems.length > inventory.length) throw new RangeError("Items exceed inventory capacity");
      inventory = Array.from({ length: inventory.length }, (_, index) => nextItems[index] == null ? null : validateItem(nextItems[index]));
      onChange?.({ items: inventory.slice(), equipment: { ...equipment } });
    },
    move(source, destination) {
      const from = readLocation(source);
      const to = readLocation(destination);
      if (source.type === destination.type && source.type === "inventory" && source.index === destination.index) return false;
      if (source.type === destination.type && source.type === "equipment" && source.slot === destination.slot) return false;
      const item = from.get();
      if (!item) return false;
      const displaced = to.get();
      from.set(displaced);
      to.set(item);
      onChange?.({
        items: inventory.slice(),
        equipment: { ...equipment },
        source: { ...source },
        destination: { ...destination },
      });
      return true;
    },
  };
}

function describeItem(item) {
  if (!item) return "Empty";
  const stats = item.stats ? Object.entries(item.stats).map(([key, value]) => `${key}: ${value}`).join(", ") : "";
  return [item.name, item.rarity, item.description, stats].filter(Boolean).join(". ");
}

function isImageReference(value) {
  return /^(?:https?:|data:|blob:|\/|\.{1,2}\/)/i.test(value)
    || /\.(?:avif|gif|jpe?g|png|svg|webp)(?:[?#].*)?$/i.test(value);
}

export function createInventory({ items = [], size = Math.max(12, items.length), columns = 4, equipmentSlots = [], onChange, parent, label = "Inventory" } = {}) {
  if (!Number.isInteger(columns) || columns < 1) throw new RangeError("Inventory columns must be a positive integer");
  assertCallback(onChange, "onChange");
  const element = mount(parent, makeElement("section", "ui-inventory"));
  element.setAttribute("aria-label", label);
  const inventoryGrid = makeElement("div", "ui-inventory__grid");
  inventoryGrid.style.setProperty("--ui-inventory-columns", String(columns));
  inventoryGrid.setAttribute("role", "group");
  inventoryGrid.setAttribute("aria-label", `${label} slots`);
  const equipment = makeElement("div", "ui-equipment");
  equipment.setAttribute("role", "group");
  equipment.setAttribute("aria-label", "Equipment slots");
  element.append(inventoryGrid, equipment);
  const model = createInventoryModel({ items, size, equipmentSlots, onChange: (change) => {
    render();
    onChange?.(change);
  } });
  const cells = [];
  let selectedSource = null;

  function renderItem(cell, item, location, index) {
    cell.replaceChildren();
    const locationLabel = location.type === "inventory" ? `Inventory slot ${index + 1}` : `${location.slot} equipment slot`;
    cell.setAttribute("aria-label", `${locationLabel}: ${describeItem(item)}`);
    cell.title = describeItem(item);
    cell.dataset.location = JSON.stringify(location);
    cell.draggable = Boolean(item);
    const selected = Boolean(selectedSource && JSON.stringify(selectedSource) === JSON.stringify(location));
    cell.classList.toggle("is-selected", selected);
    cell.setAttribute("aria-pressed", String(selected));
    if (item) {
      if (item.icon && isImageReference(item.icon)) {
        const icon = makeElement("img", "ui-inventory__icon");
        icon.src = item.icon;
        icon.alt = "";
        cell.appendChild(icon);
      } else if (item.icon) {
        cell.appendChild(makeElement("span", "ui-inventory__icon-fallback", item.icon));
      } else {
        cell.appendChild(makeElement("span", "ui-inventory__icon-fallback", item.name.slice(0, 1).toUpperCase()));
      }
      cell.appendChild(makeElement("span", "ui-inventory__name", item.name));
      cell.dataset.rarity = item.rarity;
    } else {
      cell.appendChild(makeElement("span", "ui-inventory__empty", locationLabel));
      delete cell.dataset.rarity;
    }
  }

  function move(source, destination) {
    selectedSource = null;
    const result = model.move(source, destination);
    if (!result) render();
    return result;
  }

  function createCell(location, index) {
    const cell = makeElement("button", "ui-inventory__slot");
    cell.type = "button";
    cell.addEventListener("click", () => {
      if (selectedSource) move(selectedSource, location);
      else if (cell.draggable) {
        selectedSource = location;
        render();
      }
    });
    cell.addEventListener("dragstart", (event) => {
      if (!cell.draggable) {
        event.preventDefault();
        return;
      }
      event.dataTransfer?.setData("application/x-ui-inventory-location", JSON.stringify(location));
      if (event.dataTransfer) event.dataTransfer.effectAllowed = "move";
    });
    cell.addEventListener("dragover", (event) => event.preventDefault());
    cell.addEventListener("drop", (event) => {
      event.preventDefault();
      const value = event.dataTransfer?.getData("application/x-ui-inventory-location");
      if (value) move(JSON.parse(value), location);
    });
    return cell;
  }

  for (let index = 0; index < size; index += 1) {
    const cell = createCell({ type: "inventory", index }, index);
    cells.push(cell);
    inventoryGrid.appendChild(cell);
  }
  equipmentSlots.forEach((slot, index) => {
    const cell = createCell({ type: "equipment", slot }, index);
    cells.push(cell);
    equipment.appendChild(cell);
  });
  function render() {
    const inventoryItems = model.getItems();
    const equipped = model.getEquipment();
    for (let index = 0; index < inventoryItems.length; index += 1) {
      renderItem(cells[index], inventoryItems[index], { type: "inventory", index }, index);
    }
    equipmentSlots.forEach((slot, index) => {
      renderItem(cells[inventoryItems.length + index], equipped[slot], { type: "equipment", slot }, index);
    });
  }
  render();
  return {
    element,
    move,
    setItems(nextItems) {
      selectedSource = null;
      model.setItems(nextItems);
      render();
    },
    getItems: model.getItems,
    getEquipment: model.getEquipment,
    dispose() {
      element.remove();
    },
  };
}

export function createStatusBar({ label, value = 0, max = 100, color, parent, className = "" } = {}) {
  if (typeof label !== "string" || !label.trim()) throw new TypeError("Status bar label must be a non-empty string");
  assertFinite(value, "Status bar value");
  assertFinite(max, "Status bar maximum");
  if (max <= 0 || value < 0 || value > max) throw new RangeError("Status bar value must be within its positive maximum");
  const element = mount(parent, makeElement("div", `ui-status-bar ${className}`.trim()));
  element.setAttribute("role", "progressbar");
  element.setAttribute("aria-label", label);
  const fill = makeElement("span", "ui-status-bar__fill");
  element.appendChild(fill);
  if (color) fill.style.backgroundColor = color;
  function setValue(nextValue, nextMax = max) {
    assertFinite(nextValue, "Status bar value");
    assertFinite(nextMax, "Status bar maximum");
    if (nextMax <= 0 || nextValue < 0 || nextValue > nextMax) throw new RangeError("Status bar value must be within its positive maximum");
    value = nextValue;
    max = nextMax;
    element.setAttribute("aria-valuemin", "0");
    element.setAttribute("aria-valuemax", String(max));
    element.setAttribute("aria-valuenow", String(value));
    element.setAttribute("aria-valuetext", `${label}: ${value} / ${max}`);
    fill.style.width = `${(value / max) * 100}%`;
  }
  setValue(value, max);
  return {
    element,
    fill,
    setValue,
    get value() {
      return value;
    },
    dispose() {
      element.remove();
    },
  };
}

export function createCooldownIcon({ label, icon, remaining = 0, duration = 1, parent } = {}) {
  if (typeof label !== "string" || !label.trim()) throw new TypeError("Cooldown label must be a non-empty string");
  assertFinite(remaining, "Cooldown remaining time");
  assertFinite(duration, "Cooldown duration");
  if (duration <= 0 || remaining < 0 || remaining > duration) throw new RangeError("Cooldown time must be within its positive duration");
  const element = mount(parent, makeElement("div", "ui-cooldown"));
  element.setAttribute("role", "img");
  const iconIsImage = icon && isImageReference(icon);
  const graphic = iconIsImage ? makeElement("img", "ui-cooldown__icon") : makeElement("span", "ui-cooldown__fallback", icon || label.slice(0, 1));
  if (iconIsImage) {
    graphic.src = icon;
    graphic.alt = "";
  }
  const shade = makeElement("span", "ui-cooldown__shade");
  shade.setAttribute("aria-hidden", "true");
  element.append(graphic, shade);
  function setRemaining(value, nextDuration = duration) {
    assertFinite(value, "Cooldown remaining time");
    assertFinite(nextDuration, "Cooldown duration");
    if (nextDuration <= 0 || value < 0 || value > nextDuration) throw new RangeError("Cooldown time must be within its positive duration");
    remaining = value;
    duration = nextDuration;
    element.setAttribute("aria-label", `${label}: ${remaining > 0 ? `${remaining.toFixed(1)} seconds remaining` : "ready"}`);
    shade.style.height = `${(remaining / duration) * 100}%`;
  }
  setRemaining(remaining, duration);
  return {
    element,
    setRemaining,
    get remaining() {
      return remaining;
    },
    dispose() {
      element.remove();
    },
  };
}

export function createFloatingDamageNumber({ amount, x = 0, y = 0, parent, duration = 900, label } = {}) {
  assertFinite(amount, "Damage amount");
  assertFinite(x, "Damage x position");
  assertFinite(y, "Damage y position");
  assertFinite(duration, "Damage number duration");
  if (duration <= 0) throw new RangeError("Damage number duration must be positive");
  const element = mount(parent, makeElement("span", "ui-damage-number", String(amount)));
  element.setAttribute("role", "status");
  element.setAttribute("aria-label", label ?? `${amount} damage`);
  element.style.left = `${x}px`;
  element.style.top = `${y}px`;
  const timer = setTimeout(() => element.remove(), duration);
  return {
    element,
    dispose() {
      clearTimeout(timer);
      element.remove();
    },
  };
}

export function createMinimap({ parent, width = 180, height = 140, label = "Minimap", draw } = {}) {
  if (!Number.isInteger(width) || width < 1 || !Number.isInteger(height) || height < 1) {
    throw new RangeError("Minimap dimensions must be positive integers");
  }
  assertCallback(draw, "draw");
  const element = mount(parent, makeElement("div", "ui-minimap"));
  element.setAttribute("role", "img");
  element.setAttribute("aria-label", label);
  const canvas = makeElement("canvas", "ui-minimap__canvas");
  canvas.width = width;
  canvas.height = height;
  canvas.setAttribute("aria-hidden", "true");
  element.appendChild(canvas);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Minimap requires a 2D canvas context");
  function render() {
    draw?.(context, canvas);
  }
  render();
  return {
    element,
    canvas,
    context,
    render,
    resize(nextWidth, nextHeight) {
      if (!Number.isInteger(nextWidth) || nextWidth < 1 || !Number.isInteger(nextHeight) || nextHeight < 1) {
        throw new RangeError("Minimap dimensions must be positive integers");
      }
      canvas.width = nextWidth;
      canvas.height = nextHeight;
      render();
    },
    dispose() {
      element.remove();
    },
  };
}

export function createBossBar({ name, value = 100, max = 100, parent } = {}) {
  if (typeof name !== "string" || !name.trim()) throw new TypeError("Boss name must be a non-empty string");
  const element = mount(parent, makeElement("section", "ui-boss-bar"));
  const heading = makeElement("h2", "ui-boss-bar__name", name);
  const bar = createStatusBar({ label: `${name} health`, value, max, className: "ui-status-bar--boss" });
  element.append(heading, bar.element);
  return {
    element,
    setValue: bar.setValue,
    dispose() {
      bar.dispose();
      element.remove();
    },
  };
}

export function createSettingsScreen({ parent, volume = {}, onVolumeChange, title = "Settings" } = {}) {
  assertCallback(onVolumeChange, "onVolumeChange");
  const element = mount(parent, makeElement("section", "ui-settings"));
  element.setAttribute("role", "region");
  element.setAttribute("aria-label", title);
  element.appendChild(makeElement("h2", "ui-settings__title", title));
  const sliders = {};
  for (const channel of ["master", "music", "sfx"]) {
    sliders[channel] = createSlider({
      label: `${channel[0].toUpperCase()}${channel.slice(1)} volume`,
      value: volume[channel] ?? 1,
      min: 0,
      max: 1,
      step: 0.01,
      onChange: (value) => onVolumeChange?.(channel, value),
      parent: element,
    });
  }
  const placeholder = makeElement("p", "ui-settings__placeholder", "Keybind customization is not available yet.");
  placeholder.setAttribute("aria-label", "Keybind settings placeholder");
  element.appendChild(placeholder);
  return {
    element,
    sliders,
    dispose() {
      Object.values(sliders).forEach((slider) => slider.dispose());
      element.remove();
    },
  };
}

export function applyTheme(element, variables = {}) {
  if (!element?.style || !variables || typeof variables !== "object" || Array.isArray(variables)) {
    throw new TypeError("applyTheme requires an element and a variable map");
  }
  for (const [name, value] of Object.entries(variables)) {
    if (!/^--[a-z0-9-]+$/i.test(name) || (typeof value !== "string" && typeof value !== "number")) {
      throw new TypeError(`Invalid CSS theme variable "${name}"`);
    }
  }
  const originals = new Map();
  for (const [name, value] of Object.entries(variables)) {
    originals.set(name, element.style.getPropertyValue(name));
    element.style.setProperty(name, String(value));
  }
  return () => {
    for (const [name, value] of originals) {
      if (value) element.style.setProperty(name, value);
      else element.style.removeProperty(name);
    }
  };
}

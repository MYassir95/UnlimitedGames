import { createRng, generateFloor as generateProceduralFloor } from "../../procgen/index.js";
import { createEventBus } from "../../core/event-bus.js";
import { createMenu } from "../../ui/index.js";

const DEFAULT_SCENES = Object.freeze({
  run: "run",
  gameOver: "gameOver",
  victory: "victory",
});

function cloneData(value) {
  const serialized = JSON.stringify(value, (_key, item) => {
    if (item === undefined || typeof item === "function" || typeof item === "symbol" || typeof item === "bigint") {
      throw new TypeError("Roguelike data must contain only JSON-compatible values");
    }
    if (typeof item === "number" && !Number.isFinite(item)) {
      throw new TypeError("Roguelike data numbers must be finite");
    }
    return item;
  });
  if (serialized === undefined) throw new TypeError("Roguelike data must be JSON-serializable");
  return JSON.parse(serialized);
}

function assertSeed(seed) {
  if (typeof seed !== "string" || !seed.trim()) {
    throw new TypeError("Run seed must be a non-empty string");
  }
}

function assertJsonObject(value, label) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new TypeError(`${label} must be an object`);
  }
}

export function createDailySeed(date = new Date()) {
  if (!(date instanceof Date) || !Number.isFinite(date.getTime())) {
    throw new TypeError("Daily seed date must be a valid Date");
  }
  return `daily:${date.toISOString().slice(0, 10)}`;
}

export function createShareUrl(baseUrl, seed) {
  if (typeof baseUrl !== "string" || !baseUrl) throw new TypeError("baseUrl must be a non-empty URL");
  assertSeed(seed);
  const url = new URL(baseUrl, globalThis.location?.href ?? "http://localhost/");
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new TypeError("baseUrl must use HTTP or HTTPS");
  }
  url.searchParams.set("seed", seed);
  return url.href;
}

export function readSharedSeed(search = globalThis.location?.search ?? "") {
  if (typeof search !== "string") throw new TypeError("search must be a string");
  const seed = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search).get("seed");
  if (seed === null) return null;
  assertSeed(seed);
  return seed;
}

export function createRewardChoices(choices, { seed, count = 3 } = {}) {
  if (!Array.isArray(choices) || choices.length === 0) {
    throw new TypeError("choices must be a non-empty array");
  }
  assertSeed(seed);
  if (!Number.isInteger(count) || count < 1) throw new RangeError("count must be a positive integer");
  for (const [index, choice] of choices.entries()) {
    if (!choice || typeof choice !== "object" || typeof choice.label !== "string" || !choice.label.trim()) {
      throw new TypeError(`choices[${index}] must have a non-empty label`);
    }
  }
  return createRng(seed).shuffle(choices).slice(0, Math.min(count, choices.length)).map(cloneData);
}

export function createChoiceScreen({ uiStack, title, choices, onChoose, onCancel } = {}) {
  if (!uiStack || typeof uiStack.push !== "function" || typeof uiStack.pop !== "function") {
    throw new TypeError("uiStack must be created with createUiStack()");
  }
  if (typeof title !== "string" || !title.trim()) throw new TypeError("title must be a non-empty string");
  if (!Array.isArray(choices) || choices.length === 0) {
    throw new TypeError("choices must be a non-empty array");
  }
  if (typeof onChoose !== "function") throw new TypeError("onChoose must be a function");
  if (onCancel !== undefined && typeof onCancel !== "function") {
    throw new TypeError("onCancel must be a function");
  }
  if (typeof document === "undefined") throw new Error("Choice screens require a browser document");
  const root = document.createElement("section");
  root.className = "roguelike-choice";
  root.setAttribute("role", "dialog");
  root.setAttribute("aria-modal", "true");
  const heading = document.createElement("h2");
  heading.textContent = title;
  root.appendChild(heading);
  const menu = createMenu({
    items: choices,
    label: title,
    parent: root,
    onSelect(choice) {
      uiStack.pop();
      onChoose(cloneData(choice));
    },
  });
  let closed = false;
  if (onCancel) {
    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.className = "roguelike-choice__cancel";
    cancel.textContent = "Cancel";
    cancel.addEventListener("click", () => {
      uiStack.pop();
      onCancel();
    });
    root.appendChild(cancel);
  }
  uiStack.push({
    element: root,
    onEnter() { menu.focus(0); },
    onExit() {
      if (closed) return;
      closed = true;
      menu.dispose();
    },
  });
  return {
    element: root,
    dispose() {
      if (uiStack.current === root) uiStack.pop();
      else if (!closed) {
        closed = true;
        menu.dispose();
      }
    },
  };
}

export function createRoguelikeRun({
  bus = createEventBus(),
  saveStore,
  metaProgression,
  sceneManager,
  sceneNames = {},
  floorOptions = {},
  floorGenerator = generateProceduralFloor,
  maxFloors = 5,
  metaCurrency = "shards",
  metaRewardPerFloor = 1,
  runSlot = "roguelike:run",
  metaSlot = "roguelike:meta",
} = {}) {
  if (!bus || typeof bus.emit !== "function") throw new TypeError("bus must expose emit(name, payload)");
  if (saveStore && (typeof saveStore.save !== "function" || typeof saveStore.load !== "function")) {
    throw new TypeError("saveStore must expose save(slot, value) and load(slot, fallback)");
  }
  if (metaProgression && (typeof metaProgression.serialize !== "function"
    || typeof metaProgression.restore !== "function" || typeof metaProgression.grant !== "function")) {
    throw new TypeError("metaProgression must expose serialize(), restore(data), and grant(currency, amount)");
  }
  if (sceneManager && typeof sceneManager.change !== "function") {
    throw new TypeError("sceneManager must expose change(name, context)");
  }
  if (typeof floorGenerator !== "function") throw new TypeError("floorGenerator must be a function");
  if (!Number.isInteger(maxFloors) || maxFloors < 1) throw new RangeError("maxFloors must be a positive integer");
  if (typeof metaCurrency !== "string" || !metaCurrency.trim()) {
    throw new TypeError("metaCurrency must be a non-empty string");
  }
  if (!Number.isFinite(metaRewardPerFloor) || metaRewardPerFloor < 0) {
    throw new RangeError("metaRewardPerFloor must be a non-negative finite number");
  }
  for (const [name, slot] of [["runSlot", runSlot], ["metaSlot", metaSlot]]) {
    if (typeof slot !== "string" || !slot.trim()) throw new TypeError(`${name} must be a non-empty string`);
  }
  assertJsonObject(floorOptions, "floorOptions");
  const scenes = { ...DEFAULT_SCENES, ...sceneNames };
  let state = null;
  let floor = null;

  function getState() {
    return state === null ? null : cloneData(state);
  }

  function persist() {
    if (!saveStore || !state) return;
    saveStore.save(runSlot, state);
    if (metaProgression) saveStore.save(metaSlot, metaProgression.serialize());
  }

  function buildFloor(floorNumber, seed) {
    return floorGenerator({
      ...floorOptions,
      floor: floorNumber,
      seed: `${seed}:floor:${floorNumber}`,
    });
  }

  function enterScene(sceneKey, context) {
    const name = scenes[sceneKey];
    if (sceneManager && name) sceneManager.change(name, context);
  }

  function emit(type, payload = {}) {
    bus.emit(`roguelike:${type}`, payload);
  }

  function start({ seed, daily = false, date = new Date(), data = {} } = {}) {
    if (state?.status === "active") throw new Error("An active run must be completed or abandoned before starting another");
    const selectedSeed = seed === undefined ? (daily ? createDailySeed(date) : `run:${Date.now().toString(36)}`) : seed;
    assertSeed(selectedSeed);
    assertJsonObject(data, "run data");
    const nextState = {
      status: "active",
      seed: selectedSeed,
      floor: 1,
      maxFloors,
      data: cloneData(data),
      metaReward: 0,
    };
    const nextFloor = buildFloor(1, selectedSeed);
    state = nextState;
    floor = nextFloor;
    persist();
    const context = { state: getState(), floor };
    emit("run:started", context);
    emit("floor:entered", { state: getState(), floor });
    enterScene("run", context);
    return getState();
  }

  function checkpoint(data = state?.data) {
    if (!state || state.status !== "active") throw new Error("Only an active run can be checkpointed");
    assertJsonObject(data, "run data");
    state.data = cloneData(data);
    persist();
    emit("run:saved", { state: getState() });
    return getState();
  }

  function finish(status, details = {}) {
    if (!state || state.status !== "active") throw new Error("Only an active run can be finished");
    assertJsonObject(details, "run details");
    const copiedDetails = cloneData(details);
    state.status = status;
    state.details = copiedDetails;
    state.metaReward = Math.floor(state.floor * metaRewardPerFloor);
    if (metaProgression && state.metaReward > 0) {
      metaProgression.grant(metaCurrency, state.metaReward, `roguelike:${status}`);
    }
    persist();
    const context = { state: getState(), floor, details: cloneData(details) };
    emit(`run:${status}`, context);
    enterScene(status === "victory" ? "victory" : "gameOver", context);
    return getState();
  }

  function advanceFloor() {
    if (!state || state.status !== "active") throw new Error("Only an active run can advance floors");
    emit("floor:completed", { state: getState(), floor });
    if (state.floor >= state.maxFloors) return finish("victory", { reason: "all-floors-cleared" });
    const nextFloor = buildFloor(state.floor + 1, state.seed);
    state.floor += 1;
    floor = nextFloor;
    persist();
    const context = { state: getState(), floor };
    emit("floor:entered", context);
    enterScene("run", context);
    return getState();
  }

  function restore() {
    if (!saveStore) throw new Error("restore() requires a saveStore");
    const savedMeta = saveStore.load(metaSlot, null);
    if (savedMeta && metaProgression) metaProgression.restore(savedMeta);
    const savedRun = saveStore.load(runSlot, null);
    if (savedRun === null) return null;
    if (!savedRun || typeof savedRun !== "object" || !["active", "dead", "victory"].includes(savedRun.status)) {
      throw new TypeError("Saved run must contain a supported status");
    }
    assertSeed(savedRun.seed);
    if (!Number.isInteger(savedRun.floor) || savedRun.floor < 1
      || !Number.isInteger(savedRun.maxFloors) || savedRun.maxFloors < savedRun.floor) {
      throw new RangeError("Saved run floor values are invalid");
    }
    assertJsonObject(savedRun.data, "saved run data");
    state = cloneData(savedRun);
    if (state.status === "active") {
      floor = buildFloor(state.floor, state.seed);
      enterScene("run", { state: getState(), floor });
    } else {
      floor = null;
      enterScene(state.status === "victory" ? "victory" : "gameOver", { state: getState(), floor: null });
    }
    emit("run:restored", { state: getState(), floor });
    return getState();
  }

  return {
    start,
    checkpoint,
    advanceFloor,
    die(details = {}) {
      return finish("dead", details);
    },
    win(details = {}) {
      return finish("victory", details);
    },
    restore,
    get state() { return getState(); },
    get floor() { return floor; },
    get bus() { return bus; },
  };
}

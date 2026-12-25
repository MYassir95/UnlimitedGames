import { createAssetLoader } from "./core/assets.js";
import { createEntityList } from "./core/entity-list.js";
import { createEventBus } from "./core/event-bus.js";
import { createGameLoop } from "./core/game-loop.js";
import { createInput } from "./core/input.js";
import { createSceneManager } from "./core/scene-manager.js";
import { createSaveStore } from "./core/save-store.js";
import {
  createStateSnapshot,
  deserializeStateSnapshot,
  serializeStateSnapshot,
} from "./core/state-snapshot.js";
import { observeCanvasResize } from "./core/resize.js";
import {
  createComboSystem,
  createLivesSystem,
  createRoundRules,
  createScoreSystem,
} from "./gameplay/index.js";
import { createParticleSystem, createScreenShake, createDomOverlay } from "./vfx/index.js";
import { createAudioSystem } from "./audio/index.js";
import { createCamera, createRenderer } from "./graphics/index.js";
import { createTopDownDemoRenderer } from "./demo/top-down-renderer.js";
import { createUiStack, createMenu } from "./ui/index.js";
import { createRhythmSystem } from "./rhythm/index.js";
import {
  createBalanceConfig,
  createBalanceTuningOverlay,
} from "./balance/index.js";
import {
  DEMO_CONFIG,
  LEVELS,
  SCENE_IDS,
  createGameConfig,
  createLevelLoader,
  createSceneFlow,
  updateHud,
} from "./design/index.js";
import { createDemoScene } from "./demo/demo-scene.js";

const LEVEL_IDS = createLevelLoader(LEVELS).list().map(({ id }) => id);
const DEFAULT_INPUT_BINDINGS = Object.freeze({
  moveUp: Object.freeze(["w", "ArrowUp"]),
  moveDown: Object.freeze(["s", "ArrowDown"]),
  moveLeft: Object.freeze(["a", "ArrowLeft"]),
  moveRight: Object.freeze(["d", "ArrowRight"]),
  pause: Object.freeze(["Escape", "p"]),
  previousLevel: Object.freeze(["ArrowLeft"]),
  nextLevel: Object.freeze(["ArrowRight"]),
  start: Object.freeze([" ", "Enter"]),
});
const DEFAULT_RHYTHM_INPUT_MAP = Object.freeze({
  moveLeft: "left",
  moveDown: "down",
  moveUp: "up",
  moveRight: "right",
});

function setMusicButton(button, enabled) {
  if (!button) return;
  button.textContent = `Music: ${enabled ? "On" : "Off"}`;
  button.setAttribute("aria-pressed", String(enabled));
}

export function createGame(canvas, {
  hud = null,
  config = DEMO_CONFIG,
  skipMenu = false,
  music = false,
  inputBindings = DEFAULT_INPUT_BINDINGS,
  rhythmChart = null,
  rhythmInputMap: rhythmInputMapOverrides = {},
  saveOptions = {},
} = {}) {
  const resolvedConfig = createGameConfig(config);
  if (!rhythmInputMapOverrides || typeof rhythmInputMapOverrides !== "object"
    || Array.isArray(rhythmInputMapOverrides)) {
    throw new TypeError("rhythmInputMap must be an object");
  }
  canvas.setAttribute?.("aria-label", resolvedConfig.renderer === "2d"
    ? "Top-down game demo: move the blue player into the green target"
    : "3D game demo: move the blue cube into the green target");
  const bus = createEventBus();
  const renderer = resolvedConfig.renderer === "2d"
    ? createTopDownDemoRenderer(canvas, { maxDpr: resolvedConfig.maxDpr })
    : createRenderer(canvas, undefined, { bus });
  const resize = observeCanvasResize(canvas, {
    maxDpr: resolvedConfig.maxDpr,
    onResize(size) {
      renderer.resize(size);
    },
  });
  const size = () => ({
    width: canvas.clientWidth || resolvedConfig.width,
    height: canvas.clientHeight || resolvedConfig.height,
  });
  const input = createInput(canvas, { bus, getSize: size, bindings: inputBindings });
  const assets = createAssetLoader();
  const entities = createEntityList({ bus });
  const saveStore = createSaveStore({ key: "unlimited-games-template", ...saveOptions });
  const balance = createBalanceConfig();
  let movementSpeed = balance.player.movementSpeed;
  const score = createScoreSystem(bus);
  const startingLives = resolvedConfig.startingLives ?? 3;
  const lives = startingLives > 0 ? createLivesSystem(bus, { lives: startingLives }) : null;
  const combo = createComboSystem(bus);
  const rules = createRoundRules(bus, {
    targetScore: config.targetScore ?? 1,
  });
  const particles = createParticleSystem(bus);
  const screenShake = createScreenShake(bus);
  const audio = createAudioSystem(bus, { assets, music: false });
  const rhythmInputMap = rhythmChart?.lanes
    ? Object.fromEntries(Object.entries(DEFAULT_RHYTHM_INPUT_MAP)
      .filter(([, lane]) => rhythmChart.lanes.includes(lane)))
    : {};
  const rhythm = rhythmChart
    ? createRhythmSystem(bus, rhythmChart, {
      audio,
      inputMap: { ...rhythmInputMap, ...rhythmInputMapOverrides },
    })
    : null;
  const scenes = createSceneManager();
  const levelLoader = createLevelLoader(LEVELS);
  const sceneFlow = createSceneFlow(scenes, {
    initialScene: skipMenu ? SCENE_IDS.play : SCENE_IDS.menu,
  });
  const sceneCamera = createCamera();
  const effectElement = globalThis.document?.querySelector("#effect-overlay");
  const domOverlay = effectElement ? createDomOverlay(bus, { element: effectElement }) : null;
  const uiRoot = globalThis.document?.querySelector("#ui-root");
  const uiStack = uiRoot ? createUiStack({ root: uiRoot }) : null;

  let selectedLevelIndex = 0;
  let activeLevelIndex = 0;
  let musicEnabled = false;

  const startRound = () => {
    rules.reset();
    score.reset();
    lives?.reset(startingLives);
    combo.reset();
  };
  function showUiScene(sceneId) {
    if (!uiStack) return;
    while (uiStack.size > 0) uiStack.pop();
    if (![SCENE_IDS.menu, SCENE_IDS.pause, SCENE_IDS.win, SCENE_IDS.gameOver].includes(sceneId)) return;

    const panel = globalThis.document.createElement("section");
    panel.className = "game-ui-screen";
    panel.tabIndex = -1;
    const heading = globalThis.document.createElement("h2");
    const items = sceneId === SCENE_IDS.menu
      ? levelLoader.list().map(({ id, title }, index) => ({
        id,
        label: `Play ${title}`,
        onSelect: () => startLevel(index),
      }))
      : sceneId === SCENE_IDS.pause
        ? [
          { id: "resume", label: "Resume", onSelect: resumePlay },
          { id: "levels", label: "Level select", onSelect: () => transitionScene(SCENE_IDS.menu) },
        ]
        : sceneId === SCENE_IDS.win
          ? [
            {
              id: "continue",
              label: activeLevelIndex + 1 < LEVEL_IDS.length ? "Next level" : "Level select",
              onSelect: () => activeLevelIndex + 1 < LEVEL_IDS.length
                ? startLevel(activeLevelIndex + 1)
                : transitionScene(SCENE_IDS.menu),
            },
            { id: "levels", label: "Level select", onSelect: () => transitionScene(SCENE_IDS.menu) },
          ]
          : [
            { id: "retry", label: "Retry", onSelect: () => startLevel(activeLevelIndex) },
            { id: "levels", label: "Level select", onSelect: () => transitionScene(SCENE_IDS.menu) },
          ];
    heading.textContent = ({
      [SCENE_IDS.menu]: "Choose a level",
      [SCENE_IDS.pause]: "Paused",
      [SCENE_IDS.win]: "Level complete",
      [SCENE_IDS.gameOver]: "Game over",
    })[sceneId];
    panel.appendChild(heading);
    const menu = createMenu({
      items,
      label: heading.textContent,
      onSelect(item) {
        item.onSelect();
      },
      parent: panel,
    });
    uiStack.push({
      element: panel,
      onExit() {
        menu.dispose();
      },
    });
  }
  function transitionScene(sceneId, context) {
    const result = sceneFlow.transition(sceneId, context);
    showUiScene(sceneId);
    return result;
  }
  function resumePlay() {
    if (sceneFlow.current !== SCENE_IDS.pause) return;
    scenes.pop();
    showUiScene(SCENE_IDS.play);
  }
  const startLevel = (index, { reset = true } = {}) => {
    selectedLevelIndex = (index + LEVEL_IDS.length) % LEVEL_IDS.length;
    transitionScene(SCENE_IDS.play, {
      levelId: LEVEL_IDS[selectedLevelIndex],
      reset,
    });
  };

  const playScene = createDemoScene({
    bus,
    input,
    renderer,
    score,
    lives,
    screenShake,
    config: resolvedConfig,
    getSpeed: () => movementSpeed,
    hud,
    levelLoader,
    rendererMode: resolvedConfig.renderer,
    onPause() {
      if (sceneFlow.current === SCENE_IDS.play) {
        scenes.push(SCENE_IDS.pause);
        showUiScene(SCENE_IDS.pause);
      }
    },
    onRoundStart: startRound,
    onLevelChange(index) {
      activeLevelIndex = index;
    },
  });

  scenes.add(SCENE_IDS.menu, {
    enter() {
      bus.emit("vfx:fade", { from: 1, to: 0, duration: 0.35, color: "#0f172a" });
    },
    update() {
      if (input.wasActionPressed("previousLevel")) {
        selectedLevelIndex = (selectedLevelIndex + LEVEL_IDS.length - 1) % LEVEL_IDS.length;
      } else if (input.wasActionPressed("nextLevel")) {
        selectedLevelIndex = (selectedLevelIndex + 1) % LEVEL_IDS.length;
      }
      if (input.wasActionPressed("start")) {
        startLevel(selectedLevelIndex);
      }
      input.endFrame();
    },
    render() {
      renderer.beginFrame(resolvedConfig.background, sceneCamera);
      updateHud(hud, {
        title: resolvedConfig.title,
        score: score.score,
        message: `Choose a level: ${levelLoader.list()[selectedLevelIndex].title}`,
        overlay: "Press ←/→ to choose, then Space to play",
      });
    },
  });

  scenes.add(SCENE_IDS.play, playScene);

  scenes.add(SCENE_IDS.pause, {
    enter() {
      updateHud(hud, {
        title: "Paused",
        score: score.score,
        lives: lives?.lives,
        message: "Press Escape or Space to resume",
      });
    },
    update() {
      if (input.wasActionPressed("pause") || input.wasActionPressed("start")) {
        resumePlay();
      }
      input.endFrame();
    },
    render() {
      updateHud(hud, {
        title: "Paused",
        score: score.score,
        lives: lives?.lives,
        message: "Press Escape or Space to resume",
      });
    },
  });

  scenes.add(SCENE_IDS.win, {
    enter() {
      bus.emit("vfx:flash", { color: "#4ade80", opacity: 0.35, duration: 0.5 });
    },
    update() {
      if (input.wasActionPressed("start")) {
        if (activeLevelIndex + 1 < LEVEL_IDS.length) startLevel(activeLevelIndex + 1);
        else transitionScene(SCENE_IDS.menu);
      }
      input.endFrame();
    },
    render() {
      renderer.beginFrame(resolvedConfig.background, sceneCamera);
      updateHud(hud, {
        title: "Level complete!",
        score: score.score,
        message: "Great run",
        overlay: activeLevelIndex + 1 < LEVEL_IDS.length
          ? "Press Space for the next level"
          : "Press Space to return to level select",
      });
    },
  });

  scenes.add(SCENE_IDS.gameOver, {
    enter() {
      bus.emit("vfx:fade", { from: 0, to: 0.72, duration: 0.35, color: "#7f1d1d" });
    },
    update() {
      if (input.wasActionPressed("start")) {
        startLevel(activeLevelIndex);
      }
      input.endFrame();
    },
    render() {
      renderer.beginFrame(resolvedConfig.background, sceneCamera);
      updateHud(hud, {
        title: "Game over",
        score: score.score,
        lives: lives?.lives,
        message: "You ran out of lives",
        overlay: "Press Space to retry",
      });
    },
  });

  const unsubscribeWin = bus.on("game:win", () => {
    if (sceneFlow.current === SCENE_IDS.play) transitionScene(SCENE_IDS.win);
  });
  const unsubscribeLose = bus.on("game:lose", () => {
    if (sceneFlow.current === SCENE_IDS.play) transitionScene(SCENE_IDS.gameOver);
  });
  const unsubscribePickupVfx = bus.on("game:pickup", () => {
    bus.emit("vfx:flash", { color: "#4ade80", opacity: 0.25, duration: 0.2 });
    bus.emit("vfx:shake", { magnitude: 0.08, duration: 0.12 });
  });

  const balanceOverlay = globalThis.document?.body
    ? createBalanceTuningOverlay({
      parent: globalThis.document.body,
      values: balance,
      toggleKey: "b",
      onChange(values, path) {
        if (path === "player.movementSpeed") movementSpeed = values.player.movementSpeed;
      },
    })
    : null;
  const musicButton = globalThis.document?.querySelector("#music-toggle");
  setMusicButton(musicButton, music);
  const toggleMusic = () => {
    musicEnabled = !musicEnabled;
    bus.emit("input:interaction", { kind: "ui" });
    audio.setMusicEnabled(musicEnabled);
    setMusicButton(musicButton, musicEnabled);
  };
  musicButton?.addEventListener("click", toggleMusic);
  if (music) {
    musicEnabled = true;
    audio.setMusicEnabled(true);
  }

  sceneFlow.start(skipMenu
    ? { levelId: LEVEL_IDS[selectedLevelIndex], reset: true }
    : undefined);
  showUiScene(skipMenu ? SCENE_IDS.play : SCENE_IDS.menu);

  const loop = createGameLoop({
    fixedStep: 1 / resolvedConfig.targetFps,
    update(deltaSeconds) {
      entities.update(deltaSeconds);
      if (rhythm) {
        rhythm.update(audio.getSongTime());
        for (const event of input.events.slice()) {
          if (event.type === "actiondown" || event.type === "actionup") {
            rhythm.handleInput({
              action: event.action,
              timeStamp: event.timeStamp,
              type: event.type === "actiondown" ? "down" : "up",
            });
          }
        }
      }
      combo.update(deltaSeconds);
      particles.update(deltaSeconds);
      scenes.update(deltaSeconds);
      uiStack?.update();
    },
    render(interpolation) {
      scenes.render(interpolation);
      particles.render(renderer);
      entities.render(renderer, interpolation);
    },
  });
  loop.start();

  return {
    bus,
    assets,
    entities,
    input,
    scenes,
    saveStore,
    createSnapshot: createStateSnapshot,
    serializeSnapshot: serializeStateSnapshot,
    deserializeSnapshot: deserializeStateSnapshot,
    rhythm,
    uiStack,
    dispose() {
      loop.stop();
      scenes.stop();
      uiStack?.dispose();
      playScene.dispose();
      input.dispose();
      resize.dispose();
      particles.dispose();
      screenShake.dispose();
      score.dispose();
      lives?.dispose();
      combo.dispose();
      rules.dispose();
      audio.dispose();
      domOverlay?.dispose();
      balanceOverlay?.dispose();
      musicButton?.removeEventListener("click", toggleMusic);
      unsubscribeWin();
      unsubscribeLose();
      unsubscribePickupVfx();
      renderer.dispose();
      bus.clear();
    },
  };
}

if (typeof document !== "undefined") {
  const canvas = document.querySelector("#game");
  const renderer = new URLSearchParams(globalThis.location?.search ?? "").get("renderer");
  if (canvas) createGame(canvas, {
    hud: document.querySelector("#hud"),
    config: renderer ? { ...DEMO_CONFIG, renderer } : DEMO_CONFIG,
  });
}

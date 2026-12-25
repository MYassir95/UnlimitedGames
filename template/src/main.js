import { createAssetLoader } from "./core/assets.js";
import { createEntityList } from "./core/entity-list.js";
import { createEventBus } from "./core/event-bus.js";
import { createGameLoop } from "./core/game-loop.js";
import { createInput } from "./core/input.js";
import { createSceneManager } from "./core/scene-manager.js";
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
} = {}) {
  const resolvedConfig = createGameConfig(config);
  const bus = createEventBus();
  const renderer = createRenderer(canvas, undefined, { bus });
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
  const input = createInput(canvas, { bus, getSize: size });
  const assets = createAssetLoader();
  const entities = createEntityList();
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
  const scenes = createSceneManager();
  const levelLoader = createLevelLoader(LEVELS);
  const sceneFlow = createSceneFlow(scenes, {
    initialScene: skipMenu ? SCENE_IDS.play : SCENE_IDS.menu,
  });
  const sceneCamera = createCamera();
  const effectElement = globalThis.document?.querySelector("#effect-overlay");
  const domOverlay = effectElement ? createDomOverlay(bus, { element: effectElement }) : null;

  let selectedLevelIndex = 0;
  let activeLevelIndex = 0;
  let musicEnabled = false;

  const startRound = () => {
    rules.reset();
    score.reset();
    lives?.reset(startingLives);
    combo.reset();
  };
  const startLevel = (index, { reset = true } = {}) => {
    selectedLevelIndex = (index + LEVEL_IDS.length) % LEVEL_IDS.length;
    sceneFlow.transition(SCENE_IDS.play, {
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
    onPause() {
      if (sceneFlow.current === SCENE_IDS.play) sceneFlow.transition(SCENE_IDS.pause);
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
      if (input.wasPressed("ArrowLeft")) {
        selectedLevelIndex = (selectedLevelIndex + LEVEL_IDS.length - 1) % LEVEL_IDS.length;
      } else if (input.wasPressed("ArrowRight")) {
        selectedLevelIndex = (selectedLevelIndex + 1) % LEVEL_IDS.length;
      }
      if (input.wasPressed(" ") || input.wasPressed("Enter")) {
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
      if (input.wasPressed("Escape") || input.wasPressed(" ") || input.wasPressed("p")) {
        sceneFlow.transition(SCENE_IDS.play, { resume: true });
      }
      input.endFrame();
    },
    render() {
      renderer.beginFrame(resolvedConfig.background, sceneCamera);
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
      if (input.wasPressed(" ")) {
        if (activeLevelIndex + 1 < LEVEL_IDS.length) startLevel(activeLevelIndex + 1);
        else sceneFlow.transition(SCENE_IDS.menu);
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
      if (input.wasPressed(" ")) {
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
    if (sceneFlow.current === SCENE_IDS.play) sceneFlow.transition(SCENE_IDS.win);
  });
  const unsubscribeLose = bus.on("game:lose", () => {
    if (sceneFlow.current === SCENE_IDS.play) sceneFlow.transition(SCENE_IDS.gameOver);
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

  const loop = createGameLoop({
    fixedStep: 1 / resolvedConfig.targetFps,
    update(deltaSeconds) {
      entities.update(deltaSeconds);
      combo.update(deltaSeconds);
      particles.update(deltaSeconds);
      scenes.update(deltaSeconds);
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
    dispose() {
      loop.stop();
      scenes.stop();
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
  if (canvas) createGame(canvas, {
    hud: document.querySelector("#hud"),
    config: DEMO_CONFIG,
  });
}

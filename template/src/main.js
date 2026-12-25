import { createAssetLoader } from "./core/assets.js";
import { GAME_CONFIG } from "./core/config.js";
import { createEntityList } from "./core/entity-list.js";
import { createEventBus } from "./core/event-bus.js";
import { createGameLoop } from "./core/game-loop.js";
import { createInput } from "./core/input.js";
import { createSceneManager } from "./core/scene-manager.js";
import { observeCanvasResize } from "./core/resize.js";
import { createScoreSystem, createRoundRules } from "./gameplay/index.js";
import { createParticleSystem, createScreenShake } from "./vfx/index.js";
import { createAudioSystem } from "./audio/index.js";
import { createRenderer } from "./graphics/index.js";
import { getMovementTuning } from "./balance/index.js";
import { DEMO_CONFIG, SCENE_IDS } from "./design/index.js";
import { createDemoScene } from "./demo/demo-scene.js";

export function createGame(canvas, { hud = null } = {}) {
  const bus = createEventBus();
  const renderer = createRenderer(canvas);
  let size = { width: GAME_CONFIG.width, height: GAME_CONFIG.height, dpr: 1 };
  const resize = observeCanvasResize(canvas, {
    maxDpr: GAME_CONFIG.maxDpr,
    onResize(nextSize) {
      size = nextSize;
      renderer.resize(size);
    },
  });
  const input = createInput(canvas, { bus, getSize: () => size });
  const assets = createAssetLoader();
  const entities = createEntityList();
  const tuning = getMovementTuning(1);
  const score = createScoreSystem(bus);
  const rules = createRoundRules(bus, { targetScore: tuning.targetScore });
  const particles = createParticleSystem(bus);
  const screenShake = createScreenShake(bus);
  const audio = createAudioSystem(bus);
  const scenes = createSceneManager();
  scenes.add(SCENE_IDS.demo, createDemoScene({
    bus, input, renderer, score, rules, particles, screenShake,
    config: DEMO_CONFIG,
    speed: tuning.speed,
    hud,
  }));
  scenes.change(SCENE_IDS.demo);

  const loop = createGameLoop({
    fixedStep: 1 / GAME_CONFIG.targetFps,
    update(deltaSeconds) {
      entities.update(deltaSeconds);
      scenes.update(deltaSeconds);
    },
    render(interpolation) {
      scenes.render(interpolation);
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
      input.dispose();
      resize.dispose();
      particles.dispose();
      screenShake.dispose();
      score.dispose();
      rules.dispose();
      audio.dispose();
      renderer.dispose();
      bus.clear();
    },
  };
}

if (typeof document !== "undefined") {
  const canvas = document.querySelector("#game");
  if (canvas) createGame(canvas, { hud: document.querySelector("#hud") });
}

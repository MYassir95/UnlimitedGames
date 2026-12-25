export const SCENE_IDS = Object.freeze({
  demo: "demo",
  menu: "menu",
  play: "play",
  pause: "pause",
  gameOver: "game-over",
  win: "win",
});

export const SCENE_TRANSITIONS = Object.freeze({
  [SCENE_IDS.menu]: Object.freeze([SCENE_IDS.play]),
  [SCENE_IDS.play]: Object.freeze([
    SCENE_IDS.pause,
    SCENE_IDS.gameOver,
    SCENE_IDS.win,
    SCENE_IDS.menu,
  ]),
  [SCENE_IDS.pause]: Object.freeze([
    SCENE_IDS.play,
    SCENE_IDS.gameOver,
    SCENE_IDS.menu,
  ]),
  [SCENE_IDS.gameOver]: Object.freeze([SCENE_IDS.play, SCENE_IDS.menu]),
  [SCENE_IDS.win]: Object.freeze([SCENE_IDS.play, SCENE_IDS.menu]),
});

export function canTransitionScene(from, to, transitions = SCENE_TRANSITIONS) {
  return Array.isArray(transitions[from]) && transitions[from].includes(to);
}

export function createSceneFlow(sceneManager, {
  initialScene = SCENE_IDS.menu,
  transitions = SCENE_TRANSITIONS,
} = {}) {
  if (!sceneManager || typeof sceneManager.change !== "function") {
    throw new TypeError("Scene flow requires a scene manager with change(name, context)");
  }
  if (!Object.hasOwn(transitions, initialScene)) {
    throw new RangeError(`Unknown initial scene "${initialScene}"`);
  }

  return Object.freeze({
    start(context) {
      if (sceneManager.activeName !== null) {
        throw new Error("Scene flow can only start before a scene is active");
      }
      sceneManager.change(initialScene, context);
      return initialScene;
    },
    transition(nextScene, context) {
      const currentScene = sceneManager.activeName;
      if (currentScene === null) throw new Error("Scene flow has not started");
      if (!canTransitionScene(currentScene, nextScene, transitions)) {
        throw new RangeError(`Scene transition "${currentScene}" -> "${nextScene}" is not allowed`);
      }
      sceneManager.change(nextScene, context);
      return nextScene;
    },
    canTransition(nextScene) {
      return canTransitionScene(sceneManager.activeName, nextScene, transitions);
    },
    get current() {
      return sceneManager.activeName;
    },
  });
}

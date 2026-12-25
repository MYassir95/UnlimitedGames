import { createAudioSystem } from "../../template/src/audio/index.js";
import { createEventBus } from "../../template/src/core/event-bus.js";
import { createRhythmGame, loadChart } from "../../template/src/genres/rhythm/index.js";

const chart = await loadChart(new URL("./chart.json", import.meta.url));
const bus = createEventBus();
const audio = createAudioSystem(bus);
const game = createRhythmGame({
  canvas: document.querySelector("canvas"),
  overlay: document.querySelector("#overlay"),
  chart,
  audio,
  bus,
});

window.addEventListener("pagehide", () => {
  game.dispose();
  audio.dispose();
}, { once: true });

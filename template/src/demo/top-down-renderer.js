import { createRenderer } from "../graphics2d/index.js";

export function createTopDownDemoRenderer(canvas, { maxDpr = 2 } = {}) {
  const canvasRenderer = createRenderer(canvas, undefined, { maxDpr });
  let worldBounds = null;

  return {
    resize(size) {
      return canvasRenderer.resize(size);
    },
    beginFrame(background) {
      return canvasRenderer.beginFrame(background);
    },
    setWorldBounds(bounds) {
      if (!bounds || ![bounds.x, bounds.z, bounds.width, bounds.depth].every(Number.isFinite)
        || bounds.width <= 0 || bounds.depth <= 0) {
        throw new TypeError("World bounds must have finite x/z coordinates and positive dimensions");
      }
      worldBounds = {
        x: bounds.x,
        z: bounds.z,
        width: bounds.width,
        depth: bounds.depth,
      };
    },
    drawBox(box, color) {
      if (!worldBounds) throw new Error("Set world bounds before drawing the demo");
      if (!box || ![box.x, box.z, box.width, box.depth].every(Number.isFinite)
        || box.width <= 0 || box.depth <= 0) {
        throw new TypeError("Demo boxes need finite x/z coordinates and positive dimensions");
      }
      const { width, height } = canvasRenderer.size;
      const padding = Math.min(24, Math.max(0, Math.min(width, height) * 0.08));
      const scale = Math.min(
        Math.max(0, width - padding * 2) / worldBounds.width,
        Math.max(0, height - padding * 2) / worldBounds.depth,
      );
      const left = (width - worldBounds.width * scale) / 2;
      const top = (height - worldBounds.depth * scale) / 2;
      canvasRenderer.drawRect(
        left + (box.x - box.width / 2 - worldBounds.x) * scale,
        top + (box.z - box.depth / 2 - worldBounds.z) * scale,
        box.width * scale,
        box.depth * scale,
        color,
      );
    },
    dispose() {
      canvasRenderer.dispose();
    },
    get size() {
      return canvasRenderer.size;
    },
    get ready() {
      return canvasRenderer.ready;
    },
  };
}

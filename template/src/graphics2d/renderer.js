import { drawSprite } from "./sprites.js";
import { drawTilemap } from "./tilemap.js";
import { drawUiPanel, drawUiButton, drawUiBar } from "./ui.js";
import { drawDarknessOverlay } from "./lighting.js";
import { drawRhythmTrack } from "./rhythm.js";

export function createRenderer(canvas, context = canvas?.getContext?.("2d"), { maxDpr = 2 } = {}) {
  if (!canvas || !context) throw new Error("Canvas 2D is unavailable");
  if (!Number.isFinite(maxDpr) || maxDpr <= 0) throw new RangeError("maxDpr must be positive and finite");

  let size = {
    width: canvas.clientWidth ?? canvas.width,
    height: canvas.clientHeight ?? canvas.height,
    dpr: globalThis.devicePixelRatio ?? 1,
  };
  let disposed = false;
  let frameActive = false;

  function assertActive() {
    if (disposed) throw new Error("Renderer has been disposed");
  }

  function endFrame() {
    if (!frameActive) return;
    context.restore();
    frameActive = false;
  }

  function withSavedState(draw) {
    assertActive();
    context.save();
    try {
      return draw();
    } finally {
      context.restore();
    }
  }

  const renderer = {
    resize(nextSize = {}) {
      assertActive();
      const width = nextSize.width ?? canvas.clientWidth ?? canvas.width;
      const height = nextSize.height ?? canvas.clientHeight ?? canvas.height;
      const requestedDpr = nextSize.dpr ?? globalThis.devicePixelRatio ?? 1;
      if (![width, height, requestedDpr].every(Number.isFinite) || width < 0 || height < 0 || requestedDpr <= 0) {
        throw new TypeError("Renderer size needs finite non-negative dimensions and a positive DPR");
      }
      const dpr = Math.min(requestedDpr, maxDpr);
      size = { width, height, dpr };
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      return { ...size };
    },
    beginFrame(background = null, camera = null) {
      assertActive();
      endFrame();
      context.save();
      frameActive = true;
      context.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
      context.clearRect(0, 0, size.width, size.height);
      if (background !== null) {
        context.fillStyle = background;
        context.fillRect(0, 0, size.width, size.height);
      }
      if (camera !== null) {
        if (typeof camera.apply !== "function") throw new TypeError("beginFrame camera must expose apply(context, width, height)");
        camera.apply(context, size.width, size.height);
      }
      return true;
    },
    endFrame,
    drawRect(x, y, width, height, color) {
      assertActive();
      if (![x, y, width, height].every(Number.isFinite) || width < 0 || height < 0) {
        throw new TypeError("drawRect requires finite coordinates and non-negative dimensions");
      }
      context.fillStyle = color;
      context.fillRect(x, y, width, height);
    },
    drawCircle(x, y, radius, color) {
      assertActive();
      if (![x, y, radius].every(Number.isFinite) || radius < 0) {
        throw new TypeError("drawCircle requires finite coordinates and a non-negative radius");
      }
      context.beginPath();
      context.arc(x, y, radius, 0, Math.PI * 2);
      context.fillStyle = color;
      context.fill();
    },
    drawLine(x1, y1, x2, y2, color, lineWidth = 1) {
      assertActive();
      if (![x1, y1, x2, y2, lineWidth].every(Number.isFinite) || lineWidth <= 0) {
        throw new TypeError("drawLine requires finite coordinates and a positive line width");
      }
      context.beginPath();
      context.moveTo(x1, y1);
      context.lineTo(x2, y2);
      context.strokeStyle = color;
      context.lineWidth = lineWidth;
      context.stroke();
    },
    drawText(text, x, y, options = {}) {
      assertActive();
      if (typeof text !== "string" || !Number.isFinite(x) || !Number.isFinite(y)) {
        throw new TypeError("drawText requires a string and finite coordinates");
      }
      const {
        font = "16px sans-serif",
        color = "#ffffff",
        align = "left",
        baseline = "alphabetic",
        maxWidth,
      } = options;
      context.font = font;
      context.fillStyle = color;
      context.textAlign = align;
      context.textBaseline = baseline;
      if (maxWidth === undefined) context.fillText(text, x, y);
      else context.fillText(text, x, y, maxWidth);
    },
    drawSprite(sprite, x, y, options) {
      return drawSprite(context, sprite, x, y, options);
    },
    drawTilemap(tilemap, options) {
      return drawTilemap(context, tilemap, options);
    },
    drawDarknessOverlay(options) {
      return drawDarknessOverlay(context, options);
    },
    drawUiPanel(options) {
      return drawUiPanel(context, options);
    },
    drawUiButton(options) {
      return drawUiButton(context, options);
    },
    drawUiBar(options) {
      return drawUiBar(context, options);
    },
    drawRhythmTrack(track, options) {
      return drawRhythmTrack(context, track, options);
    },
    drawOrdered(items, draw) {
      assertActive();
      if (!Array.isArray(items) || typeof draw !== "function") {
        throw new TypeError("drawOrdered requires an item array and draw callback");
      }
      const ordered = items.map((item, index) => ({ item, index }))
        .sort((a, b) => (a.item.layer ?? 0) - (b.item.layer ?? 0)
          || (a.item.y ?? 0) - (b.item.y ?? 0)
          || a.index - b.index);
      for (const { item } of ordered) draw(item, context);
    },
    withSavedState,
    dispose() {
      if (disposed) return;
      endFrame();
      disposed = true;
    },
    get size() {
      return { ...size };
    },
    get context() {
      return context;
    },
    get canvas() {
      return canvas;
    },
    get ready() {
      return !disposed;
    },
  };
  renderer.resize(size);
  return renderer;
}

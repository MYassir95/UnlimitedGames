export function observeCanvasResize(canvas, { onResize, maxDpr = 2 }) {
  const parent = canvas.parentElement ?? canvas;

  function resize() {
    const rect = parent.getBoundingClientRect();
    const width = Math.max(1, rect.width || canvas.clientWidth || 800);
    const height = Math.max(1, rect.height || width * 3 / 4);
    const dpr = Math.min(globalThis.devicePixelRatio || 1, maxDpr);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    onResize({ width, height, dpr });
  }

  const observer = typeof ResizeObserver === "undefined"
    ? null
    : new ResizeObserver(resize);
  observer?.observe(parent);
  globalThis.window?.addEventListener("resize", resize);
  resize();

  return {
    dispose() {
      observer?.disconnect();
      globalThis.window?.removeEventListener("resize", resize);
    },
  };
}

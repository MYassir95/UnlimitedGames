export function drawDarknessOverlay(context, {
  width = context?.canvas?.clientWidth ?? context?.canvas?.width,
  height = context?.canvas?.clientHeight ?? context?.canvas?.height,
  ambient = 0.2,
  color = "#020617",
  lights = [],
} = {}) {
  if (!context || typeof context.createRadialGradient !== "function"
      || ![width, height, ambient].every(Number.isFinite) || width < 0 || height < 0
      || ambient < 0 || ambient > 1 || !Array.isArray(lights)) {
    throw new TypeError("Darkness overlay needs a Canvas 2D context, valid dimensions/ambient, and light array");
  }
  context.save();
  try {
    context.globalCompositeOperation = "source-over";
    context.globalAlpha = 1 - ambient;
    context.fillStyle = color;
    context.fillRect(0, 0, width, height);
    context.globalCompositeOperation = "destination-out";
    for (const light of lights) {
      if (!light || ![light.x, light.y, light.radius].every(Number.isFinite) || light.radius <= 0
          || !Number.isFinite(light.intensity ?? 1) || (light.intensity ?? 1) < 0 || (light.intensity ?? 1) > 1) {
        throw new TypeError("Each light needs finite coordinates, a positive radius, and intensity from 0 to 1");
      }
      const gradient = context.createRadialGradient(light.x, light.y, 0, light.x, light.y, light.radius);
      gradient.addColorStop(0, "rgba(255,255,255,1)");
      gradient.addColorStop(1, "rgba(255,255,255,0)");
      context.globalAlpha = light.intensity ?? 1;
      context.fillStyle = gradient;
      context.beginPath();
      context.arc(light.x, light.y, light.radius, 0, Math.PI * 2);
      context.fill();
    }
  } finally {
    context.restore();
  }
}

function rectangle(value) {
  if (!value || ![value.x, value.y, value.width, value.height].every(Number.isFinite)
      || value.width < 0 || value.height < 0) {
    throw new TypeError("UI bounds need finite coordinates and non-negative dimensions");
  }
}

export function drawUiPanel(context, {
  x = 0,
  y = 0,
  width,
  height,
  fill = "rgba(15, 23, 42, 0.88)",
  border = "rgba(148, 163, 184, 0.45)",
  lineWidth = 1,
  radius = 10,
} = {}) {
  const bounds = { x, y, width, height };
  rectangle(bounds);
  if (!context || typeof context.beginPath !== "function" || !Number.isFinite(lineWidth) || lineWidth < 0
      || !Number.isFinite(radius) || radius < 0) {
    throw new TypeError("drawUiPanel requires a Canvas 2D context and valid line width/radius");
  }
  const corner = Math.min(radius, width / 2, height / 2);
  context.save();
  try {
    context.beginPath();
    context.moveTo(x + corner, y);
    context.arcTo(x + width, y, x + width, y + height, corner);
    context.arcTo(x + width, y + height, x, y + height, corner);
    context.arcTo(x, y + height, x, y, corner);
    context.arcTo(x, y, x + width, y, corner);
    context.closePath();
    context.fillStyle = fill;
    context.fill();
    if (border && lineWidth > 0) {
      context.strokeStyle = border;
      context.lineWidth = lineWidth;
      context.stroke();
    }
  } finally {
    context.restore();
  }
}

export function drawUiButton(context, {
  x,
  y,
  width,
  height,
  label,
  fill = "#2563eb",
  border = null,
  color = "#ffffff",
  font = "600 14px sans-serif",
  radius = 8,
  disabled = false,
} = {}) {
  rectangle({ x, y, width, height });
if (!context || typeof label !== "string" || !Number.isFinite(radius) || radius < 0) {
  throw new TypeError("drawUiButton needs a context, string label, and non-negative radius");
}
const corner = Math.min(radius, width / 2, height / 2);
  context.save();
  try {
    context.beginPath();
  context.moveTo(x + corner, y);
  context.arcTo(x + width, y, x + width, y + height, corner);
  context.arcTo(x + width, y + height, x, y + height, corner);
  context.arcTo(x, y + height, x, y, corner);
  context.arcTo(x, y, x + width, y, corner);
  context.closePath();
    context.fillStyle = disabled ? "rgba(100, 116, 139, 0.65)" : fill;
    context.fill();
    if (border) {
      context.strokeStyle = border;
      context.stroke();
    }
    context.font = font;
    context.fillStyle = color;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(label, x + width / 2, y + height / 2);
  } finally {
    context.restore();
  }
}

export function drawUiBar(context, {
  x,
  y,
  width,
  height,
  value,
  max = 1,
  fill = "#22c55e",
  background = "rgba(15, 23, 42, 0.8)",
  border = null,
} = {}) {
  rectangle({ x, y, width, height });
  if (!context || !Number.isFinite(value) || !Number.isFinite(max) || max <= 0) {
    throw new TypeError("drawUiBar needs a context, finite value, and positive maximum");
  }
  const ratio = Math.max(0, Math.min(1, value / max));
  context.save();
  try {
    context.fillStyle = background;
    context.fillRect(x, y, width, height);
    context.fillStyle = fill;
    context.fillRect(x, y, width * ratio, height);
    if (border) {
      context.strokeStyle = border;
      context.strokeRect(x, y, width, height);
    }
  } finally {
    context.restore();
  }
  return ratio;
}

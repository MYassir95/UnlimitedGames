export function colorToVector(color) {
  if (Array.isArray(color) && color.length === 3 && color.every((component) => Number.isFinite(component) && component >= 0 && component <= 1)) {
    return [...color];
  }
  if (typeof color !== "string" || !/^#[\da-f]{6}$/i.test(color)) {
    throw new TypeError(`Expected a six-digit hex color or normalized RGB triple, received "${color}"`);
  }
  return [
    Number.parseInt(color.slice(1, 3), 16) / 255,
    Number.parseInt(color.slice(3, 5), 16) / 255,
    Number.parseInt(color.slice(5, 7), 16) / 255,
  ];
}

export function createLitMaterial(color = "#ffffff") {
  colorToVector(color);
  return Object.freeze({ type: "lit", color });
}

export function createUnlitMaterial(color = "#ffffff") {
  colorToVector(color);
  return Object.freeze({ type: "unlit", color });
}

export function createOutlineMaterial(color = "#ffffff", { outlineColor = "#0f172a", outlineWidth = 0.04 } = {}) {
  colorToVector(color);
  colorToVector(outlineColor);
  if (!(outlineWidth > 0) || !Number.isFinite(outlineWidth)) throw new RangeError("Outline width must be positive");
  return Object.freeze({ type: "outline", color, outlineColor, outlineWidth });
}

export function createLighting({ ambient = 0.35, direction = [-0.4, 0.8, 0.35], color = "#ffffff" } = {}) {
  if (!(ambient >= 0 && ambient <= 1) || !Number.isFinite(ambient)) {
    throw new RangeError("Lighting ambient must be between 0 and 1");
  }
  if (!Array.isArray(direction) || direction.length !== 3
      || !direction.every(Number.isFinite) || Math.hypot(...direction) === 0) {
    throw new TypeError("Lighting direction must be a non-zero xyz vector");
  }
  colorToVector(color);
  return Object.freeze({ ambient, direction: Object.freeze([...direction]), color });
}

export const DEFAULT_LIGHTING = createLighting();

import { colorToVector } from "./materials.js";

export function createPalette(colors) {
  if (!Array.isArray(colors) || colors.length === 0) throw new TypeError("Palette must contain at least one color");
  const palette = colors.map((color) => {
    colorToVector(color);
    return color;
  });
  return Object.freeze({
    colors: Object.freeze(palette),
    get length() {
      return palette.length;
    },
    at(index) {
      if (!Number.isInteger(index)) throw new TypeError("Palette index must be an integer");
      return palette[(index % palette.length + palette.length) % palette.length];
    },
  });
}

function hashSeed(seed) {
  const source = String(seed);
  let hash = 2166136261;
  for (let index = 0; index < source.length; index += 1) {
    hash ^= source.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0 || 1;
}

function hueToHex(hue, saturation, lightness) {
  const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation;
  const segment = hue / 60;
  const second = chroma * (1 - Math.abs(segment % 2 - 1));
  const [red, green, blue] = segment < 1 ? [chroma, second, 0]
    : segment < 2 ? [second, chroma, 0]
      : segment < 3 ? [0, chroma, second]
        : segment < 4 ? [0, second, chroma]
          : segment < 5 ? [second, 0, chroma]
            : [chroma, 0, second];
  const match = lightness - chroma / 2;
  return `#${[red, green, blue].map((channel) => Math.round((channel + match) * 255).toString(16).padStart(2, "0")).join("")}`;
}

export function createProceduralPalette({
  seed = "unlimited-games",
  count = 6,
  baseHue = 210,
  saturation = 0.68,
  lightness = 0.56,
  hueSpread = 140,
} = {}) {
  if (!Number.isInteger(count) || count < 1 || count > 64
      || !Number.isFinite(baseHue) || !Number.isFinite(hueSpread)
      || !(saturation >= 0 && saturation <= 1) || !(lightness >= 0 && lightness <= 1)
      || !(hueSpread >= 0 && hueSpread <= 360)) {
    throw new RangeError("Procedural palette options are outside their supported ranges");
  }
  let state = hashSeed(seed);
  const random = () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 0x100000000;
  };
  const colors = Array.from({ length: count }, (_, index) => {
    const position = count === 1 ? 0.5 : index / (count - 1);
    const hue = ((baseHue + (position - 0.5) * hueSpread
      + (random() - 0.5) * hueSpread / count) % 360 + 360) % 360;
    const tone = Math.max(0, Math.min(1, lightness + (random() - 0.5) * 0.18));
    return hueToHex(hue, saturation, tone);
  });
  return createPalette(colors);
}

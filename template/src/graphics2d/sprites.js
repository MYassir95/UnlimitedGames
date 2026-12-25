function imageSize(image) {
  return {
    width: image?.naturalWidth || image?.videoWidth || image?.width,
    height: image?.naturalHeight || image?.videoHeight || image?.height,
  };
}

function validateImage(image) {
  const { width, height } = imageSize(image);
  if (!image || !Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    throw new TypeError("Sprite requires a loaded image or canvas with positive dimensions");
  }
  return { width, height };
}

export function createSprite(image, { source = null, width, height, anchorX = 0.5, anchorY = 0.5 } = {}) {
  const dimensions = validateImage(image);
  const rectangle = source ?? { x: 0, y: 0, width: dimensions.width, height: dimensions.height };
  if (!rectangle || ![rectangle.x, rectangle.y, rectangle.width, rectangle.height].every(Number.isFinite)
      || rectangle.x < 0 || rectangle.y < 0 || rectangle.width <= 0 || rectangle.height <= 0
      || rectangle.x + rectangle.width > dimensions.width || rectangle.y + rectangle.height > dimensions.height) {
    throw new RangeError("Sprite source rectangle must fit inside its image");
  }
  if (![anchorX, anchorY].every(Number.isFinite) || !Number.isFinite(width ?? rectangle.width)
      || !Number.isFinite(height ?? rectangle.height) || (width ?? rectangle.width) <= 0 || (height ?? rectangle.height) <= 0) {
    throw new TypeError("Sprite dimensions and anchors must be finite, with positive dimensions");
  }
  return Object.freeze({
    image,
    source: Object.freeze({ ...rectangle }),
    width: width ?? rectangle.width,
    height: height ?? rectangle.height,
    anchorX,
    anchorY,
  });
}

export function createSpritesheet(image, {
  frameWidth,
  frameHeight = frameWidth,
  columns,
  rows,
  margin = 0,
  spacing = 0,
} = {}) {
  const dimensions = validateImage(image);
  if (![frameWidth, frameHeight, margin, spacing].every(Number.isFinite)
      || frameWidth <= 0 || frameHeight <= 0 || margin < 0 || spacing < 0) {
    throw new RangeError("Spritesheet frame sizes must be positive and margin/spacing non-negative");
  }
  const availableWidth = dimensions.width - margin * 2 + spacing;
  const availableHeight = dimensions.height - margin * 2 + spacing;
  const columnCount = columns ?? Math.floor(availableWidth / (frameWidth + spacing));
  const rowCount = rows ?? Math.floor(availableHeight / (frameHeight + spacing));
  if (!Number.isInteger(columnCount) || columnCount <= 0 || !Number.isInteger(rowCount) || rowCount <= 0
      || margin + columnCount * frameWidth + (columnCount - 1) * spacing > dimensions.width
      || margin + rowCount * frameHeight + (rowCount - 1) * spacing > dimensions.height) {
    throw new RangeError("Spritesheet frame grid does not fit inside its image");
  }
  const sheet = {
    image,
    frameWidth,
    frameHeight,
    columns: columnCount,
    rows: rowCount,
    frameCount: columnCount * rowCount,
    frame(index) {
      if (!Number.isInteger(index) || index < 0 || index >= sheet.frameCount) {
        throw new RangeError("Spritesheet frame index is out of range");
      }
      const column = index % columnCount;
      const row = Math.floor(index / columnCount);
      return createSprite(image, {
        source: {
          x: margin + column * (frameWidth + spacing),
          y: margin + row * (frameHeight + spacing),
          width: frameWidth,
          height: frameHeight,
        },
      });
    },
  };
  return Object.freeze(sheet);
}

export function createAnimation(spritesheet, {
  frames = null,
  framesPerSecond = 8,
  loop = true,
} = {}) {
  if (!spritesheet || typeof spritesheet.frame !== "function" || !Number.isFinite(spritesheet.frameCount)) {
    throw new TypeError("Animation requires a spritesheet");
  }
  const sequence = frames ?? Array.from({ length: spritesheet.frameCount }, (_, index) => index);
  if (!Array.isArray(sequence) || sequence.length === 0
      || sequence.some((index) => !Number.isInteger(index) || index < 0 || index >= spritesheet.frameCount)) {
    throw new RangeError("Animation frames must be valid, non-empty spritesheet indices");
  }
  if (!Number.isFinite(framesPerSecond) || framesPerSecond <= 0 || typeof loop !== "boolean") {
    throw new RangeError("Animation speed must be positive and loop must be boolean");
  }
  return {
    spritesheet,
    frames: [...sequence],
    framesPerSecond,
    loop,
    elapsed: 0,
    frameIndex: 0,
    done: false,
    get sprite() {
      return spritesheet.frame(sequence[this.frameIndex]);
    },
  };
}

export function updateAnimation(animation, deltaSeconds) {
  if (!animation || !Array.isArray(animation.frames) || !Number.isFinite(deltaSeconds) || deltaSeconds < 0) {
    throw new TypeError("updateAnimation requires an animation and finite non-negative delta");
  }
  if (animation.done) return animation.sprite;
  animation.elapsed += deltaSeconds;
  const next = Math.floor(animation.elapsed * animation.framesPerSecond);
  if (animation.loop) {
    animation.frameIndex = next % animation.frames.length;
  } else if (next >= animation.frames.length) {
    animation.frameIndex = animation.frames.length - 1;
    animation.done = true;
  } else {
    animation.frameIndex = next;
  }
  return animation.sprite;
}

function makeCanvas(width, height) {
  if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(width, height);
  if (typeof document !== "undefined" && typeof document.createElement === "function") {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    return canvas;
  }
  throw new Error("Procedural sprite generation requires OffscreenCanvas or a document canvas");
}

export function createPlaceholderSprite({
  width = 32,
  height = 32,
  seed = 1,
  palette = ["#e879f9", "#60a5fa", "#facc15", "#1f2937"],
} = {}) {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 8 || height < 8
      || !Number.isFinite(seed) || !Array.isArray(palette) || palette.length < 2
      || palette.some((color) => typeof color !== "string")) {
    throw new TypeError("Placeholder art needs integer dimensions >= 8, a finite seed, and at least two colors");
  }
  const canvas = makeCanvas(width, height);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas 2D is unavailable for procedural sprite generation");
  let state = (Math.floor(seed) >>> 0) || 1;
  const random = () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
  const unit = Math.max(2, Math.floor(Math.min(width, height) / 8));
  const centerX = Math.floor(width / 2);
  context.clearRect(0, 0, width, height);
  context.fillStyle = palette[palette.length - 1];
  context.fillRect(centerX - unit * 2, height - unit * 2, unit * 4, unit);
  context.fillStyle = palette[0];
  context.fillRect(centerX - unit * 2, unit * 2, unit * 4, unit * 4);
  context.fillRect(centerX - unit, unit, unit * 2, unit);
  context.fillStyle = palette[1];
  context.fillRect(centerX - unit * 2, unit * 3, unit, unit);
  context.fillRect(centerX + unit, unit * 3, unit, unit);
  context.fillStyle = palette[2];
  context.fillRect(centerX - unit, unit * 3, unit, unit);
  context.fillRect(centerX + unit, unit * 3, unit, unit);
  context.fillStyle = palette[1 + Math.floor(random() * (palette.length - 1))];
  context.fillRect(centerX - unit * 2, height - unit * 3, unit, unit);
  context.fillRect(centerX + unit, height - unit * 3, unit, unit);
  return createSprite(canvas);
}

export function drawSprite(context, sprite, x, y, options = {}) {
  if (!context || typeof context.drawImage !== "function") throw new TypeError("drawSprite requires a Canvas 2D context");
  const descriptor = sprite?.image ? sprite : createSprite(sprite);
  if (![x, y].every(Number.isFinite)) throw new TypeError("Sprite position must be finite");
  const width = options.width ?? descriptor.width;
  const height = options.height ?? descriptor.height;
  const anchorX = options.anchorX ?? descriptor.anchorX;
  const anchorY = options.anchorY ?? descriptor.anchorY;
  const rotation = options.rotation ?? 0;
  const alpha = options.alpha ?? 1;
  if (![width, height, anchorX, anchorY, rotation, alpha].every(Number.isFinite) || width <= 0 || height <= 0
      || alpha < 0 || alpha > 1) {
    throw new TypeError("Sprite draw options must be finite, dimensions positive, and alpha between 0 and 1");
  }
  context.save();
  try {
    context.translate(x, y);
    if (rotation) context.rotate(rotation);
    context.scale(options.flipX ? -1 : 1, options.flipY ? -1 : 1);
    context.globalAlpha *= alpha;
    const source = descriptor.source;
    context.drawImage(
      descriptor.image,
      source.x, source.y, source.width, source.height,
      -width * anchorX, -height * anchorY, width, height,
    );
  } finally {
    context.restore();
  }
}

function point(value, name) {
  if (!value || !Number.isFinite(value.x) || !Number.isFinite(value.y)) {
    throw new TypeError(`${name} must contain finite x and y values`);
  }
  return { x: value.x, y: value.y };
}

function normalizeBounds(bounds) {
  if (bounds === null) return null;
  if (!bounds || ![bounds.x, bounds.y, bounds.width, bounds.height].every(Number.isFinite)
      || bounds.width < 0 || bounds.height < 0) {
    throw new TypeError("Camera bounds must contain finite coordinates and non-negative dimensions");
  }
  return { x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height };
}

function clampTarget(target, bounds, viewport, zoom) {
  if (!bounds) return target;
  const halfWidth = viewport.width / (2 * zoom);
  const halfHeight = viewport.height / (2 * zoom);
  const minX = bounds.x + halfWidth;
  const maxX = bounds.x + bounds.width - halfWidth;
  const minY = bounds.y + halfHeight;
  const maxY = bounds.y + bounds.height - halfHeight;
  return {
    x: minX > maxX ? bounds.x + bounds.width / 2 : Math.max(minX, Math.min(maxX, target.x)),
    y: minY > maxY ? bounds.y + bounds.height / 2 : Math.max(minY, Math.min(maxY, target.y)),
  };
}

export function createCamera({
  x = 0,
  y = 0,
  zoom = 1,
  smoothing = 0,
  bounds = null,
  shakeOffset = null,
} = {}) {
  if (![x, y, zoom, smoothing].every(Number.isFinite) || zoom <= 0 || smoothing < 0) {
    throw new RangeError("Camera position must be finite, zoom positive, and smoothing non-negative");
  }
  if (shakeOffset !== null && typeof shakeOffset !== "function") {
    throw new TypeError("Camera shakeOffset must be a function or null");
  }
  let target = { x, y };
  let desired = { ...target };
  let cameraBounds = normalizeBounds(bounds);
  let shakeHook = shakeOffset;
  let elapsed = 0;
  let currentViewport = { width: 0, height: 0 };

  function currentTarget(viewport = currentViewport) {
    return clampTarget(target, cameraBounds, viewport, zoom);
  }

  return {
    follow(position) {
      desired = point(position, "Camera target");
    },
    followImmediately(position) {
      desired = point(position, "Camera target");
      target = { ...desired };
      target = currentTarget();
    },
    setTarget(position) {
      desired = point(position, "Camera target");
      target = currentTarget();
    },
    setBounds(nextBounds) {
      cameraBounds = normalizeBounds(nextBounds);
      target = currentTarget();
    },
    setShakeOffset(hook) {
      if (hook !== null && typeof hook !== "function") throw new TypeError("Camera shake hook must be a function or null");
      shakeHook = hook;
    },
    update(deltaSeconds, viewport = currentViewport) {
      if (!Number.isFinite(deltaSeconds) || deltaSeconds < 0) {
        throw new RangeError("Camera delta must be a finite non-negative number");
      }
      if (!viewport || !Number.isFinite(viewport.width) || !Number.isFinite(viewport.height)
          || viewport.width < 0 || viewport.height < 0) {
        throw new TypeError("Camera viewport must have finite non-negative dimensions");
      }
      currentViewport = { width: viewport.width, height: viewport.height };
      const amount = smoothing === 0 ? 1 : 1 - Math.exp(-smoothing * deltaSeconds);
      target = currentTarget({
        width: viewport.width,
        height: viewport.height,
      });
      target = {
        x: target.x + (desired.x - target.x) * amount,
        y: target.y + (desired.y - target.y) * amount,
      };
      target = currentTarget(viewport);
      elapsed += deltaSeconds;
    },
    apply(context, width, height) {
      if (!context || typeof context.translate !== "function" || typeof context.scale !== "function") {
        throw new TypeError("Camera.apply requires a Canvas 2D context");
      }
      if (![width, height].every((value) => Number.isFinite(value) && value >= 0)) {
        throw new TypeError("Camera viewport dimensions must be finite and non-negative");
      }
      currentViewport = { width, height };
      target = currentTarget(currentViewport);
      const shake = shakeHook?.({ elapsed, target: { ...target }, width, height }) ?? { x: 0, y: 0 };
      const offset = point(shake, "Camera shake offset");
      context.translate(width / 2 + offset.x, height / 2 + offset.y);
      context.scale(zoom, zoom);
      context.translate(-target.x, -target.y);
    },
    worldToScreen(position, width, height) {
      const world = point(position, "World position");
      const center = currentTarget({ width, height });
      const shake = shakeHook?.({ elapsed, target: { ...center }, width, height }) ?? { x: 0, y: 0 };
      const offset = point(shake, "Camera shake offset");
      return {
        x: (world.x - center.x) * zoom + width / 2 + offset.x,
        y: (world.y - center.y) * zoom + height / 2 + offset.y,
      };
    },
    get target() {
      return { ...target };
    },
    get desiredTarget() {
      return { ...desired };
    },
    get zoom() {
      return zoom;
    },
    set zoom(value) {
      if (!Number.isFinite(value) || value <= 0) throw new RangeError("Camera zoom must be positive and finite");
      zoom = value;
      target = currentTarget();
    },
    get bounds() {
      return cameraBounds ? { ...cameraBounds } : null;
    },
  };
}

export function projectIsometric(x, y, tileWidth, tileHeight = tileWidth / 2) {
  if (![x, y, tileWidth, tileHeight].every(Number.isFinite) || tileWidth <= 0 || tileHeight <= 0) {
    throw new RangeError("Isometric coordinates must be finite and tile dimensions positive");
  }
  return {
    x: (x - y) * tileWidth / 2,
    y: (x + y) * tileHeight / 2,
  };
}

const COLOR_PATTERN = /^#[\da-f]{6}$/i;

export const EASING = Object.freeze({
  linear: (progress) => progress,
  easeInQuad: (progress) => progress * progress,
  easeOutQuad: (progress) => progress * (2 - progress),
  easeInOutQuad: (progress) => (progress < 0.5
    ? 2 * progress * progress
    : 1 - ((-2 * progress + 2) ** 2) / 2),
  easeInCubic: (progress) => progress ** 3,
  easeOutCubic: (progress) => 1 - ((1 - progress) ** 3),
  easeInOutCubic: (progress) => (progress < 0.5
    ? 4 * progress ** 3
    : 1 - ((-2 * progress + 2) ** 3) / 2),
});

const CSS_EASING = Object.freeze({
  linear: "linear",
  easeInQuad: "ease-in",
  easeOutQuad: "ease-out",
  easeInOutQuad: "ease-in-out",
  easeInCubic: "ease-in",
  easeOutCubic: "ease-out",
  easeInOutCubic: "ease-in-out",
});

export const PARTICLE_PRESETS = Object.freeze({
  burst: Object.freeze({
    count: 18, minSpeed: 1.5, maxSpeed: 4.5, minVertical: 1, maxVertical: 3,
    minLife: 0.45, maxLife: 0.85, gravity: 9, size: 0.08, color: "#fbbf24",
  }),
  trail: Object.freeze({
    count: 3, minSpeed: 0.2, maxSpeed: 0.8, minVertical: -0.1, maxVertical: 0.5,
    minLife: 0.18, maxLife: 0.35, gravity: 0.5, size: 0.035, color: "#93c5fd",
  }),
  explosion: Object.freeze({
    count: 36, minSpeed: 2.5, maxSpeed: 7, minVertical: -1, maxVertical: 1,
    minLife: 0.5, maxLife: 1.1, gravity: 3, size: 0.11, color: "#fb7185",
    spherical: true,
  }),
  pickupSparkle: Object.freeze({
    count: 10, minSpeed: 0.3, maxSpeed: 1.2, minVertical: 1.1, maxVertical: 2.3,
    minLife: 0.45, maxLife: 0.8, gravity: 1, size: 0.045, color: "#fde68a",
  }),
});

function assertDelta(deltaSeconds, name) {
  if (!Number.isFinite(deltaSeconds) || deltaSeconds < 0) {
    throw new RangeError(`${name} delta must be non-negative`);
  }
}

function validateColor(color) {
  if (typeof color !== "string" || !COLOR_PATTERN.test(color)) {
    throw new TypeError(`Expected a six-digit hex color, received "${color}"`);
  }
  return color;
}

function validatePoint(payload, eventName) {
  if (!payload || !Number.isFinite(payload.x) || !Number.isFinite(payload.y)) {
    throw new TypeError(`${eventName} requires finite x and y coordinates`);
  }
  const z = payload.z ?? 0;
  if (!Number.isFinite(z)) throw new TypeError(`${eventName} z must be finite`);
  return { x: payload.x, y: payload.y, z };
}

function randomValue(random) {
  const value = random();
  if (!Number.isFinite(value) || value < 0 || value > 1) {
    throw new RangeError("Random source must return a value between 0 and 1");
  }
  return value;
}

function resolveEase(ease = "linear") {
  if (typeof ease === "string") {
    if (!Object.hasOwn(EASING, ease)) throw new RangeError(`Unknown easing "${ease}"`);
    return { name: ease, fn: EASING[ease] };
  }
  if (typeof ease !== "function") throw new TypeError("Tween easing must be a function or easing name");
  return { name: null, fn: ease };
}

function validateDuration(duration) {
  if (!Number.isFinite(duration) || duration <= 0) {
    throw new RangeError("Effect duration must be positive");
  }
}

function validateOpacity(opacity, name) {
  if (!Number.isFinite(opacity) || opacity < 0 || opacity > 1) {
    throw new RangeError(`${name} must be between 0 and 1`);
  }
  return opacity;
}

function readEffect(payload, mode, currentOpacity, requireNamedEase = false) {
  if (!payload || typeof payload !== "object") throw new TypeError(`${mode} requires an event payload`);
  const duration = payload.duration;
  validateDuration(duration);
  const color = validateColor(payload.color ?? "#ffffff");
  const ease = resolveEase(payload.ease ?? "easeOutQuad");
  if (requireNamedEase && ease.name === null) {
    throw new TypeError("DOM overlays require a named easing from EASING");
  }

  if (mode === "flash") {
    return {
      color,
      from: validateOpacity(payload.opacity ?? 1, "Flash opacity"),
      to: 0,
      duration,
      ease,
    };
  }
  return {
    color,
    from: validateOpacity(payload.from ?? currentOpacity, "Fade start opacity"),
    to: validateOpacity(payload.to ?? 1, "Fade target opacity"),
    duration,
    ease,
  };
}

export function createParticleSystem(bus, {
  count = 18,
  capacity = Math.max(1, count * 16),
  random = Math.random,
} = {}) {
  if (!Number.isSafeInteger(count) || count < 0) throw new RangeError("Particle count must be a non-negative integer");
  if (!Number.isSafeInteger(capacity) || capacity < 1) throw new RangeError("Particle capacity must be a positive integer");
  if (typeof random !== "function") throw new TypeError("Random source must be a function");

  const pool = Array.from({ length: capacity }, () => ({
    x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0,
    gravity: 0, size: 0, color: "#ffffff",
    box: { x: 0, y: 0, z: 0, width: 0, height: 0, depth: 0 },
  }));
  const active = new Int32Array(capacity);
  const free = new Int32Array(capacity);
  for (let index = 0; index < capacity; index += 1) free[index] = capacity - index - 1;
  let activeCount = 0;
  let freeCount = capacity;
  let droppedCount = 0;

  function emit(presetName, payload, defaultCount) {
    const preset = PARTICLE_PRESETS[presetName];
    if (!preset) throw new RangeError(`Unknown particle preset "${presetName}"`);
    const point = validatePoint(payload, "vfx:emit");
    const color = validateColor(payload.color ?? preset.color);
    const particleCount = payload.count ?? defaultCount ?? preset.count;
    if (!Number.isSafeInteger(particleCount) || particleCount < 0) {
      throw new RangeError("Particle emission count must be a non-negative integer");
    }
    let directionX = 0;
    let directionY = 0;
    let directionZ = 0;
    if (presetName === "trail" && payload.direction !== undefined) {
      const direction = payload.direction;
      if (!direction || !Number.isFinite(direction.x) || !Number.isFinite(direction.y)
        || !Number.isFinite(direction.z)) {
        throw new TypeError("Trail direction requires finite x, y, and z components");
      }
      const directionLength = Math.hypot(direction.x, direction.y, direction.z);
      if (directionLength === 0) throw new RangeError("Trail direction must not be zero");
      directionX = direction.x / directionLength;
      directionY = direction.y / directionLength;
      directionZ = direction.z / directionLength;
    }

    for (let index = 0; index < particleCount; index += 1) {
      if (freeCount === 0) {
        droppedCount += particleCount - index;
        break;
      }
      const particle = pool[free[--freeCount]];
      const angle = randomValue(random) * Math.PI * 2;
      const speed = preset.minSpeed + randomValue(random) * (preset.maxSpeed - preset.minSpeed);
      let vertical;
      if (preset.spherical) {
        vertical = preset.minVertical + randomValue(random) * (preset.maxVertical - preset.minVertical);
        const horizontal = Math.sqrt(Math.max(0, 1 - vertical * vertical));
        particle.vx = Math.cos(angle) * speed * horizontal;
        particle.vz = Math.sin(angle) * speed * horizontal;
        particle.vy = vertical * speed;
      } else if (presetName === "trail" && payload.direction !== undefined) {
        vertical = preset.minVertical + randomValue(random) * (preset.maxVertical - preset.minVertical);
        particle.vx = -directionX * speed + Math.cos(angle) * speed * 0.25;
        particle.vy = -directionY * speed + vertical;
        particle.vz = -directionZ * speed + Math.sin(angle) * speed * 0.25;
      } else {
        particle.vx = Math.cos(angle) * speed;
        particle.vz = Math.sin(angle) * speed;
        vertical = preset.minVertical + randomValue(random) * (preset.maxVertical - preset.minVertical);
        particle.vy = vertical;
      }

      particle.x = point.x;
      particle.y = point.y;
      particle.z = point.z;
      if (presetName === "trail" && payload.direction !== undefined) {
        const tail = randomValue(random) * 0.12;
        particle.x -= directionX * tail;
        particle.y -= directionY * tail;
        particle.z -= directionZ * tail;
      }
      particle.life = preset.minLife + randomValue(random) * (preset.maxLife - preset.minLife);
      particle.maxLife = particle.life;
      particle.gravity = preset.gravity;
      particle.size = preset.size;
      particle.color = color;
      active[activeCount++] = free[freeCount];
    }
  }

  const unsubscribeCollision = bus.on("game:collision", (payload) => emit("burst", payload, count));
  const unsubscribeEmit = bus.on("vfx:emit", (payload) => {
    if (!payload || typeof payload.preset !== "string") {
      throw new TypeError('vfx:emit requires a "preset" name');
    }
    emit(payload.preset, payload, payload.count);
  });

  return {
    update(deltaSeconds) {
      assertDelta(deltaSeconds, "Particle system");
      let activeIndex = 0;
      while (activeIndex < activeCount) {
        const poolIndex = active[activeIndex];
        const particle = pool[poolIndex];
        particle.x += particle.vx * deltaSeconds;
        particle.y += particle.vy * deltaSeconds;
        particle.z += particle.vz * deltaSeconds;
        particle.vy -= particle.gravity * deltaSeconds;
        particle.life -= deltaSeconds;
        if (particle.life <= 0) {
          active[activeIndex] = active[--activeCount];
          free[freeCount++] = poolIndex;
        } else {
          activeIndex += 1;
        }
      }
    },
    render(renderer) {
      if (!renderer || typeof renderer.drawBox !== "function") {
        throw new TypeError("Particle renderer must provide drawBox(box, color)");
      }
      for (let index = 0; index < activeCount; index += 1) {
        const particle = pool[active[index]];
        const size = particle.size * particle.life / particle.maxLife;
        particle.box.x = particle.x;
        particle.box.y = particle.y;
        particle.box.z = particle.z;
        particle.box.width = size;
        particle.box.height = size;
        particle.box.depth = size;
        renderer.drawBox(particle.box, particle.color);
      }
    },
    dispose() {
      unsubscribeCollision();
      unsubscribeEmit();
      activeCount = 0;
      freeCount = capacity;
    },
    get size() {
      return activeCount;
    },
    get capacity() {
      return capacity;
    },
    get droppedCount() {
      return droppedCount;
    },
  };
}

export function createTween({
  from = 0,
  to = 1,
  duration,
  ease = "linear",
} = {}) {
  if (!Number.isFinite(from) || !Number.isFinite(to)) throw new TypeError("Tween endpoints must be finite numbers");
  validateDuration(duration);
  const easing = resolveEase(ease);
  let elapsed = 0;
  let value = from;

  return {
    update(deltaSeconds) {
      assertDelta(deltaSeconds, "Tween");
      elapsed = Math.min(duration, elapsed + deltaSeconds);
      if (elapsed >= duration) {
        value = to;
      } else {
        const progress = easing.fn(elapsed / duration);
        if (!Number.isFinite(progress)) throw new RangeError("Tween easing must return a finite number");
        value = from + (to - from) * progress;
      }
      return value;
    },
    get value() {
      return value;
    },
    get done() {
      return elapsed >= duration;
    },
    get progress() {
      return elapsed / duration;
    },
  };
}

export function createTweenSystem(bus) {
  const tweens = new Map();
  const unsubscribe = bus.on("vfx:tween", (payload) => {
    if (!payload || typeof payload.id !== "string" || payload.id.length === 0) {
      throw new TypeError('vfx:tween requires a non-empty string "id"');
    }
    tweens.set(payload.id, { tween: createTween(payload), notified: false });
  });

  return {
    update(deltaSeconds) {
      assertDelta(deltaSeconds, "Tween system");
      const initialSize = tweens.size;
      let processed = 0;
      for (const [id, record] of tweens) {
        if (processed++ >= initialSize) break;
        record.tween.update(deltaSeconds);
        if (record.tween.done && !record.notified) {
          record.notified = true;
          bus.emit("vfx:tween:complete", { id, value: record.tween.value });
        }
      }
    },
    get(id) {
      return tweens.get(id)?.tween;
    },
    dispose() {
      unsubscribe();
      tweens.clear();
    },
    get size() {
      return tweens.size;
    },
  };
}

export function createScreenShake(bus, { random = Math.random } = {}) {
  if (typeof random !== "function") throw new TypeError("Random source must be a function");
  let duration = 0;
  let remaining = 0;
  let peakTrauma = 0;
  const offset = { x: 0, y: 0, z: 0 };
  const unsubscribe = bus.on("vfx:shake", (payload) => {
    if (!payload || !Number.isFinite(payload.magnitude) || payload.magnitude < 0
      || !Number.isFinite(payload.duration) || payload.duration <= 0) {
      throw new RangeError("Screen shake magnitude must be non-negative and duration must be positive");
    }
    const currentStrength = duration > 0 && remaining > 0
      ? peakTrauma * peakTrauma * (remaining / duration)
      : 0;
    remaining = Math.max(remaining, payload.duration);
    duration = remaining;
    peakTrauma = Math.sqrt(Math.min(1, currentStrength + payload.magnitude));
  });

  return {
    update(deltaSeconds) {
      assertDelta(deltaSeconds, "Screen shake");
      remaining = Math.max(0, remaining - deltaSeconds);
      if (remaining === 0) peakTrauma = 0;
      const decay = duration > 0 ? remaining / duration : 0;
      const strength = peakTrauma * peakTrauma * decay;
      offset.x = (randomValue(random) * 2 - 1) * strength;
      offset.y = (randomValue(random) * 2 - 1) * strength;
      offset.z = (randomValue(random) * 2 - 1) * strength;
    },
    get offset() {
      return offset;
    },
    get trauma() {
      return peakTrauma * Math.sqrt(duration > 0 ? remaining / duration : 0);
    },
    dispose() {
      unsubscribe();
    },
  };
}

export function createFlashFadeSystem(bus) {
  const state = { color: "#ffffff", opacity: 0, active: false, mode: null };
  let tween = null;
  const start = (mode, payload) => {
    const effect = readEffect(payload, mode, state.opacity);
    tween = createTween({
      from: effect.from,
      to: effect.to,
      duration: effect.duration,
      ease: effect.ease.fn,
    });
    state.color = effect.color;
    state.opacity = effect.from;
    state.active = true;
    state.mode = mode;
  };
  const unsubscribeFlash = bus.on("vfx:flash", (payload) => start("flash", payload));
  const unsubscribeFade = bus.on("vfx:fade", (payload) => start("fade", payload));

  return {
    update(deltaSeconds) {
      assertDelta(deltaSeconds, "Flash/fade system");
      if (!tween || !state.active) return;
      state.opacity = tween.update(deltaSeconds);
      if (tween.done) state.active = false;
    },
    get state() {
      return state;
    },
    dispose() {
      unsubscribeFlash();
      unsubscribeFade();
      tween = null;
      state.active = false;
    },
  };
}

export function createDomOverlay(bus, { element } = {}) {
  if (!element?.style || typeof element.getBoundingClientRect !== "function") {
    throw new TypeError("DOM overlay requires an attached element with a style and layout interface");
  }
  const style = element.style;
  const originalStyles = {
    position: style.position,
    inset: style.inset,
    pointerEvents: style.pointerEvents,
    zIndex: style.zIndex,
    opacity: style.opacity,
    backgroundColor: style.backgroundColor,
    transition: style.transition,
  };
  style.position = "fixed";
  style.inset = "0";
  style.pointerEvents = "none";
  style.zIndex = "2147483647";
  style.opacity = "0";
  style.backgroundColor = "#ffffff";
  style.transition = "opacity 0s linear";
  let currentOpacity = 0;

  function applyEffect(mode, payload) {
    const effect = readEffect(payload, mode, currentOpacity, true);
    style.transition = "none";
    style.backgroundColor = effect.color;
    style.opacity = String(effect.from);
    element.getBoundingClientRect();
    style.transition = `opacity ${effect.duration}s ${CSS_EASING[effect.ease.name]}`;
    style.opacity = String(effect.to);
    currentOpacity = effect.to;
  }

  const unsubscribeFlash = bus.on("vfx:flash", (payload) => applyEffect("flash", payload));
  const unsubscribeFade = bus.on("vfx:fade", (payload) => applyEffect("fade", payload));
  return {
    dispose() {
      unsubscribeFlash();
      unsubscribeFade();
      for (const [property, value] of Object.entries(originalStyles)) style[property] = value;
    },
  };
}

export { createSoftBatch, createSoftParticles, createSweepTrail, defineSoftStyle, SOFT_FORMS } from "./soft.js";

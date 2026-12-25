export function createParticleSystem(bus, { count = 18, random = Math.random } = {}) {
  const particles = [];
  const unsubscribe = bus.on("game:collision", ({ x, y, z = 0, color = "#fbbf24" }) => {
    for (let index = 0; index < count; index += 1) {
      const angle = random() * Math.PI * 2;
      const speed = 1.5 + random() * 3;
      particles.push({
        x, y, z,
        vx: Math.cos(angle) * speed,
        vy: 1 + random() * 2,
        vz: Math.sin(angle) * speed,
        life: 0.45 + random() * 0.4,
        maxLife: 0.85,
        color,
      });
    }
  });

  return {
    update(deltaSeconds) {
      for (const particle of particles) {
        particle.x += particle.vx * deltaSeconds;
        particle.y += particle.vy * deltaSeconds;
        particle.z += particle.vz * deltaSeconds;
        particle.life -= deltaSeconds;
        particle.vy -= 9 * deltaSeconds;
      }
      for (let index = particles.length - 1; index >= 0; index -= 1) {
        if (particles[index].life <= 0) particles.splice(index, 1);
      }
    },
    render(renderer) {
      for (const particle of particles) {
        const size = 0.04 + Math.max(0, particle.life / particle.maxLife) * 0.08;
        renderer.drawBox({ x: particle.x, y: particle.y, z: particle.z, width: size, height: size, depth: size }, particle.color);
      }
    },
    dispose() {
      unsubscribe();
      particles.length = 0;
    },
    get size() {
      return particles.length;
    },
  };
}

export function createTween({ from = 0, to = 1, duration, ease = (progress) => progress }) {
  if (!Number.isFinite(duration) || duration <= 0) throw new RangeError("Tween duration must be positive");
  if (typeof ease !== "function") throw new TypeError("Tween easing must be a function");
  let elapsed = 0;
  let value = from;

  return {
    update(deltaSeconds) {
      if (!Number.isFinite(deltaSeconds) || deltaSeconds < 0) throw new RangeError("Tween delta must be non-negative");
      elapsed = Math.min(duration, elapsed + deltaSeconds);
      value = from + (to - from) * ease(elapsed / duration);
      return value;
    },
    get value() {
      return value;
    },
    get done() {
      return elapsed >= duration;
    },
  };
}

export function createScreenShake(bus, { random = Math.random } = {}) {
  let duration = 0;
  let remaining = 0;
  let magnitude = 0;
  let offset = { x: 0, y: 0, z: 0 };
  const unsubscribe = bus.on("vfx:shake", ({ magnitude: nextMagnitude, duration: nextDuration }) => {
    if (!Number.isFinite(nextMagnitude) || nextMagnitude < 0
      || !Number.isFinite(nextDuration) || nextDuration <= 0) {
      throw new RangeError("Screen shake magnitude must be non-negative and duration must be positive");
    }
    magnitude = nextMagnitude;
    duration = nextDuration;
    remaining = nextDuration;
  });

  return {
    update(deltaSeconds) {
      if (!Number.isFinite(deltaSeconds) || deltaSeconds < 0) throw new RangeError("Screen shake delta must be non-negative");
      remaining = Math.max(0, remaining - deltaSeconds);
      const strength = duration ? magnitude * (remaining / duration) : 0;
      offset = {
        x: (random() * 2 - 1) * strength,
        y: (random() * 2 - 1) * strength,
        z: (random() * 2 - 1) * strength,
      };
    },
    get offset() {
      return offset;
    },
    dispose: unsubscribe,
  };
}

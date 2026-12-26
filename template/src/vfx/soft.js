const FLOATS_PER_VERTEX = 9;
const FLOATS_PER_QUAD = FLOATS_PER_VERTEX * 4;
const CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]];

const VERTEX_SOURCE = `
attribute vec3 aPosition;
attribute vec2 aShape;
attribute vec4 aColor;
uniform mat4 uViewProjection;
varying vec2 vShape;
varying vec4 vColor;
void main() {
  vShape = aShape;
  vColor = aColor;
  gl_Position = uViewProjection * vec4(aPosition, 1.0);
}
`;

const FRAGMENT_SOURCE = `
precision mediump float;
varying vec2 vShape;
varying vec4 vColor;
void main() {
  float falloff = max(0.0, 1.0 - dot(vShape, vShape));
  gl_FragColor = vColor * falloff * falloff;
}
`;

const colors = new Map();

function rgb(color) {
  let value = colors.get(color);
  if (!value) {
    if (typeof color !== "string" || !/^#[\da-f]{6}$/i.test(color)) {
      throw new TypeError(`Expected a six-digit hex color, received "${color}"`);
    }
    value = [1, 3, 5].map((start) => Number.parseInt(color.slice(start, start + 2), 16) / 255);
    colors.set(color, value);
  }
  return value;
}

function createProgram(gl) {
  const program = gl.createProgram();
  const shaders = [[gl.VERTEX_SHADER, VERTEX_SOURCE], [gl.FRAGMENT_SHADER, FRAGMENT_SOURCE]].map(([type, source]) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    return shader;
  });
  gl.linkProgram(program);
  const linked = gl.getProgramParameter(program, gl.LINK_STATUS);
  const log = linked ? "" : gl.getProgramInfoLog(program) || shaders.map((shader) => gl.getShaderInfoLog(shader)).join("\n");
  for (const shader of shaders) gl.deleteShader(shader);
  if (!linked) {
    gl.deleteProgram(program);
    throw new Error(`Soft effect program failed: ${log || "unknown error"}`);
  }
  return program;
}

export function createSoftBatch(gl, { maxQuads = 256 } = {}) {
  if (!gl) throw new Error("Soft effects require a WebGL context");
  if (!Number.isSafeInteger(maxQuads) || maxQuads < 1 || maxQuads > 16383) {
    throw new RangeError("Soft batch maxQuads must be an integer from 1 to 16383");
  }
  const vertices = new Float32Array(maxQuads * FLOATS_PER_QUAD);
  const indices = new Uint16Array(maxQuads * 6);
  for (let quad = 0; quad < maxQuads; quad += 1) {
    indices.set([0, 1, 2, 0, 2, 3].map((corner) => quad * 4 + corner), quad * 6);
  }
  const right = [1, 0, 0], up = [0, 1, 0], forward = [0, 0, 1];
  let viewProjection = null;
  let quads = 0;
  let resources = null;
  let disposed = false;

  function initialize() {
    const program = createProgram(gl);
    const vertexBuffer = gl.createBuffer();
    const indexBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vertexBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, vertices.byteLength, gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    resources = { program, vertexBuffer, indexBuffer,
      matrix: gl.getUniformLocation(program, "uViewProjection"),
      attributes: [["aPosition", 3, 0], ["aShape", 2, 12], ["aColor", 4, 20]]
        .map(([name, size, offset]) => ({ location: gl.getAttribLocation(program, name), size, offset })) };
  }

  function setAxis(target, row) {
    const x = viewProjection[row], y = viewProjection[row + 4], z = viewProjection[row + 8];
    const length = Math.hypot(x, y, z) || 1;
    target[0] = x / length;
    target[1] = y / length;
    target[2] = z / length;
  }

  function vertex(offset, x, y, z, u, v, color, opacity, solid) {
    vertices[offset] = x;
    vertices[offset + 1] = y;
    vertices[offset + 2] = z;
    vertices[offset + 3] = u;
    vertices[offset + 4] = v;
    vertices[offset + 5] = color[0] * opacity;
    vertices[offset + 6] = color[1] * opacity;
    vertices[offset + 7] = color[2] * opacity;
    vertices[offset + 8] = solid * opacity;
  }

  initialize();
  const lose = () => { resources = null; };
  const restore = () => { if (!disposed) initialize(); };
  gl.canvas?.addEventListener?.("webglcontextlost", lose);
  gl.canvas?.addEventListener?.("webglcontextrestored", restore);

  return {
    forward,
    begin(matrix) {
      viewProjection = matrix;
      quads = 0;
      setAxis(right, 0);
      setAxis(up, 1);
      setAxis(forward, 3);
    },
    sprite(x, y, z, halfWidth, halfLength, color, opacity, solid = 0, axis = null) {
      if (quads >= maxQuads || !(opacity > 0)) return;
      let ux = up[0], uy = up[1], uz = up[2], rx = right[0], ry = right[1], rz = right[2];
      if (axis) {
        const depth = axis.x * forward[0] + axis.y * forward[1] + axis.z * forward[2];
        const px = axis.x - forward[0] * depth, py = axis.y - forward[1] * depth, pz = axis.z - forward[2] * depth;
        const length = Math.hypot(px, py, pz);
        const full = Math.hypot(axis.x, axis.y, axis.z);
        if (length > 1e-5) {
          ux = px / length; uy = py / length; uz = pz / length;
          rx = uy * forward[2] - uz * forward[1];
          ry = uz * forward[0] - ux * forward[2];
          rz = ux * forward[1] - uy * forward[0];
          halfLength = Math.max(halfWidth, halfLength * length / full);
        } else halfLength = halfWidth;
      }
      const base = quads * FLOATS_PER_QUAD;
      for (let corner = 0; corner < 4; corner += 1) {
        const u = CORNERS[corner][0], v = CORNERS[corner][1];
        vertex(base + corner * FLOATS_PER_VERTEX,
          x + rx * u * halfWidth + ux * v * halfLength,
          y + ry * u * halfWidth + uy * v * halfLength,
          z + rz * u * halfWidth + uz * v * halfLength, u, v, color, opacity, solid);
      }
      quads += 1;
    },
    // Joins two cross-sections (a to b) into a band that is soft across its width.
    band(a0, b0, opacity0, a1, b1, opacity1, color, solid = 0) {
      if (quads >= maxQuads || !(opacity0 > 0 || opacity1 > 0)) return;
      const base = quads * FLOATS_PER_QUAD;
      vertex(base, a0.x, a0.y, a0.z, 0, -1, color, opacity0, solid);
      vertex(base + FLOATS_PER_VERTEX, b0.x, b0.y, b0.z, 0, 1, color, opacity0, solid);
      vertex(base + FLOATS_PER_VERTEX * 2, b1.x, b1.y, b1.z, 0, 1, color, opacity1, solid);
      vertex(base + FLOATS_PER_VERTEX * 3, a1.x, a1.y, a1.z, 0, -1, color, opacity1, solid);
      quads += 1;
    },
    flush() {
      if (!quads || !resources || disposed) return 0;
      gl.useProgram(resources.program);
      gl.bindBuffer(gl.ARRAY_BUFFER, resources.vertexBuffer);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, vertices.subarray(0, quads * FLOATS_PER_QUAD));
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, resources.indexBuffer);
      for (const { location, size, offset } of resources.attributes) {
        gl.enableVertexAttribArray(location);
        gl.vertexAttribPointer(location, size, gl.FLOAT, false, FLOATS_PER_VERTEX * 4, offset);
      }
      gl.uniformMatrix4fv(resources.matrix, false, viewProjection);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.drawElements(gl.TRIANGLES, quads * 6, gl.UNSIGNED_SHORT, 0);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      for (const { location } of resources.attributes) gl.disableVertexAttribArray(location);
      const drawn = quads;
      quads = 0;
      return drawn;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      gl.canvas?.removeEventListener?.("webglcontextlost", lose);
      gl.canvas?.removeEventListener?.("webglcontextrestored", restore);
      if (resources) {
        gl.deleteBuffer(resources.vertexBuffer);
        gl.deleteBuffer(resources.indexBuffer);
        gl.deleteProgram(resources.program);
      }
      resources = null;
    },
    get size() { return quads; },
    get capacity() { return maxQuads; },
  };
}

/** What a particle looks like, passed to the batch as an index. Everything but the glow is matter that needs light. */
export const SOFT_FORMS = Object.freeze(["glow", "smoke", "chip", "splinter"]);

export const SOFT_STYLE_DEFAULTS = Object.freeze({
  count: 1, speed: [0, 0], spread: Math.PI, life: [0.3, 0.3], size: [0.2, 0], aspect: 1, stretch: 0,
  gravity: 0, drag: 0, lift: 0, jitter: 0, lead: 0, color: "#ffffff", opacity: 1, solid: 0,
  cool: null, form: "glow",
});

export function defineSoftStyle(style) {
  const result = { ...SOFT_STYLE_DEFAULTS, ...style };
  for (const [key, value] of Object.entries(result)) {
    if (!(key in SOFT_STYLE_DEFAULTS)) throw new RangeError(`Unknown soft style option "${key}"`);
    if (key === "color") rgb(value);
    else if (key === "cool") {
      if (value !== null) rgb(value);
    } else if (key === "form") {
      if (!SOFT_FORMS.includes(value)) throw new RangeError(`Unknown soft style form "${value}"`);
    } else if (!(Array.isArray(SOFT_STYLE_DEFAULTS[key]) ? value.length === 2 && value.every(Number.isFinite) : Number.isFinite(value))) {
      throw new TypeError(`Soft style ${key} must be finite`);
    }
  }
  if (!(result.life[0] > 0 && result.life[1] > 0)) throw new RangeError("Soft style life must be positive");
  return Object.freeze(result);
}

// Emitting into a full pool replaces the oldest particles, so new feedback always shows.
export function createSoftParticles({ capacity = 128, random = Math.random } = {}) {
  if (!Number.isSafeInteger(capacity) || capacity < 1) throw new RangeError("Soft particle capacity must be a positive integer");
  const pool = Array.from({ length: capacity }, () => ({ x: 0, y: 0, z: 0, life: 0, maxLife: 1, scale: 1, seed: 0,
    axis: { x: 0, y: 1, z: 0 }, vx: 0, vy: 0, vz: 0, style: SOFT_STYLE_DEFAULTS }));
  const tint = [0, 0, 0];
  let next = 0;
  const between = ([low, high]) => low + random() * (high - low);

  function step(particle, dt) {
    const { gravity, drag } = particle.style;
    const damping = Math.exp(-drag * dt);
    particle.vx *= damping;
    particle.vy = particle.vy * damping - gravity * dt;
    particle.vz *= damping;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.z += particle.vz * dt;
    particle.life -= dt;
  }

  return {
    emit(style, { x, y, z, direction = null, count = style.count, scale = 1 }) {
      if (![x, y, z, scale].every(Number.isFinite)) throw new TypeError("Soft particles require a finite position and scale");
      const length = direction ? Math.hypot(direction.x, direction.y ?? 0, direction.z) : 0;
      const dx = length ? direction.x / length : 0;
      const dy = length ? (direction.y ?? 0) / length : 1;
      const dz = length ? direction.z / length : 0;
      const flat = Math.hypot(dx, dz);
      const sx = flat > 1e-5 ? dz / flat : 1, sz = flat > 1e-5 ? -dx / flat : 0;
      const tx = dy * sz, ty = dz * sx - dx * sz, tz = -dy * sx;
      for (let index = 0; index < Math.min(count, capacity); index += 1) {
        const particle = pool[next];
        next = (next + 1) % capacity;
        const angle = style.spread * Math.sqrt(random());
        const turn = random() * Math.PI * 2;
        const along = Math.cos(angle), side = Math.sin(angle) * Math.cos(turn), over = Math.sin(angle) * Math.sin(turn);
        particle.axis.x = dx * along + sx * side + tx * over;
        particle.axis.y = dy * along + ty * over;
        particle.axis.z = dz * along + sz * side + tz * over;
        const speed = between(style.speed) * Math.sqrt(scale);
        particle.vx = particle.axis.x * speed;
        particle.vy = particle.axis.y * speed + style.lift;
        particle.vz = particle.axis.z * speed;
        particle.x = x + (random() - 0.5) * 2 * style.jitter * scale;
        particle.y = y + (random() - 0.5) * 2 * style.jitter * scale;
        particle.z = z + (random() - 0.5) * 2 * style.jitter * scale;
        particle.maxLife = particle.life = between(style.life);
        particle.scale = scale;
        particle.seed = random();
        particle.style = style;
        if (style.lead) {
          step(particle, style.lead * random());
          particle.life = particle.maxLife;
        }
      }
    },
    update(dt) {
      if (!Number.isFinite(dt) || dt < 0) throw new RangeError("Soft particle delta must be non-negative");
      for (const particle of pool) if (particle.life > 0) step(particle, dt);
    },
    // Smoke and debris go first, so that sparks from the same blow are not hidden behind them.
    write(batch) {
      for (const glowing of [false, true]) {
        for (const particle of pool) {
          const { style, scale } = particle;
          if (!(particle.life > 0) || (style.form === "glow") !== glowing) continue;
          const progress = 1 - particle.life / particle.maxLife;
          const half = (style.size[0] + (style.size[1] - style.size[0]) * progress) * scale;
          if (!(half > 0)) continue;
          const speed = Math.hypot(particle.vx, particle.vy, particle.vz);
          const oriented = style.aspect !== 1 || style.stretch > 0;
          if (oriented && speed > 0.05) {
            particle.axis.x = particle.vx / speed;
            particle.axis.y = particle.vy / speed;
            particle.axis.z = particle.vz / speed;
          }
          let color = rgb(style.color);
          if (style.cool) {
            const cold = rgb(style.cool);
            for (let i = 0; i < 3; i += 1) tint[i] = color[i] + (cold[i] - color[i]) * progress;
            color = tint;
          }
          batch.sprite(particle.x, particle.y, particle.z, half, half * style.aspect + speed * style.stretch, color,
            style.opacity * (1 - progress * progress), style.solid, oriented ? particle.axis : null,
            SOFT_FORMS.indexOf(style.form), particle.seed, progress);
        }
      }
    },
    clear() {
      for (const particle of pool) particle.life = 0;
    },
    get size() { return pool.reduce((total, particle) => total + Number(particle.life > 0), 0); },
    get capacity() { return capacity; },
  };
}

const SWEEP_STEPS = 4;
const AXES = ["x", "y", "z"];

function curveAt(before, a, b, after, t) {
  return a + 0.5 * t * (b - before + t * (2 * before - 5 * a + 4 * b - after + t * (3 * (a - b) + after - before)));
}

// Records the segment swept by a moving edge, such as a blade from hilt to tip.
export function createSweepTrail({ capacity = 16, life = 0.2, minStep = 0 } = {}) {
  if (!Number.isSafeInteger(capacity) || capacity < 2 || !(life > 0)) {
    throw new RangeError("Sweep trail needs a capacity of at least 2 and a positive life");
  }
  const point = () => ({ x: 0, y: 0, z: 0 });
  const samples = Array.from({ length: capacity }, () => ({ inner: point(), outer: point(), age: life }));
  const curve = Array.from({ length: capacity * SWEEP_STEPS + 1 }, () => ({ inner: point(), outer: point(), strength: 0 }));
  const edges = [[point(), point()], [point(), point()]];
  let start = 0;
  let count = 0;
  const at = (index) => samples[(start + index) % capacity];

  function edge(target, tip, from, to, forward, width) {
    const tx = to.x - from.x, ty = to.y - from.y, tz = to.z - from.z;
    const x = ty * forward[2] - tz * forward[1], y = tz * forward[0] - tx * forward[2], z = tx * forward[1] - ty * forward[0];
    const scale = width / (Math.hypot(x, y, z) || 1);
    target[0].x = tip.x - x * scale; target[0].y = tip.y - y * scale; target[0].z = tip.z - z * scale;
    target[1].x = tip.x + x * scale; target[1].y = tip.y + y * scale; target[1].z = tip.z + z * scale;
  }

  return {
    // Samples closer than `minStep` are skipped, so a slowing edge does not bunch up into a bright knot.
    push(inner, outer) {
      if (count && minStep > 0) {
        const last = at(count - 1).outer;
        if (Math.hypot(outer.x - last.x, outer.y - last.y, outer.z - last.z) < minStep) return;
      }
      if (count === capacity) {
        start = (start + 1) % capacity;
        count -= 1;
      }
      const sample = at(count);
      count += 1;
      Object.assign(sample.inner, inner);
      Object.assign(sample.outer, outer);
      sample.age = 0;
    },
    update(dt) {
      for (let index = 0; index < count; index += 1) at(index).age += dt;
      while (count && at(0).age >= life) {
        start = (start + 1) % capacity;
        count -= 1;
      }
    },
    // `head` optionally joins the trail to the edge's current position.
    // The curve through the samples is subdivided and both ends taper to a point, so the sweep reads as a smooth crescent.
    // The tip band faces the camera, so the sweep still shows when its plane is seen edge-on.
    // `lift` pulls the trail that far toward the camera, so nearby bodies do not swallow it.
    write(batch, { color, tipColor = color, opacity = 1, tipOpacity = opacity, tipWidth = 0, lift = 0, head = null }) {
      const total = count + Number(Boolean(head));
      if (total < 2) return;
      const get = (index) => (index < count ? at(index) : head);
      const age = (index) => (index < count ? at(index).age / life : 0);
      const last = (total - 1) * SWEEP_STEPS;
      const taper = (index) => Math.sin(Math.PI * (index / last) ** 1.6);
      for (let index = 0; index <= last; index += 1) {
        const from = Math.min(total - 2, Math.floor(index / SWEEP_STEPS)), t = index / SWEEP_STEPS - from;
        const before = get(Math.max(0, from - 1)), a = get(from), b = get(from + 1), after = get(Math.min(total - 1, from + 2));
        const { inner, outer } = curve[index], keep = taper(index);
        for (let axis = 0; axis < 3; axis += 1) {
          const name = AXES[axis];
          outer[name] = curveAt(before.outer[name], a.outer[name], b.outer[name], after.outer[name], t) - batch.forward[axis] * lift;
          const base = curveAt(before.inner[name], a.inner[name], b.inner[name], after.inner[name], t) - batch.forward[axis] * lift;
          inner[name] = outer[name] + (base - outer[name]) * keep;
        }
        curve[index].strength = 1 - (age(from) + (age(from + 1) - age(from)) * t);
      }
      const tint = rgb(color), tipTint = rgb(tipColor);
      const face = (target, index) => edge(target, curve[index].outer, curve[Math.max(0, index - 1)].outer,
        curve[Math.min(last, index + 1)].outer, batch.forward, tipWidth * taper(index));
      if (tipWidth > 0) face(edges[0], 0);
      for (let index = 1; index <= last; index += 1) {
        const from = curve[index - 1], to = curve[index];
        batch.band(from.inner, from.outer, from.strength * opacity, to.inner, to.outer, to.strength * opacity, tint);
        if (!(tipWidth > 0)) continue;
        const [a, b] = index % 2 ? edges : [edges[1], edges[0]];
        face(b, index);
        batch.band(a[0], a[1], from.strength * tipOpacity, b[0], b[1], to.strength * tipOpacity, tipTint);
      }
    },
    clear() { count = 0; },
    get size() { return count; },
  };
}

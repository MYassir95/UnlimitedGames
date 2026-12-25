import { createBoxMesh } from "./geometry.js";
import { colorToVector, createLitMaterial, createLighting, DEFAULT_LIGHTING } from "./materials.js";

export {
  createBoxMesh,
  createPlaneMesh,
  createSphereMesh,
  createOrganicRockMesh,
  createCylinderMesh,
  createTerrainMesh,
} from "./geometry.js";
export { createCamera, createOrbitCamera, createFollowCamera, createFixedCamera } from "./camera.js";
export {
  createLitMaterial,
  createUnlitMaterial,
  createStoneMaterial,
  createOutlineMaterial,
  createLighting,
} from "./materials.js";
export { createPalette, createProceduralPalette } from "./procedural.js";
export { createContourMeshes, mergeScaledMeshes, sampleSmoothGrid } from "./contours.js";
export { createCharacterMotion, turnToward } from "./character-motion.js";

const vertexSource = (outlined = false) => `
attribute vec3 aPosition;
attribute vec3 aNormal;
uniform mat4 uModel;
uniform mat4 uViewProjection;
uniform mat3 uNormalMatrix;
uniform float uOutlineWidth;
varying vec3 vNormal;
varying vec3 vWorldPosition;
void main() {
  vec3 position = aPosition${outlined ? " + aNormal * uOutlineWidth" : ""};
  vNormal = normalize(uNormalMatrix * aNormal);
  vec4 worldPosition = uModel * vec4(position, 1.0);
  vWorldPosition = worldPosition.xyz;
  gl_Position = uViewProjection * worldPosition;
}
`;

const fragmentSources = {
  lit: `
precision mediump float;
uniform vec3 uColor;
uniform vec3 uLightDirection;
uniform vec3 uLightColor;
uniform float uAmbient;
uniform vec3 uPointPosition[2];
uniform vec3 uPointColor[2];
uniform float uPointRange[2];
uniform float uPointIntensity[2];
uniform float uStone;
varying vec3 vNormal;
varying vec3 vWorldPosition;
void main() {
  float diffuse = max(dot(normalize(vNormal), normalize(uLightDirection)), 0.0);
  vec3 illumination = vec3(uAmbient) + uLightColor * diffuse * (1.0 - uAmbient);
  for (int i = 0; i < 2; i++) {
    vec3 delta = uPointPosition[i] - vWorldPosition;
    float falloff = max(0.0, 1.0 - length(delta) / max(uPointRange[i], 0.001));
    illumination += uPointColor[i] * uPointIntensity[i] * falloff * falloff;
  }
  float grain = fract(sin(dot(floor(vWorldPosition * 28.0), vec3(12.9898, 78.233, 37.719))) * 43758.5453);
  float stoneGrain = mix(1.0, 0.82 + grain * 0.25, uStone);
  gl_FragColor = vec4(uColor * illumination * stoneGrain, 1.0);
}
`,
  unlit: `
precision mediump float;
uniform vec3 uColor;
void main() {
  gl_FragColor = vec4(uColor, 1.0);
}
`,
  outline: `
precision mediump float;
uniform vec3 uColor;
void main() {
  gl_FragColor = vec4(uColor, 1.0);
}
`,
};

function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  if (!shader) throw new Error("WebGL could not create a shader");
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const message = gl.getShaderInfoLog(shader) || "unknown shader error";
    gl.deleteShader(shader);
    throw new Error(`WebGL shader compilation failed: ${message}`);
  }
  return shader;
}

function createProgram(gl, type) {
  const vertexShader = compileShader(gl, gl.VERTEX_SHADER, vertexSource(type === "outline"));
  let fragmentShader;
  let program;
  try {
    fragmentShader = compileShader(gl, gl.FRAGMENT_SHADER, fragmentSources[type]);
    program = gl.createProgram();
    if (!program) throw new Error("WebGL could not create a program");
    gl.attachShader(program, vertexShader);
    gl.attachShader(program, fragmentShader);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(`WebGL program link failed: ${gl.getProgramInfoLog(program) || "unknown link error"}`);
    }
    return {
      program,
      position: gl.getAttribLocation(program, "aPosition"),
      normal: gl.getAttribLocation(program, "aNormal"),
      model: gl.getUniformLocation(program, "uModel"),
      viewProjection: gl.getUniformLocation(program, "uViewProjection"),
      normalMatrix: gl.getUniformLocation(program, "uNormalMatrix"),
      outlineWidth: gl.getUniformLocation(program, "uOutlineWidth"),
      color: gl.getUniformLocation(program, "uColor"),
      lightDirection: type === "lit" ? gl.getUniformLocation(program, "uLightDirection") : null,
      lightColor: type === "lit" ? gl.getUniformLocation(program, "uLightColor") : null,
      ambient: type === "lit" ? gl.getUniformLocation(program, "uAmbient") : null,
      stone: type === "lit" ? gl.getUniformLocation(program, "uStone") : null,
      pointPosition: type === "lit" ? [0, 1].map((i) => gl.getUniformLocation(program, `uPointPosition[${i}]`)) : [],
      pointColor: type === "lit" ? [0, 1].map((i) => gl.getUniformLocation(program, `uPointColor[${i}]`)) : [],
      pointRange: type === "lit" ? [0, 1].map((i) => gl.getUniformLocation(program, `uPointRange[${i}]`)) : [],
      pointIntensity: type === "lit" ? [0, 1].map((i) => gl.getUniformLocation(program, `uPointIntensity[${i}]`)) : [],
    };
  } catch (error) {
    if (program) gl.deleteProgram(program);
    throw error;
  } finally {
    gl.deleteShader(vertexShader);
    if (fragmentShader) gl.deleteShader(fragmentShader);
  }
}

function multiply(a, b) {
  const result = new Float32Array(16);
  for (let column = 0; column < 4; column += 1) {
    for (let row = 0; row < 4; row += 1) {
      for (let index = 0; index < 4; index += 1) {
        result[column * 4 + row] += a[index * 4 + row] * b[column * 4 + index];
      }
    }
  }
  return result;
}

function identity() {
  return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
}

function rotation(axis, angle) {
  const cosine = Math.cos(angle);
  const sine = Math.sin(angle);
  if (axis === "x") return new Float32Array([1, 0, 0, 0, 0, cosine, sine, 0, 0, -sine, cosine, 0, 0, 0, 0, 1]);
  if (axis === "y") return new Float32Array([cosine, 0, -sine, 0, 0, 1, 0, 0, sine, 0, cosine, 0, 0, 0, 0, 1]);
  return new Float32Array([cosine, sine, 0, 0, -sine, cosine, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
}

function component(vector, name, fallback) {
  return vector?.[name] ?? fallback;
}

function buildTransform(transform = {}) {
  const position = transform.position ?? { x: transform.x ?? 0, y: transform.y ?? 0, z: transform.z ?? 0 };
  const angles = transform.rotation ?? { x: 0, y: 0, z: 0 };
  const scaleVector = transform.scale ?? { x: 1, y: 1, z: 1 };
  const values = [
    component(position, "x", 0), component(position, "y", 0), component(position, "z", 0),
    component(angles, "x", 0), component(angles, "y", 0), component(angles, "z", 0),
    component(scaleVector, "x", 1), component(scaleVector, "y", 1), component(scaleVector, "z", 1),
  ];
  if (!values.every(Number.isFinite) || values.slice(6).some((value) => value === 0)) {
    throw new TypeError("Mesh transforms must contain finite positions, rotations, and non-zero scales");
  }
  const [x, y, z, rx, ry, rz, sx, sy, sz] = values;
  const rotateX = rotation("x", rx);
  const rotateY = rotation("y", ry);
  const rotateZ = rotation("z", rz);
  const rotate = multiply(multiply(rotateZ, rotateY), rotateX);
  const scaleMatrix = new Float32Array([sx, 0, 0, 0, 0, sy, 0, 0, 0, 0, sz, 0, 0, 0, 0, 1]);
  const translation = identity();
  translation[12] = x;
  translation[13] = y;
  translation[14] = z;
  const model = multiply(translation, multiply(rotate, scaleMatrix));
  const normalMatrix = new Float32Array([
    rotate[0] / sx, rotate[1] / sx, rotate[2] / sx,
    rotate[4] / sy, rotate[5] / sy, rotate[6] / sy,
    rotate[8] / sz, rotate[9] / sz, rotate[10] / sz,
  ]);
  return { model, normalMatrix };
}

function createGpuMesh(gl, mesh) {
  if (!mesh || !(mesh.positions instanceof Float32Array) || !(mesh.normals instanceof Float32Array)
      || mesh.positions.length !== mesh.normals.length || mesh.positions.length % 3 !== 0) {
    throw new TypeError("drawMesh expects a mesh with matching Float32Array positions and normals");
  }
  const vertexData = new Float32Array(mesh.positions.length / 3 * 6);
  for (let vertex = 0; vertex < mesh.positions.length / 3; vertex += 1) {
    vertexData.set(mesh.positions.subarray(vertex * 3, vertex * 3 + 3), vertex * 6);
    vertexData.set(mesh.normals.subarray(vertex * 3, vertex * 3 + 3), vertex * 6 + 3);
  }
  const vertexBuffer = gl.createBuffer();
  if (!vertexBuffer) throw new Error("WebGL could not create a vertex buffer");
  gl.bindBuffer(gl.ARRAY_BUFFER, vertexBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, vertexData, gl.STATIC_DRAW);
  let indexBuffer = null;
  if (mesh.indices) {
    if (!(mesh.indices instanceof Uint16Array)) {
      gl.deleteBuffer(vertexBuffer);
      throw new TypeError("WebGL 1 meshes must use Uint16Array indices");
    }
    indexBuffer = gl.createBuffer();
    if (!indexBuffer) {
      gl.deleteBuffer(vertexBuffer);
      throw new Error("WebGL could not create an index buffer");
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);
  }
  return { vertexBuffer, indexBuffer, count: mesh.indices?.length ?? mesh.positions.length / 3 };
}

export function createRenderer(canvas, context = canvas.getContext("webgl", { antialias: true }), {
  bus = null,
  onContextLost = null,
  onContextRestored = null,
} = {}) {
  if (!context) throw new Error("WebGL is unavailable");
  for (const [name, callback] of [["onContextLost", onContextLost], ["onContextRestored", onContextRestored]]) {
    if (callback !== null && typeof callback !== "function") throw new TypeError(`${name} must be a function`);
  }
  if (bus !== null && typeof bus.emit !== "function") throw new TypeError("Renderer bus must expose emit(type, payload)");
  const gl = context;
  const programs = new Map();
  const meshBuffers = new Map();
  let size = { width: canvas.clientWidth, height: canvas.clientHeight };
  let lighting = DEFAULT_LIGHTING;
  let contextLost = false;
  let disposed = false;

  function initializePrograms() {
    for (const type of ["lit", "unlit", "outline"]) programs.set(type, createProgram(gl, type));
    gl.enable(gl.DEPTH_TEST);
  }

  function getGpuMesh(mesh) {
    if (!meshBuffers.has(mesh)) meshBuffers.set(mesh, createGpuMesh(gl, mesh));
    return meshBuffers.get(mesh);
  }

  function bindMesh(program, gpuMesh) {
    gl.bindBuffer(gl.ARRAY_BUFFER, gpuMesh.vertexBuffer);
    gl.enableVertexAttribArray(program.position);
    gl.vertexAttribPointer(program.position, 3, gl.FLOAT, false, 24, 0);
    if (program.normal >= 0) {
      gl.enableVertexAttribArray(program.normal);
      gl.vertexAttribPointer(program.normal, 3, gl.FLOAT, false, 24, 12);
    }
    if (gpuMesh.indexBuffer) gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gpuMesh.indexBuffer);
  }

  initializePrograms();
  const cube = createBoxMesh();

  function handleContextLost(event) {
    event.preventDefault();
    if (disposed || contextLost) return;
    contextLost = true;
    const payload = Object.freeze({});
    if (onContextLost) onContextLost(payload);
    if (bus) bus.emit("graphics:context-lost", payload);
  }

  function handleContextRestored() {
    if (disposed || !contextLost) return;
    const cachedMeshes = [...meshBuffers.keys()];
    programs.clear();
    meshBuffers.clear();
    initializePrograms();
    for (const mesh of cachedMeshes) meshBuffers.set(mesh, createGpuMesh(gl, mesh));
    contextLost = false;
    const payload = Object.freeze({});
    if (onContextRestored) onContextRestored(payload);
    if (bus) bus.emit("graphics:context-restored", payload);
  }

  canvas.addEventListener?.("webglcontextlost", handleContextLost);
  canvas.addEventListener?.("webglcontextrestored", handleContextRestored);

  function assertActive() {
    if (disposed) throw new Error("Renderer has been disposed");
  }

  function renderMesh(mesh, transform, material, outlinePass = false) {
    const type = outlinePass ? "outline" : material.type === "stone" ? "lit" : material.type;
    const program = programs.get(type);
    const gpuMesh = getGpuMesh(mesh);
    const { model, normalMatrix } = buildTransform(transform);
    gl.useProgram(program.program);
    bindMesh(program, gpuMesh);
    gl.uniformMatrix4fv(program.model, false, model);
    gl.uniformMatrix4fv(program.viewProjection, false, currentViewProjection);
    gl.uniformMatrix3fv(program.normalMatrix, false, normalMatrix);
    gl.uniform1f(program.outlineWidth, outlinePass ? material.outlineWidth : 0);
    gl.uniform3fv(program.color, colorToVector(outlinePass ? material.outlineColor : material.color));
    if (type === "lit") {
      gl.uniform3fv(program.lightDirection, lighting.direction);
      gl.uniform3fv(program.lightColor, colorToVector(lighting.color));
      gl.uniform1f(program.ambient, lighting.ambient);
      gl.uniform1f(program.stone, material.type === "stone" ? 1 : 0);
      for (let i = 0; i < 2; i++) {
        const point = lighting.pointLights[i];
        gl.uniform3fv(program.pointPosition[i], point?.position ?? [0, 0, 0]);
        gl.uniform3fv(program.pointColor[i], point ? colorToVector(point.color) : [0, 0, 0]);
        gl.uniform1f(program.pointRange[i], point?.range ?? 1);
        gl.uniform1f(program.pointIntensity[i], point?.intensity ?? 0);
      }
    }
    if (outlinePass) {
      gl.enable(gl.CULL_FACE);
      gl.cullFace(gl.FRONT);
    }
    if (gpuMesh.indexBuffer) gl.drawElements(gl.TRIANGLES, gpuMesh.count, gl.UNSIGNED_SHORT, 0);
    else gl.drawArrays(gl.TRIANGLES, 0, gpuMesh.count);
    if (outlinePass) {
      gl.cullFace(gl.BACK);
      gl.disable(gl.CULL_FACE);
    }
  }

  let currentViewProjection = identity();

  function drawMesh(mesh, transform = {}, material = createLitMaterial()) {
    assertActive();
    if (contextLost) return false;
    const descriptor = typeof material === "string" ? createLitMaterial(material) : material;
    if (!descriptor || !["lit", "unlit", "outline", "stone"].includes(descriptor.type)) {
      throw new TypeError("drawMesh requires a lit, unlit, outline, or stone material");
    }
    if (descriptor.type === "outline") renderMesh(mesh, transform, descriptor, true);
    renderMesh(mesh, transform, descriptor.type === "outline"
      ? createLitMaterial(descriptor.color)
      : descriptor);
    return true;
  }

  return {
    resize(nextSize) {
      assertActive();
      if (!nextSize || !(nextSize.width >= 0) || !(nextSize.height >= 0)
          || !Number.isFinite(nextSize.width) || !Number.isFinite(nextSize.height)) {
        throw new TypeError("Renderer size must contain finite non-negative width and height");
      }
      size = { ...nextSize };
    },
    beginFrame(background, camera, nextLighting = DEFAULT_LIGHTING) {
      assertActive();
      if (contextLost) return false;
      if (!camera || typeof camera.getViewProjection !== "function") throw new TypeError("beginFrame requires a camera");
      const width = Math.max(1, canvas.width);
      const height = Math.max(1, canvas.height);
      const color = colorToVector(background);
      lighting = createLighting(nextLighting);
      gl.viewport(0, 0, width, height);
      gl.clearColor(...color, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      currentViewProjection = camera.getViewProjection(width / height);
      return true;
    },
    drawMesh,
    drawBox(box, color) {
      assertActive();
      if (!box || ![box.x, box.y, box.z, box.width, box.height, box.depth].every(Number.isFinite)
          || !(box.width > 0) || !(box.height > 0) || !(box.depth > 0)) {
        throw new TypeError("drawBox expects finite center coordinates and positive dimensions");
      }
      return drawMesh(cube, {
        position: { x: box.x, y: box.y, z: box.z },
        scale: { x: box.width / 2, y: box.height / 2, z: box.depth / 2 },
      }, color);
    },
    dispose() {
      if (disposed) return;
      if (!contextLost) {
        for (const { vertexBuffer, indexBuffer } of meshBuffers.values()) {
          gl.deleteBuffer(vertexBuffer);
          if (indexBuffer) gl.deleteBuffer(indexBuffer);
        }
        for (const { program } of programs.values()) gl.deleteProgram(program);
      }
      canvas.removeEventListener?.("webglcontextlost", handleContextLost);
      canvas.removeEventListener?.("webglcontextrestored", handleContextRestored);
      meshBuffers.clear();
      programs.clear();
      disposed = true;
    },
    get size() {
      return size;
    },
    get contextLost() {
      return contextLost;
    },
    get ready() {
      return !disposed && !contextLost;
    },
  };
}

export function drawProceduralBox(renderer, box, color) {
  return renderer.drawBox(box, color);
}

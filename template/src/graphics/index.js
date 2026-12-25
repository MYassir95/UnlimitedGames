const vertexSource = `
attribute vec3 aPosition;
attribute vec3 aNormal;
uniform mat4 uModel;
uniform mat4 uViewProjection;
varying vec3 vNormal;
void main() {
  vNormal = aNormal;
  gl_Position = uViewProjection * uModel * vec4(aPosition, 1.0);
}
`;

const fragmentSource = `
precision mediump float;
uniform vec3 uColor;
varying vec3 vNormal;
void main() {
  vec3 lightDirection = normalize(vec3(-0.4, 0.8, 0.35));
  float light = max(dot(normalize(vNormal), lightDirection), 0.0);
  gl_FragColor = vec4(uColor * (0.35 + light * 0.65), 1.0);
}
`;

function createCubeVertices() {
  const faces = [
    { normal: [0, 0, 1], corners: [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]] },
    { normal: [0, 0, -1], corners: [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]] },
    { normal: [1, 0, 0], corners: [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]] },
    { normal: [-1, 0, 0], corners: [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]] },
    { normal: [0, 1, 0], corners: [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]] },
    { normal: [0, -1, 0], corners: [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]] },
  ];
  const vertices = [];
  for (const { normal, corners } of faces) {
    for (const index of [0, 1, 2, 0, 2, 3]) {
      vertices.push(...corners[index], ...normal);
    }
  }
  return new Float32Array(vertices);
}

function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const message = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(`WebGL shader compilation failed: ${message}`);
  }
  return shader;
}

function normalize(vector) {
  const length = Math.hypot(...vector) || 1;
  return vector.map((component) => component / length);
}

function subtract(a, b) {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function cross(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function lookAt(eye, target) {
  const zAxis = normalize(subtract(eye, target));
  const xAxis = normalize(cross([0, 1, 0], zAxis));
  const yAxis = cross(zAxis, xAxis);
  return new Float32Array([
    xAxis[0], yAxis[0], zAxis[0], 0,
    xAxis[1], yAxis[1], zAxis[1], 0,
    xAxis[2], yAxis[2], zAxis[2], 0,
    -dot(xAxis, eye), -dot(yAxis, eye), -dot(zAxis, eye), 1,
  ]);
}

function perspective(fovRadians, aspect, near, far) {
  const scale = 1 / Math.tan(fovRadians / 2);
  const range = 1 / (near - far);
  return new Float32Array([
    scale / aspect, 0, 0, 0,
    0, scale, 0, 0,
    0, 0, (near + far) * range, -1,
    0, 0, 2 * near * far * range, 0,
  ]);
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

function colorVector(color) {
  if (!/^#[\da-f]{6}$/i.test(color)) throw new TypeError(`Expected a six-digit hex color, received "${color}"`);
  return [
    Number.parseInt(color.slice(1, 3), 16) / 255,
    Number.parseInt(color.slice(3, 5), 16) / 255,
    Number.parseInt(color.slice(5, 7), 16) / 255,
  ];
}

export function createCamera({ yaw = 0, pitch = 0.32, distance = 8, fov = 60 } = {}) {
  let target = [0, 0, 0];

  return {
    yaw,
    pitch,
    distance,
    follow(position) {
      target = [position.x, position.y, position.z];
    },
    getViewProjection(aspect) {
      const horizontal = Math.cos(this.pitch) * this.distance;
      const eye = [
        target[0] - Math.sin(this.yaw) * horizontal,
        target[1] + Math.sin(this.pitch) * this.distance,
        target[2] - Math.cos(this.yaw) * horizontal,
      ];
      return multiply(
        perspective((this.fov ?? fov) * Math.PI / 180, aspect, 0.1, 100),
        lookAt(eye, target),
      );
    },
  };
}

export function createRenderer(canvas, context = canvas.getContext("webgl", { antialias: true })) {
  if (!context) throw new Error("WebGL is unavailable");
  const gl = context;
  const vertexShader = compileShader(gl, gl.VERTEX_SHADER, vertexSource);
  const fragmentShader = compileShader(gl, gl.FRAGMENT_SHADER, fragmentSource);
  const program = gl.createProgram();
  gl.attachShader(program, vertexShader);
  gl.attachShader(program, fragmentShader);
  gl.linkProgram(program);
  gl.deleteShader(vertexShader);
  gl.deleteShader(fragmentShader);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(`WebGL program link failed: ${gl.getProgramInfoLog(program)}`);
  }

  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, createCubeVertices(), gl.STATIC_DRAW);
  gl.useProgram(program);
  const positionLocation = gl.getAttribLocation(program, "aPosition");
  const normalLocation = gl.getAttribLocation(program, "aNormal");
  const modelLocation = gl.getUniformLocation(program, "uModel");
  const viewProjectionLocation = gl.getUniformLocation(program, "uViewProjection");
  const colorLocation = gl.getUniformLocation(program, "uColor");
  gl.enable(gl.DEPTH_TEST);
  gl.enableVertexAttribArray(positionLocation);
  gl.enableVertexAttribArray(normalLocation);
  gl.vertexAttribPointer(positionLocation, 3, gl.FLOAT, false, 24, 0);
  gl.vertexAttribPointer(normalLocation, 3, gl.FLOAT, false, 24, 12);
  let size = { width: canvas.clientWidth, height: canvas.clientHeight };

  return {
    resize(nextSize) {
      size = nextSize;
    },
    beginFrame(background, camera) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(...colorVector(background), 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.useProgram(program);
      gl.uniformMatrix4fv(viewProjectionLocation, false, camera.getViewProjection(canvas.width / canvas.height));
    },
    drawBox(box, color) {
      const model = new Float32Array([
        box.width / 2, 0, 0, 0,
        0, box.height / 2, 0, 0,
        0, 0, box.depth / 2, 0,
        box.x, box.y, box.z, 1,
      ]);
      gl.uniformMatrix4fv(modelLocation, false, model);
      gl.uniform3fv(colorLocation, colorVector(color));
      gl.drawArrays(gl.TRIANGLES, 0, 36);
    },
    dispose() {
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
    },
    get size() {
      return size;
    },
  };
}

export function drawProceduralBox(renderer, box, color) {
  renderer.drawBox(box, color);
}

function vector(value, name) {
  if (!value || ![value.x, value.y, value.z].every(Number.isFinite)) {
    throw new TypeError(`${name} must contain finite x, y, and z values`);
  }
  return [value.x, value.y, value.z];
}

function normalize(value) {
  const length = Math.hypot(...value);
  if (length < 1e-8) return [0, 0, 1];
  return value.map((component) => component / length);
}

function subtract(a, b) {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function cross(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function lookAt(eye, target) {
  const zAxis = normalize(subtract(eye, target));
  let xAxis = cross([0, 1, 0], zAxis);
  if (Math.hypot(...xAxis) < 1e-8) xAxis = cross([0, 0, 1], zAxis);
  xAxis = normalize(xAxis);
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

function projection(fov, aspect, near, far) {
  if (!(aspect > 0) || !(fov > 0 && fov < 180) || !(near > 0) || !(far > near)) {
    throw new RangeError("Camera requires positive aspect and near values, fov below 180, and far greater than near");
  }
  return perspective(fov * Math.PI / 180, aspect, near, far);
}

export function cameraGroundBasis(yaw) {
  if (!Number.isFinite(yaw)) throw new TypeError("Camera yaw must be finite");
  const sin = Math.sin(yaw);
  const cos = Math.cos(yaw);
  return { forward: { x: sin, z: cos }, right: { x: -cos, z: sin } };
}

function createBaseCamera({ fov = 60, near = 0.1, far = 100 } = {}) {
  return {
    fov,
    near,
    far,
    getViewProjection(aspect, view) {
      return multiply(projection(this.fov, aspect, this.near, this.far), view);
    },
  };
}

export function createCamera({ yaw = 0, pitch = 0.32, distance = 8, fov = 60, near = 0.1, far = 100 } = {}) {
  if (![yaw, pitch, distance].every(Number.isFinite) || !(distance > 0)) {
    throw new RangeError("Camera yaw and pitch must be finite and distance must be positive");
  }
  const camera = createBaseCamera({ fov, near, far });
  const getViewProjection = camera.getViewProjection.bind(camera);
  let target = [0, 0, 0];
  Object.assign(camera, {
    yaw,
    pitch,
    distance,
    follow(position) {
      target = vector(position, "Camera target");
    },
    setTarget(position) {
      target = vector(position, "Camera target");
    },
    orbit(deltaYaw, deltaPitch = 0) {
      if (![deltaYaw, deltaPitch].every(Number.isFinite)) throw new TypeError("Camera orbit deltas must be finite");
      camera.yaw += deltaYaw;
      camera.pitch += deltaPitch;
    },
    getViewProjection(aspect) {
      const horizontal = Math.cos(this.pitch) * this.distance;
      const { forward } = cameraGroundBasis(this.yaw);
      const eye = [
        target[0] - forward.x * horizontal,
        target[1] + Math.sin(this.pitch) * this.distance,
        target[2] - forward.z * horizontal,
      ];
      return getViewProjection(aspect, lookAt(eye, target));
    },
  });
  Object.defineProperty(camera, "target", {
    get: () => ({ x: target[0], y: target[1], z: target[2] }),
  });
  return camera;
}

export function createOrbitCamera(options = {}) {
  return createCamera(options);
}

export function createFollowCamera({ smoothing = 10, ...options } = {}) {
  if (!(smoothing >= 0) || !Number.isFinite(smoothing)) throw new RangeError("Camera smoothing must be non-negative");
  const camera = createCamera(options);
  let desired = camera.target;
  camera.follow = (position) => {
    const [x, y, z] = vector(position, "Camera target");
    desired = { x, y, z };
  };
  camera.update = (deltaSeconds) => {
    if (!(deltaSeconds >= 0) || !Number.isFinite(deltaSeconds)) throw new RangeError("Camera delta must be non-negative");
    const current = camera.target;
    const amount = smoothing === 0 ? 1 : 1 - Math.exp(-smoothing * deltaSeconds);
    camera.setTarget({
      x: current.x + (desired.x - current.x) * amount,
      y: current.y + (desired.y - current.y) * amount,
      z: current.z + (desired.z - current.z) * amount,
    });
  };
  camera.followImmediately = (position) => {
    const [x, y, z] = vector(position, "Camera target");
    desired = { x, y, z };
    camera.setTarget(desired);
  };
  return camera;
}

export function createFixedCamera({ position = { x: 0, y: 3, z: 8 }, target = { x: 0, y: 0, z: 0 }, fov = 60, near = 0.1, far = 100 } = {}) {
  const eye = vector(position, "Camera position");
  const point = vector(target, "Camera target");
  const camera = createBaseCamera({ fov, near, far });
  const getViewProjection = camera.getViewProjection.bind(camera);
  camera.getViewProjection = (aspect) => getViewProjection(aspect, lookAt(eye, point));
  return camera;
}

import test from "node:test";
import assert from "node:assert/strict";
import {
  createBoxMesh,
  createCharacterMotion,
  createContourMeshes,
  createCamera,
  createCylinderMesh,
  createFixedCamera,
  createFollowCamera,
  createLighting,
  createLitMaterial,
  createOutlineMaterial,
  createOrganicRockMesh,
  createPalette,
  createPlaneMesh,
  createProceduralPalette,
  createRenderer,
  createSphereMesh,
  createStoneMaterial,
  createTerrainMesh,
  createUnlitMaterial,
  mergeScaledMeshes,
  turnToward,
} from "../src/graphics/index.js";

function createFakeWebGL() {
  let nextId = 0;
  const calls = { bufferData: 0, drawArrays: 0, drawElements: 0, deletedBuffers: 0, uniforms: {} };
  const gl = {
    VERTEX_SHADER: 1,
    FRAGMENT_SHADER: 2,
    COMPILE_STATUS: 3,
    LINK_STATUS: 4,
    ARRAY_BUFFER: 5,
    ELEMENT_ARRAY_BUFFER: 6,
    STATIC_DRAW: 7,
    FLOAT: 8,
    TRIANGLES: 9,
    UNSIGNED_SHORT: 10,
    DEPTH_TEST: 11,
    CULL_FACE: 12,
    FRONT: 13,
    BACK: 14,
    COLOR_BUFFER_BIT: 15,
    DEPTH_BUFFER_BIT: 16,
    createShader: () => ({ id: nextId++ }),
    shaderSource() {},
    compileShader() {},
    getShaderParameter: () => true,
    getShaderInfoLog: () => "",
    deleteShader() {},
    createProgram: () => ({ id: nextId++ }),
    attachShader() {},
    linkProgram() {},
    getProgramParameter: () => true,
    getProgramInfoLog: () => "",
    deleteProgram() {},
    getAttribLocation: (_program, name) => name === "aPosition" ? 0 : 1,
    getUniformLocation: (_program, name) => ({ name }),
    createBuffer: () => ({ id: nextId++ }),
    bindBuffer() {},
    bufferData() { calls.bufferData += 1; },
    deleteBuffer() { calls.deletedBuffers += 1; },
    enable() {},
    disable() {},
    cullFace() {},
    enableVertexAttribArray() {},
    vertexAttribPointer() {},
    useProgram() {},
    uniformMatrix4fv() {},
    uniformMatrix3fv() {},
    uniform1f(location, value) { calls.uniforms[location.name] = value; },
    uniform3fv(location, value) { calls.uniforms[location.name] = [...value]; },
    viewport() {},
    clearColor() {},
    clear() {},
    drawArrays() { calls.drawArrays += 1; },
    drawElements() { calls.drawElements += 1; },
  };
  return { gl, calls };
}

function createCanvas(gl) {
  const listeners = new Map();
  return {
    width: 640,
    height: 360,
    clientWidth: 640,
    clientHeight: 360,
    getContext: () => gl,
    addEventListener(type, listener) { listeners.set(type, listener); },
    removeEventListener(type) { listeners.delete(type); },
    dispatch(type, event = {}) { listeners.get(type)?.(event); },
  };
}

test("procedural mesh factories return valid reusable geometry and reject invalid input", () => {
  const box = createBoxMesh();
  assert.equal(box.vertexCount, 36);
  assert.equal(box.normals.length, box.positions.length);
  const plane = createPlaneMesh({ width: 4, depth: 2 });
  assert.equal(plane.indices.length, 6);
  const sphere = createSphereMesh({ segments: 8, rings: 4 });
  assert.equal(sphere.indices.length, 8 * 4 * 6);
  assert.ok([...sphere.normals].every(Number.isFinite));
  const rock = createOrganicRockMesh({ segments: 8, rings: 4, seed: 3 });
  assert.notDeepEqual(rock.positions, sphere.positions);
  assert.ok([...rock.normals].every(Number.isFinite));
  const cylinder = createCylinderMesh({ segments: 8 });
  assert.equal(cylinder.indices.length, 8 * 12);
  const terrain = createTerrainMesh({
    width: 2,
    depth: 2,
    segmentsX: 2,
    segmentsZ: 2,
    heightAt: (x, z) => x + z,
  });
  assert.equal(terrain.vertexCount, 9);
  assert.ok(terrain.normals[1] > 0);
  assert.throws(() => createSphereMesh({ segments: 2 }), RangeError);
  assert.throws(() => createTerrainMesh({ heightAt: () => NaN }), /finite number/);
});

test("contour meshes follow a grid boundary and merged instances keep smooth normals", () => {
  const surfaces = createContourMeshes({ width: 3, height: 3, cellSize: 2, isOpen: (x, z) => x === 1 && z === 1 });
  assert.ok(surfaces.floor.vertexCount > 0 && surfaces.walls.vertexCount > 0);
  assert.ok([...surfaces.floor.positions].every(Number.isFinite));
  assert.ok([...surfaces.walls.normals].every(Number.isFinite));
  const ball = createSphereMesh({ segments: 8, rings: 4 });
  const merged = mergeScaledMeshes(ball, [{ x: 2, y: 1, z: 3, sx: 2, sy: 1, sz: 0.5 }]);
  assert.equal(merged.vertexCount, ball.indices.length);
  for (let i = 0; i < merged.normals.length; i += 3) {
    assert.ok(Math.abs(Math.hypot(...merged.normals.slice(i, i + 3)) - 1) < 1e-5);
  }
});

test("character motion blends turning, locomotion and action poses across fixed steps", () => {
  assert.ok(turnToward(Math.PI - 0.1, -Math.PI + 0.1, 10, 0.1) > Math.PI - 0.1);
  const motion = createCharacterMotion();
  motion.update({ x: 0, z: 1, yaw: Math.PI / 2 }, 0.1);
  const halfway = motion.sample(0.5);
  assert.equal(halfway.z, 0.5);
  assert.ok(halfway.yaw > 0 && halfway.yaw < Math.PI / 2);
  motion.trigger("attack");
  motion.update({ x: 0, z: 1, yaw: Math.PI / 2, dead: true }, 0.1);
  assert.ok(motion.sample().attack > 0 && motion.sample().death > 0);
});

test("camera rigs produce perspective matrices and follow targets", () => {
  const camera = createCamera({ yaw: 0.2, pitch: 0.4, distance: 5 });
  camera.follow({ x: 1, y: 2, z: 3 });
  assert.deepEqual(camera.target, { x: 1, y: 2, z: 3 });
  assert.equal(camera.getViewProjection(16 / 9).length, 16);
  const fixed = createFixedCamera({ position: { x: 0, y: 4, z: 8 } });
  assert.equal(fixed.getViewProjection(1).length, 16);
  const follow = createFollowCamera({ smoothing: 0 });
  follow.follow({ x: 4, y: 0, z: 0 });
  follow.update(0.016);
  assert.deepEqual(follow.target, { x: 4, y: 0, z: 0 });
  assert.throws(() => camera.getViewProjection(0), RangeError);
});

test("materials, lighting, and procedural palettes validate and stay deterministic", () => {
  assert.deepEqual(createLitMaterial("#ff0000").type, "lit");
  assert.deepEqual(createUnlitMaterial([0, 0.5, 1]).type, "unlit");
  assert.equal(createOutlineMaterial("#ffffff").type, "outline");
  assert.equal(createLighting({ ambient: 0.5 }).ambient, 0.5);
  assert.throws(() => createLighting({ direction: [0, 0, 0] }), TypeError);
  const palette = createPalette(["#123456", "#abcdef"]);
  assert.equal(palette.at(-1), "#abcdef");
  assert.equal(palette.at(2), "#123456");
  assert.deepEqual(
    createProceduralPalette({ seed: "demo" }).colors,
    createProceduralPalette({ seed: "demo" }).colors,
  );
});

test("stone materials and bounded point lights validate their inputs", () => {
  assert.equal(createStoneMaterial("#123456").type, "stone");
  assert.throws(() => createStoneMaterial("stone"), TypeError);
  const light = { position: [1, 2, 3], color: "#ff8833", range: 5, intensity: 1 };
  const lighting = createLighting({ pointLights: [light] });
  light.position[0] = 9;
  assert.equal(lighting.pointLights[0].position[0], 1);
  assert.throws(() => createLighting({ pointLights: [light, light, light] }), TypeError);
  assert.throws(() => createLighting({ pointLights: [{ ...light, range: 0 }] }), TypeError);
});

test("stone draws supply point-light and material uniforms", () => {
  const { gl, calls } = createFakeWebGL();
  const renderer = createRenderer(createCanvas(gl), gl);
  renderer.beginFrame("#000000", createFixedCamera(), createLighting({
    pointLights: [{ position: [1, 2, 3], color: "#ff0000", range: 5, intensity: 2 }],
  }));
  renderer.drawBox({ x: 0, y: 0, z: 0, width: 1, height: 1, depth: 1 }, createStoneMaterial("#333333"));
  assert.equal(calls.uniforms.uStone, 1);
  assert.deepEqual(calls.uniforms["uPointPosition[0]"], [1, 2, 3]);
  assert.equal(calls.uniforms["uPointIntensity[0]"], 2);
  assert.equal(calls.uniforms["uPointIntensity[1]"], 0);
  renderer.dispose();
});

test("renderer preserves box drawing and restores resources after WebGL context loss", () => {
  const { gl, calls } = createFakeWebGL();
  const canvas = createCanvas(gl);
  const callbackEvents = [];
  const busEvents = [];
  const renderer = createRenderer(canvas, gl, {
    bus: { emit: (type) => busEvents.push(type) },
    onContextLost: () => callbackEvents.push("lost"),
    onContextRestored: () => callbackEvents.push("restored"),
  });
  renderer.beginFrame("#000000", createFixedCamera());
  const drawBox = renderer.drawBox;
  assert.equal(drawBox({ x: 0, y: 0, z: 0, width: 2, height: 1, depth: 2 }, "#ff0000"), true);
  renderer.drawMesh(createSphereMesh({ segments: 6, rings: 3 }), {}, createUnlitMaterial("#00ff00"));
  renderer.drawMesh(createPlaneMesh(), {}, createOutlineMaterial("#ffffff"));
  assert.equal(calls.drawArrays, 1);
  assert.equal(calls.drawElements, 3);

  const uploadsBeforeRestore = calls.bufferData;
  let prevented = false;
  canvas.dispatch("webglcontextlost", { preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
  assert.equal(renderer.contextLost, true);
  assert.equal(renderer.ready, false);
  assert.equal(renderer.beginFrame("#000000", createFixedCamera()), false);
  assert.equal(renderer.drawBox({ x: 0, y: 0, z: 0, width: 1, height: 1, depth: 1 }, "#fff000"), false);
  canvas.dispatch("webglcontextrestored");
  assert.equal(renderer.contextLost, false);
  assert.equal(renderer.ready, true);
  assert.ok(calls.bufferData > uploadsBeforeRestore);
  assert.deepEqual(callbackEvents, ["lost", "restored"]);
  assert.deepEqual(busEvents, ["graphics:context-lost", "graphics:context-restored"]);
  renderer.drawBox({ x: 0, y: 0, z: 0, width: 1, height: 1, depth: 1 }, "#fff000");
  renderer.dispose();
  renderer.dispose();
  assert.ok(calls.deletedBuffers > 0);
  assert.throws(() => renderer.resize({ width: 10, height: 10 }), /disposed/);
});

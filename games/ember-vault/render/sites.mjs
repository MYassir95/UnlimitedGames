import * as THREE from "../vendor/three/three.module.js";
import { mergeGeometries } from "../vendor/three/addons/utils/BufferGeometryUtils.js";
import { createRng } from "../../../template/src/procgen/index.js";
import { worldAt } from "../zone.mjs";
import { VIGIL } from "../sim/trials.mjs";
import { NOISE } from "./materials.mjs";
import { createFlames, GLOW, OUTPUT, painted, place } from "./props.mjs";

/** What each place glows with, and as a light on everything around it. Only events are carved into the paving. */
const LIGHT = { shrine: "#63dfeb", ambush: "#c198ff", champion: "#ffd27a", ring: "#e6dcc4", vigil: "#ffb066", bell: "#a9c9a0", treasure: "#ffb347", shop: "#ffb066" };
const CARVED = ["shrine", "ambush", "champion", "ring", "vigil", "bell"];
/** Seconds the lid takes to swing open, how far it goes, and how near the hero is when an unsealed one opens. */
const LID = { time: 0.7, open: 1.9, near: 3.6 };

/** A carved ring in the paving, worn away in places. Its light says whether the event still waits. */
function createSeal(color, shared) {
  const strength = { value: 1 };
  const seal = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 5.2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    name: "site_seal",
    ...GLOW, side: THREE.FrontSide, uniforms: { ...shared, uStrength: strength, uColor: { value: new THREE.Color(color) } },
    vertexShader: `varying vec2 vUv; varying vec3 vWorld;
      void main() {
        vUv = uv * 2.0 - 1.0;
        vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
      }`,
    fragmentShader: /* glsl */`varying vec2 vUv; varying vec3 vWorld;
      uniform vec3 uColor, uBlastColor; uniform vec4 uBlast; uniform float uStrength, uTime; ${NOISE}
      float line(float d, float w) { return 1.0 - smoothstep(w * 0.4, w, abs(d)); }
      void main() {
        float r = length(vUv) + (noise2(vUv * 9.0) - 0.5) * 0.012, angle = atan(vUv.y, vUv.x);
        // Feet and years have taken half of it. What is left was cut deep.
        float worn = smoothstep(0.36, 0.66, noise2(vUv * 3.1 + 4.0) * 0.55 + noise2(vUv * 13.0) * 0.45);
        float marks = step(0.45, noise2(vec2(floor(angle * 40.0 / 6.28318) * 7.3, 2.0))) * line(fract(angle * 40.0 / 6.28318) - 0.5, 0.2) * step(0.76, r) * step(r, 0.88);
        float carving = max(max(line(r - 0.92, 0.014), line(r - 0.72, 0.012)), marks) * worn;
        float spark = 0.6 + 0.4 * noise2(vec2(angle * 3.0, uTime * 0.7));
        float glow = (carving * spark * 0.36 + pow(max(0.0, 1.0 - r), 1.6) * 0.1) * uStrength;
        vec3 delta = uBlast.xyz - vWorld;
        vec3 groove = vec3(0.02, 0.016, 0.014) * (1.0 + uBlastColor * uBlast.w / (1.0 + dot(delta, delta)));
        gl_FragColor = vec4(uColor * glow + groove * carving, carving * 0.75);
        ${OUTPUT}
      }`,
  }));
  seal.position.y = 0.035;
  seal.renderOrder = 4;
  return { seal, strength };
}

/** Worn steps with eight sides. The stone keeps one scale whatever the size of the step. */
function stepGeometry(radius, height, y, turn = Math.PI / 8) {
  const geometry = new THREE.CylinderGeometry(radius * 0.96, radius, height, 8, 1).toNonIndexed(), { position, normal, uv } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const flat = Math.abs(normal.getY(i)) > 0.5, angle = Math.atan2(position.getZ(i), position.getX(i));
    uv.setXY(i, flat ? position.getX(i) / 1.6 : angle * radius / 1.6, flat ? position.getZ(i) / 1.6 : position.getY(i) / 1.6);
  }
  return place(geometry, 0, y + height / 2, 0, 0, turn);
}

function solid(geometry, material) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

/** A statue that listens, on three steps, with a cold fire burning before it and candles left by others. */
function createShrine({ shared, assets, stone, statue, iron, wax, high, rng }) {
  const group = new THREE.Group();
  group.add(solid(mergeGeometries([stepGeometry(1.18, 0.16, 0), stepGeometry(0.92, 0.2, 0.16), stepGeometry(0.62, 0.34, 0.36)]), stone));
  const figure = solid(assets.statue.geometry, statue);
  figure.userData.shared = true;
  figure.scale.setScalar(2.1);
  figure.position.y = 0.68;
  figure.rotation.y = Math.PI;
  group.add(figure);

  const bowl = [[0.04, 0], [0.13, 0.02], [0.1, 0.1], [0.12, 0.2], [0.3, 0.3], [0.36, 0.4], [0.39, 0.41], [0.38, 0.45], [0.31, 0.44], [0.22, 0.34], [0, 0.3]].map(([r, y]) => new THREE.Vector2(r, y));
  const rim = Array.from({ length: 6 }, (_, i) => painted(place(new THREE.ConeGeometry(0.022, 0.13, 5), Math.sin(i / 6 * Math.PI * 2) * 0.385, 0.5, Math.cos(i / 6 * Math.PI * 2) * 0.385), "#3a3432"));
  const coals = Array.from({ length: 16 }, (_, i) => {
    const angle = i * 2.4, away = 0.28 * Math.sqrt(i / 16);
    return painted(place(new THREE.IcosahedronGeometry(0.075 + rng.next() * 0.03, 0), Math.sin(angle) * away, 0.38 + rng.next() * 0.03, Math.cos(angle) * away, i, i * 2, 0), i % 3 ? "#15181a" : "#22282b");
  });
  const fire = solid(mergeGeometries([painted(new THREE.LatheGeometry(bowl, 20), "#4d4238"), ...rim, ...coals]), iron);
  fire.position.set(0, 0.35, -0.82);
  group.add(fire);
  const flames = createFlames([{ x: 0, y: 0.73, z: -0.82 }], shared, { high, size: 1.25, power: 0.5, cold: true });
  group.add(flames);

  const candles = [], wicks = [];
  for (let i = 0; i < 13; i++) {
    // On the steps to both sides, never behind the statue where nobody would see them.
    const side = i % 2 ? 1 : -1, angle = side * (0.75 + rng.next() * 1.25), step = i % 3 ? [1.05, 0.16] : [0.78, 0.36], radius = step[0] - 0.04 + rng.next() * 0.05, tall = 0.07 + rng.next() * 0.15;
    const x = Math.sin(angle) * radius, z = -Math.cos(angle) * radius;
    candles.push(painted(place(new THREE.CylinderGeometry(0.03, 0.038, tall, 7), x, step[1] + tall / 2, z), "#cbbf9f"));
    candles.push(painted(place(new THREE.CylinderGeometry(0.055, 0.07, 0.014, 8), x, step[1] + 0.007, z), "#b3a788"));
    wicks.push({ x, y: step[1] + tall - 0.03, z });
  }
  group.add(solid(mergeGeometries(candles), wax));
  const lights = createFlames(wicks, shared, { high: false, size: 0.2 });
  group.add(lights);
  group.scale.setScalar(1.25);
  return { group, flames: [flames, lights], lamp: new THREE.Vector3(0, 2.3, -1.9), pose(time, state) { flames.visible = lights.visible = state !== "used"; } };
}

/** Links along a line laid over the chest, each turned a quarter from the last. */
function chainGeometry(path, color) {
  const curve = new THREE.CatmullRomCurve3(path.map((point) => new THREE.Vector3(...point))), count = Math.round(curve.getLength() / 0.082), links = [];
  const turn = new THREE.Quaternion(), roll = new THREE.Quaternion(), along = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i <= count; i++) {
    const at = curve.getPointAt(i / count);
    turn.setFromUnitVectors(along, curve.getTangentAt(i / count)).multiply(roll.setFromAxisAngle(along, i % 2 ? Math.PI / 2 : 0));
    links.push(painted(new THREE.TorusGeometry(0.04, 0.014, 5, 10).applyMatrix4(new THREE.Matrix4().compose(at, turn, new THREE.Vector3(1, 1.5, 1))), color));
  }
  return links;
}

const box = (w, h, d, tint, ...pose) => painted(place(new THREE.BoxGeometry(w, h, d), ...pose), tint);
const rod = (from, to, radius, tint, sides = 6) => {
  const a = new THREE.Vector3(...from), along = new THREE.Vector3(...to).sub(a), length = along.length();
  const pose = new THREE.Matrix4().compose(a.addScaledVector(along, 0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), along.normalize()), new THREE.Vector3(1, 1, 1));
  return painted(new THREE.CylinderGeometry(radius, radius * 1.08, length, sides).applyMatrix4(pose), tint);
};
const turned = (profile, tint, ...pose) => painted(place(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 14), ...pose), tint);

/**
 * An iron-bound chest. A sealed one is under crossed chains, which fall when the seal breaks, and its lid opens when the
 * guards are dead. Any other opens for whoever comes near.
 */
function createChest({ kind, stone, iron, wood, color, rng }) {
  const sealed = kind === "ambush", group = new THREE.Group(), wide = 1.36, deep = 0.84, tall = 0.52, radius = deep / 2, base = sealed ? 0.2 : 0.02;
  if (sealed) group.add(solid(stepGeometry(1.14, base, 0), stone));
  const plank = () => ["#5b3c26", "#6a4730", "#4f3420", "#614129"][rng.int(0, 3)];
  const body = [], straps = [], lid = [], bands = [];
  for (let i = 0; i < 4; i++) {
    const y = base + tall / 8 + i * tall / 4;
    for (const side of [-1, 1]) {
      body.push(box(wide, tall / 4 - 0.012, 0.06, plank(), 0, y, side * (deep / 2 - 0.03)));
      body.push(box(0.06, tall / 4 - 0.012, deep - 0.12, plank(), side * (wide / 2 - 0.03), y, 0));
    }
  }
  body.push(box(wide - 0.1, 0.05, deep - 0.1, "#1c120b", 0, base + 0.08, 0));
  // Everything on the lid is measured from its hinge at the back, which is the far side from the camera.
  for (let i = 0; i < 7; i++) {
    const angle = (i + 0.5) / 7 * Math.PI;
    lid.push(box(wide, 0.05, Math.PI * radius / 7 - 0.01, plank(), 0, Math.sin(angle) * (radius - 0.02), -radius - Math.cos(angle) * (radius - 0.02), angle - Math.PI / 2));
  }
  for (const side of [-1, 1]) lid.push(painted(place(new THREE.CylinderGeometry(radius - 0.05, radius - 0.05, 0.05, 20, 1, false, 0, Math.PI), side * (wide / 2 - 0.03), 0, -radius, 0, 0, Math.PI / 2), "#543722"));
  for (const x of [-wide / 2 + 0.05, -0.3, 0.3, wide / 2 - 0.05]) {
    for (const side of [-1, 1]) straps.push(box(0.1, tall + 0.02, 0.03, "#4b4440", x, base + tall / 2, side * (deep / 2 + 0.006)));
    bands.push(painted(place(new THREE.TorusGeometry(radius + 0.012, 0.03, 4, 18, Math.PI).scale(1, 1, 1.7), x, 0, -radius, 0, Math.PI / 2), "#4b4440"));
    for (const y of [0.09, tall - 0.08]) straps.push(painted(place(new THREE.SphereGeometry(0.022, 6, 5), x, base + y, -deep / 2 - 0.024), "#8c7c68"));
  }
  for (const y of [0.03, tall - 0.03]) for (const side of [-1, 1]) {
    straps.push(box(wide + 0.03, 0.06, 0.05, "#3f3935", 0, base + y, side * (deep / 2 - 0.01)), box(0.05, 0.06, deep + 0.03, "#3f3935", side * (wide / 2 - 0.01), base + y, 0));
  }
  straps.push(box(0.26, 0.24, 0.04, "#7d6238", 0, base + tall - 0.13, -deep / 2 - 0.02));
  const top = new THREE.Group();
  top.position.set(0, base + tall, radius);
  top.add(solid(mergeGeometries(lid), wood), solid(mergeGeometries(bands), iron));
  const chains = new THREE.Group(), high = base + tall, reach = radius + 0.05;
  const over = (from, to) => {
    const path = [[from * 1.18, 0.03, -0.95], [from, base + 0.12, -reach - 0.05]];
    for (let i = 0; i <= 6; i++) { const t = i / 6, angle = t * Math.PI; path.push([from + (to - from) * t, high + Math.sin(angle) * reach, -Math.cos(angle) * reach]); }
    return [...path, [to, base + 0.12, reach + 0.05], [to * 1.18, 0.03, 0.95]];
  };
  if (sealed) chains.add(solid(mergeGeometries([...chainGeometry(over(-0.52, 0.52), "#6e645c"), ...chainGeometry(over(0.52, -0.52), "#5c534d")]), iron));
  // The seal itself: a stone of light where the chains cross, over the lock.
  const shine = new THREE.MeshStandardMaterial({ name: "chest_gem", color, emissive: color, emissiveIntensity: 0.8, roughness: 0.25, metalness: 0.1, flatShading: true });
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.1).scale(1, 1, 0.6), shine), escaping = new THREE.Mesh(new THREE.BoxGeometry(wide - 0.08, 0.035, deep - 0.06), shine);
  gem.position.set(0, base + tall - 0.12, -deep / 2 - 0.06);
  escaping.position.y = base + tall;
  // Heaped a little to one side. It glows by itself, since no light reaches into a chest.
  const heap = (x, z) => base + tall - 0.2 + 0.13 * Math.exp(-((x - 0.12) ** 2) * 5 - z * z * 9), hoard = [];
  for (let i = 0; i < 150; i++) {
    const x = (rng.next() - 0.5) * (wide - 0.2), z = (rng.next() - 0.5) * (deep - 0.2);
    hoard.push(painted(place(new THREE.CylinderGeometry(0.042, 0.042, 0.012, 8), x, heap(x, z), z, (rng.next() - 0.5) * 1.1, 0, (rng.next() - 0.5) * 1.1), rng.pick(["#e0ad4e", "#c98f35", "#f0c672", "#a87428"])));
  }
  for (let i = 0; i < 7; i++) {
    const x = (rng.next() - 0.5) * (wide - 0.35), z = (rng.next() - 0.5) * (deep - 0.35);
    hoard.push(painted(place(new THREE.OctahedronGeometry(0.045 + rng.next() * 0.02), x, heap(x, z) + 0.03, z, i, i * 2, 0), rng.pick(["#b8322c", "#2f8f6b", "#3b62b5"])));
  }
  hoard.push(painted(place(new THREE.PlaneGeometry(wide - 0.12, deep - 0.12), 0, base + tall - 0.22, 0, -Math.PI / 2), "#5c3b12"));
  const gold = new THREE.Mesh(mergeGeometries(hoard), new THREE.MeshStandardMaterial({ name: "chest_gold", vertexColors: true, emissive: "#ff9c2e", emissiveIntensity: 0.16, roughness: 0.32, metalness: 0.75 }));
  group.add(solid(mergeGeometries(body), wood), solid(mergeGeometries(straps), iron), top, chains, gem, escaping, gold);
  if (!sealed) group.add(solid(mergeGeometries(coinsAround(rng, 16, 0.75, 0.6)), iron));
  let opened = null, begun = false;
  return { group, lamp: new THREE.Vector3(0, 2, -1.3), pose(time, state, full, away) {
    const used = state === "used", active = state === "active", open = used || (!sealed && (opened !== null || away < LID.near));
    // One that was already open when the zone was entered does not swing open again.
    opened = !open ? null : opened ?? (begun ? time : -Infinity);
    begun = true;
    const part = open ? Math.min(1, (time - opened) / LID.time) : 0;
    top.rotation.x = LID.open * (1 - (1 - part) ** 3);
    chains.visible = !state;
    gem.visible = sealed && !used;
    escaping.visible = active;
    gold.visible = open && full;
    shine.emissiveIntensity = active ? 2.6 + 0.9 * Math.sin(time * 6) : 0.7 + 0.25 * Math.sin(time * 1.6);
  } };
}

/** Coins lying where they rolled. */
const coinsAround = (rng, count, away, spread, y = 0.02) => Array.from({ length: count }, () => {
  const angle = rng.next() * Math.PI * 2, reach = away + rng.next() * spread;
  return painted(place(new THREE.CylinderGeometry(0.034, 0.034, 0.01, 9), Math.sin(angle) * reach, y + rng.next() * 0.01, Math.cos(angle) * reach, (rng.next() - 0.5) * 0.5, 0, (rng.next() - 0.5) * 0.5), rng.pick(["#c99a45", "#b5873a", "#8f7440"]));
});

/** Cloth from rows of points, creased by `fold`. `tint(u, v)` paints it. */
function clothGeometry(columns, rows, at, tint) {
  const geometry = new THREE.PlaneGeometry(1, 1, columns, rows).toNonIndexed(), { position, uv } = geometry.attributes, colors = new Float32Array(position.count * 3), paint = new THREE.Color();
  for (let i = 0; i < position.count; i++) {
    const u = uv.getX(i), v = uv.getY(i);
    position.setXYZ(i, ...at(u, v));
    paint.set(tint(u, v)).toArray(colors, i * 3);
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

const PLANKS = ["#5b3c26", "#6a4730", "#4f3420", "#614129"];

/** A pedlar's handcart, its wares laid out by lantern light in front of a stretched sailcloth. */
function createStall({ shared, iron, wood, wax, cloth, high, rng }) {
  const group = new THREE.Group(), boards = [], metal = [], soft = [], small = [], top = 0.86;
  // The cart stands sideways, one wheel towards whoever buys.
  for (let i = 0; i < 5; i++) boards.push(box(2.15, 0.05, 0.185, rng.pick(PLANKS), 0, top - 0.03, -0.38 + i * 0.19));
  for (const side of [-1, 1]) boards.push(box(2.2, 0.09, 0.07, "#4a3120", 0, top - 0.1, side * 0.43), box(0.07, 0.2, 0.92, "#543722", side * 1.09, top + 0.05, 0));
  boards.push(box(2.15, 0.2, 0.05, "#5a3d29", 0, top + 0.05, 0.46));
  for (const side of [-1, 1]) {
    const z = side * 0.56, x = 0.2, r = 0.46;
    boards.push(painted(place(new THREE.TorusGeometry(r - 0.03, 0.045, 5, 22), x, r, z), "#4d3422"));
    metal.push(painted(place(new THREE.TorusGeometry(r + 0.012, 0.018, 4, 22).scale(1, 1, 2.4), x, r, z), "#4b4440"));
    metal.push(painted(place(new THREE.CylinderGeometry(0.085, 0.085, 0.15, 10), x, r, z, Math.PI / 2), "#57504a"));
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + 0.2; boards.push(rod([x + Math.cos(a) * 0.06, r + Math.sin(a) * 0.06, z], [x + Math.cos(a) * (r - 0.04), r + Math.sin(a) * (r - 0.04), z], 0.022, "#5c4029", 5)); }
    boards.push(rod([1.0, top - 0.1, side * 0.36], [1.95, 0.5, side * 0.3], 0.034, "#5c4029"));
  }
  boards.push(rod([1.88, 0.5, -0.34], [1.88, 0.5, 0.34], 0.03, "#6a4730"), rod([-0.85, 0, -0.3], [-0.85, top - 0.1, -0.34], 0.04, "#4a3120"), rod([-0.85, 0, 0.3], [-0.85, top - 0.1, 0.34], 0.04, "#4a3120"), rod([1.7, 0, 0], [1.72, 0.56, 0], 0.034, "#4a3120"));

  // Posts and sailcloth behind, so that whoever stands there is seen against it.
  const posts = [[-1.3, 1.25], [1.35, 1.2]];
  for (const [x, z] of posts) boards.push(rod([x, 0, z], [x * 0.97, 2.42, z - 0.05], 0.042, "#523a27"));
  const patches = Array.from({ length: 4 }, () => [rng.next() * 0.8, 0.15 + rng.next() * 0.6, 0.1 + rng.next() * 0.1, 0.12 + rng.next() * 0.1, rng.pick(["#5b5a41", "#6b5540", "#4d4a3c"])]);
  soft.push(clothGeometry(22, 14, (u, v) => {
    const sag = Math.sin(u * Math.PI), y = 0.12 + v * (2.2 - sag * 0.24) + (v < 0.05 ? Math.sin(u * 23) * 0.05 : 0);
    return [-1.27 + u * 2.59, y, 1.2 + Math.sin(u * 17 + v * 2) * 0.035 * (1 - v * 0.6) + sag * 0.14 * (1 - v)];
  }, (u, v) => patches.find(([x, y, w, h]) => u > x && u < x + w && v > y && v < y + h)?.[4] ?? (v < 0.1 ? "#4c4536" : (Math.floor(u * 9) % 2 ? "#746a50" : "#6b6149"))));

  // A cloth of the trade over the counter, with a worn gold hem.
  const hang = 0.5;
  soft.push(clothGeometry(16, 16, (u, v) => {
    const x = -0.98 + u * 1.2, run = v * (0.9 + hang), across = Math.min(run, 0.9), down = Math.max(0, run - 0.9);
    return [x, top + 0.006 - down + (down ? 0 : 0.004 * Math.sin(u * 20 + v * 9)), 0.43 - across - (down ? 0.035 + 0.03 * Math.sin(u * 15) * (down / hang) : 0)];
  }, (u, v) => (v > 0.93 || u < 0.05 || u > 0.95 ? "#8a6c36" : v > 0.88 ? "#1d2b25" : "#27443a")));
  soft.push(clothGeometry(66, 28, (u, v) => [-1.15 + u * 2.2, 0.035 + 0.008 * Math.sin(u * 14 + v * 5), -0.95 - v * 0.95 + 0.03 * Math.sin(u * 9)],
    (u, v) => { const edge = Math.min(u * 2.2, (1 - u) * 2.2, v * 0.95, (1 - v) * 0.95); return edge < 0.05 ? "#4c4234" : edge < 0.12 ? "#7a5c33" : edge < 0.17 ? "#3a1c18" : Math.abs(Math.abs(u - 0.5) * 2.2 + Math.abs(v - 0.5) * 1.2 - 0.3) < 0.035 ? "#7a5c33" : "#5a2a22"; }));

  // The scales, which are also its mark on the map.
  const sx = -0.42, sz = -0.02, arm = 0.27, high0 = top + 0.5;
  metal.push(turned([[0, 0], [0.12, 0], [0.12, 0.02], [0.03, 0.05], [0.018, 0.1], [0.015, 0.5], [0.028, 0.52], [0, 0.56]], "#a5843f", sx, top, sz));
  metal.push(rod([sx - arm, high0 - 0.02, sz], [sx + arm, high0 + 0.02, sz], 0.011, "#a5843f"));
  for (const side of [-1, 1]) {
    const x = sx + side * arm, y = high0 + side * 0.02, low = y - 0.27;
    for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2; metal.push(rod([x, y, sz], [x + Math.sin(a) * 0.085, low, sz + Math.cos(a) * 0.085], 0.004, "#8a6c36", 3)); }
    metal.push(turned([[0, -0.03], [0.06, -0.022], [0.095, 0], [0.09, 0.004], [0, -0.018]], "#b08d45", x, low, sz));
  }
  metal.push(...coinsAround(rng, 14, 0, 0.14, top + 0.012).map((coin) => coin.translate(-0.12, 0, -0.26)));

  // Bottles, books, a roll of maps and blades: what others no longer needed.
  const bottle = [[0, 0], [0.055, 0], [0.065, 0.03], [0.062, 0.12], [0.022, 0.17], [0.02, 0.22], [0.028, 0.225], [0, 0.23]];
  for (const [x, z, tint, size] of [[-0.88, 0.24, "#2f6e58", 1], [-0.72, 0.3, "#7d2f28", 0.85], [-0.86, 0.06, "#3d5f86", 0.75], [-0.6, 0.27, "#8a6a28", 1.1]]) small.push(turned(bottle.map(([r, y]) => [r * size, y * size]), tint, x, top + 0.008, z));
  [["#5a2a22", 0.3, 0.1], ["#2d3f45", 0.27, -0.2], ["#6a5a3a", 0.24, 0.35]].forEach(([tint, w, turn], i) => small.push(box(w, 0.052, 0.2, tint, 0.42, top + 0.026 + i * 0.054, 0.2, 0, turn), box(w - 0.02, 0.036, 0.19, "#b9ab88", 0.425, top + 0.026 + i * 0.054, 0.193, 0, turn)));
  for (let i = 0; i < 4; i++) small.push(painted(place(new THREE.CylinderGeometry(0.028, 0.028, 0.42, 8), 0.72 + (i % 3) * 0.06, top + 0.03 + (i === 3 ? 0.05 : 0), 0.18, Math.PI / 2, 0, 0.15 * (i - 1)), i % 2 ? "#b3a27c" : "#a08e69"));
  for (const [x, turn] of [[0.42, 0.5], [0.6, 0.35], [0.8, 0.62]]) metal.push(box(0.035, 0.012, 0.42, "#99979a", x, top + 0.01, -0.2, 0, turn), box(0.13, 0.018, 0.024, "#7d6238", x - Math.sin(turn) * 0.2, top + 0.012, -0.2 - Math.cos(turn) * 0.2, 0, turn), box(0.028, 0.022, 0.11, "#35241a", x - Math.sin(turn) * 0.26, top + 0.012, -0.2 - Math.cos(turn) * 0.26, 0, turn));

  // The load that did not fit: a barrel, two crates and a sack.
  const barrel = [[0, 0], [0.24, 0], [0.29, 0.18], [0.31, 0.36], [0.29, 0.54], [0.24, 0.72], [0.22, 0.7], [0, 0.69]];
  boards.push(turned(barrel, "#59402b", 1.42, 0, 0.72));
  for (const y of [0.1, 0.24, 0.48, 0.62]) metal.push(painted(place(new THREE.TorusGeometry(0.262 + 0.05 * Math.sin(y / 0.72 * Math.PI), 0.014, 4, 18).scale(1, 1, 1.8), 1.42, y, 0.72, Math.PI / 2), "#4b4440"));
  for (const [x, y, z, size, turn] of [[-1.38, 0, 0.62, 0.56, 0.25], [-1.34, 0.56, 0.66, 0.4, -0.3]]) {
    for (let i = 0; i < 4; i++) boards.push(box(size, size / 4 - 0.012, size, PLANKS[(i + Math.round(y * 3)) % 4], x, y + size / 8 + i * size / 4, z, 0, turn));
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) boards.push(painted(place(new THREE.BoxGeometry(0.06, size + 0.015, 0.06).translate(a * size / 2, 0, b * size / 2), x, y + size / 2, z, 0, turn), "#442c1c"));
  }
  soft.push(turned([[0, 0], [0.2, 0.01], [0.26, 0.12], [0.24, 0.3], [0.13, 0.42], [0.05, 0.46], [0.1, 0.55], [0, 0.52]], "#83745a", 1.02, 0, 1.0));

  // One lantern on a hook, one among the wares.
  const lanterns = [[-1.06, 1.83, 0.28, 1], [0.98, top + 0.02, -0.3, 0.72]];
  metal.push(rod([-1.27, 2.3, 1.18], [-1.06, 2.36, 0.26], 0.017, "#3f3935"), rod([-1.06, 2.36, 0.28], [-1.06, 2.2, 0.28], 0.007, "#3f3935", 4));
  for (const [x, y, z, size] of lanterns) {
    metal.push(turned([[0, 0], [0.1, 0], [0.1, 0.025], [0, 0.03]].map(([r, h]) => [r * size, h * size]), "#3f3935", x, y, z));
    metal.push(turned([[0.115, 0.25], [0.1, 0.275], [0.035, 0.34], [0.02, 0.37], [0, 0.37]].map(([r, h]) => [r * size, h * size]), "#3f3935", x, y, z));
    for (let i = 0; i < 4; i++) { const a = (i + 0.5) / 4 * Math.PI * 2; metal.push(rod([x + Math.sin(a) * 0.088 * size, y, z + Math.cos(a) * 0.088 * size], [x + Math.sin(a) * 0.088 * size, y + 0.26 * size, z + Math.cos(a) * 0.088 * size], 0.007 * size, "#3f3935", 4)); }
    small.push(painted(place(new THREE.CylinderGeometry(0.03 * size, 0.035 * size, 0.09 * size, 7), x, y + 0.07 * size, z), "#cbbf9f"));
  }
  const lights = createFlames(lanterns.map(([x, y, z, size]) => ({ x, y: y + 0.08 * size, z })), shared, { high: false, size: 0.36, power: 0.9 });
  group.add(solid(mergeGeometries(boards), wood), solid(mergeGeometries(metal), iron), solid(mergeGeometries(soft), cloth), solid(mergeGeometries(small), wax), lights);
  return { group, flames: [lights], lamp: new THREE.Vector3(-0.7, 1.9, -0.55), pose() {} };
}

/** The seal is this far across at a scale of one, in metres from its middle to the outer groove. */
const GROOVE = 2.4;
const joined = (parts) => mergeGeometries(parts.map((geometry) => geometry.index ? geometry.toNonIndexed() : geometry));

/** Stones on a circle, each a little out of line. */
const circleOf = (rng, count, radius, [w, h, d]) => Array.from({ length: count }, (_, i) => {
  const angle = i / count * Math.PI * 2, away = radius + (rng.next() - 0.5) * 0.12, tilt = () => (rng.next() - 0.5) * 0.08;
  return place(new THREE.BoxGeometry(w * (0.86 + rng.next() * 0.14), h, d), Math.sin(angle) * away, h * (0.1 + rng.next() * 0.3), Math.cos(angle) * away, tilt(), angle + tilt(), tilt());
});

/** A kerb and candles on it, all burning. They go out together when somebody is struck. */
function createRingOfCandles({ shared, stone, wax, rng }) {
  const group = new THREE.Group(), radius = 3.7, candles = [], wicks = [];
  group.add(solid(joined(circleOf(rng, 26, radius, [0.8, 0.16, 0.32])), stone));
  for (let i = 0; i < 26; i++) for (let j = rng.int(0, 2); j > 0; j--) {
    const angle = (i + rng.next() * 0.7) / 26 * Math.PI * 2, away = radius + (rng.next() - 0.5) * 0.2, tall = 0.1 + rng.next() * 0.2, x = Math.sin(angle) * away, z = Math.cos(angle) * away;
    candles.push(turned([[0, tall], [0.035, tall], [0.042, 0.03], [0.09, 0.012], [0.09, 0]], "#cbbf9f", x, 0.13, z));
    wicks.push({ x, y: 0.11 + tall, z });
  }
  group.add(solid(joined(candles), wax));
  const lights = createFlames(wicks, shared, { high: false, size: 0.26 });
  group.add(lights);
  return { group, flames: [lights], lamp: new THREE.Vector3(0, 1.6, -0.5), carved: radius - 0.5, pose(time, state, full, away, trial) { lights.visible = !trial?.lost; } };
}

/** A brazier on three legs. Pale stones mark how far its light will reach. */
function createVigil({ shared, stone, iron, high, rng }) {
  const group = new THREE.Group(), parts = [];
  group.add(solid(joined([stepGeometry(0.78, 0.16, 0), ...circleOf(rng, 18, VIGIL.radius, [0.7, 0.14, 0.3])]), stone));
  parts.push(turned([[0, 0.02], [0.2, 0], [0.42, 0.12], [0.52, 0.3], [0.56, 0.31], [0.55, 0.36], [0.47, 0.35], [0.36, 0.2], [0, 0.16]], "#4d4238", 0, 0.92, 0));
  for (let i = 0; i < 3; i++) {
    const angle = i / 3 * Math.PI * 2 + 0.5, x = Math.sin(angle), z = Math.cos(angle);
    parts.push(rod([x * 0.52, 0.14, z * 0.52], [x * 0.3, 0.74, z * 0.3], 0.035, "#3a3432"), rod([x * 0.3, 0.74, z * 0.3], [x * 0.52, 1.24, z * 0.52], 0.03, "#3a3432"));
  }
  for (let i = 0; i < 18; i++) {
    const angle = i * 2.4, away = 0.42 * Math.sqrt(i / 18);
    parts.push(painted(place(new THREE.IcosahedronGeometry(0.09 + rng.next() * 0.04, 0), Math.sin(angle) * away, 1.17 + rng.next() * 0.04, Math.cos(angle) * away, i, i * 2, 0), i % 3 ? "#17130f" : "#3a2116"));
  }
  group.add(solid(joined(parts), iron));
  const flames = createFlames([{ x: 0, y: 1.16, z: 0 }, { x: 0.14, y: 1.14, z: -0.12, scale: 0.7 }, { x: -0.16, y: 1.14, z: -0.06, scale: 0.75 }], shared, { high, size: 1.5, power: 0.6 });
  group.add(flames);
  return { group, flames: [flames], lamp: new THREE.Vector3(0, 2.4, -0.6), carved: VIGIL.radius, pose(time, state, full, away, trial) {
    const burns = state === "active" ? Math.max(0.12, (trial?.flame ?? VIGIL.alone) / VIGIL.alone) : state === "used" && !trial?.lost ? 0.7 : 0;
    flames.visible = burns > 0;
    flames.userData.setStrength(0.35 + 0.65 * burns);
  } };
}

/** A bell in a frame of old beams, hung low enough to be rung by hand. */
function createBell({ stone, iron, wood }) {
  const group = new THREE.Group(), swing = new THREE.Group(), beams = [];
  group.add(solid(stepGeometry(1.2, 0.18, 0), stone));
  for (const side of [-1, 1]) {
    beams.push(box(0.2, 2.1, 0.2, "#3d2c1f", side * 0.86, 1.2, 0), box(0.2, 0.16, 1.2, "#45321f", side * 0.86, 0.26, 0));
    for (const end of [-1, 1]) beams.push(rod([side * 0.86, 0.3, end * 0.52], [side * 0.86, 1.25, end * 0.06], 0.055, "#3a2a1d"));
  }
  beams.push(box(2.3, 0.22, 0.24, "#45321f", 0, 2.28, 0));
  group.add(solid(joined(beams), wood));
  swing.add(solid(joined([turned([[0, 0], [0.12, 0], [0.24, -0.08], [0.3, -0.3], [0.35, -0.62], [0.5, -0.86], [0.52, -0.94], [0.46, -0.93], [0.31, -0.66], [0.24, -0.3], [0, -0.12]], "#575239"),
    rod([0, 0.16, 0], [0, -0.04, 0], 0.06, "#3a3432"), rod([0, -0.1, 0], [0, -0.92, 0], 0.025, "#3a3432"), painted(place(new THREE.SphereGeometry(0.085, 10, 8), 0, -0.95, 0), "#3a3432")]), iron));
  swing.position.y = 2.02;
  group.add(swing);
  let rung = -Infinity, before = null;
  return { group, lamp: new THREE.Vector3(0, 1.9, -1.4), pose(time, state) {
    // One that was rung before the zone was drawn hangs still.
    if (state === "active" && before === "waiting") rung = time;
    before = state ?? "waiting";
    const since = time - rung;
    swing.rotation.x = since < 9 ? 0.55 * Math.sin(since * 3.4) * Math.exp(-since * 0.4) : 0;
  } };
}

/** The pack of someone who will not need it, under a shaft of light that shows it across a room. */
export function createSpoils({ shared, iron, cloth, ring }) {
  const group = new THREE.Group(), glow = new THREE.Color("#f0a93c"), leather = "#5e3f28", dark = "#3b2719";
  const bag = new THREE.SphereGeometry(0.27, 14, 10).scale(1.15, 0.82, 0.8), { position } = bag.attributes;
  for (let i = 0; i < position.count; i++) if (position.getY(i) < -0.12) position.setY(i, -0.12 + (position.getY(i) + 0.12) * 0.25);
  const flap = new THREE.SphereGeometry(0.285, 14, 6, 0, Math.PI * 2, 0, 1.15).scale(1.13, 0.84, 0.84);
  const soft = [painted(place(bag, 0, 0.14, 0, 0.12), leather), painted(place(flap, 0, 0.15, -0.01, -0.22), "#6d4a30"),
    painted(place(new THREE.CylinderGeometry(0.085, 0.085, 0.66, 12), 0, 0.36, 0.1, 0, 0.06, Math.PI / 2), "#6a614c"), painted(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0.24, 0.24, -0.02], [0.46, 0.06, -0.2], [0.34, 0.025, -0.48], [0.02, 0.025, -0.42], [-0.22, 0.07, -0.2]].map((p) => new THREE.Vector3(...p))), 26, 0.016, 5), dark)];
  for (const x of [-0.2, 0.2]) soft.push(painted(place(new THREE.TorusGeometry(0.09, 0.012, 5, 14), x, 0.36, 0.1, 0, Math.PI / 2), dark));
  const metal = [box(0.05, 0.06, 0.02, "#a5843f", -0.1, 0.18, -0.235), box(0.05, 0.06, 0.02, "#a5843f", 0.1, 0.18, -0.235),
    box(0.05, 0.014, 0.6, "#99979a", 0.45, 0.03, 0.05, 0, 0.7), box(0.2, 0.025, 0.035, "#7d6238", 0.64, 0.035, 0.27, 0, 0.7), box(0.032, 0.03, 0.15, dark, 0.7, 0.035, 0.34, 0, 0.7)];
  const shaft = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 3.4, 1, 1).translate(0, 1.7, 0), new THREE.ShaderMaterial({
    name: "spoils",
    ...GLOW, uniforms: { uTime: shared.uTime, uColor: { value: glow } },
    vertexShader: `varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 right = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0])), at = (modelMatrix * vec4(0.0, position.y, 0.0, 1.0)).xyz + right * position.x;
        gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
      }`,
    fragmentShader: /* glsl */`varying vec2 vUv; uniform float uTime; uniform vec3 uColor; ${NOISE}
      void main() {
        float across = abs(vUv.x - 0.5) * 2.0, core = pow(max(0.0, 1.0 - across), 3.0), haze = pow(max(0.0, 1.0 - across), 1.4);
        float dust = 0.65 + 0.7 * noise2(vec2(vUv.x * 7.0, vUv.y * 5.0 - uTime * 0.22));
        float fade = pow(1.0 - vUv.y, 1.7) * smoothstep(0.0, 0.05, vUv.y);
        gl_FragColor = vec4(uColor * (core * 0.55 + haze * 0.16) * dust * fade, 0.0);
        ${OUTPUT}
      }`,
  }));
  shaft.renderOrder = 9;
  shaft.frustumCulled = false;
  group.add(solid(mergeGeometries(soft), cloth), solid(mergeGeometries(metal), iron), shaft, ring);
  return group;
}

/** The blades of everyone who tried, standing where they fell around the one who beat them. */
function createChallengers({ iron, rng }) {
  const group = new THREE.Group(), blades = [], count = 9;
  for (let i = 0; i < count; i++) {
    const angle = (i + rng.next() * 0.55) / count * Math.PI * 2, away = 2.5 + rng.next() * 1.1, tall = 0.7 + rng.next() * 0.35, broken = rng.chance(0.3);
    const lean = new THREE.Matrix4().compose(new THREE.Vector3(Math.sin(angle) * away, 0, Math.cos(angle) * away),
      new THREE.Quaternion().setFromEuler(new THREE.Euler((rng.next() - 0.5) * 0.6, rng.next() * Math.PI, (rng.next() - 0.5) * 0.6)), new THREE.Vector3(1, 1, 1));
    const parts = [painted(place(new THREE.CylinderGeometry(0.045, 0.035, tall, 4).scale(1, 1, 0.3), 0, tall / 2 - 0.06, 0), "#8d8a86")];
    if (!broken) {
      parts.push(painted(place(new THREE.BoxGeometry(0.3, 0.035, 0.05), 0, tall - 0.05, 0), "#6b5535"));
      parts.push(painted(place(new THREE.CylinderGeometry(0.02, 0.024, 0.2, 6), 0, tall + 0.06, 0), "#3a2a20"));
      parts.push(painted(place(new THREE.SphereGeometry(0.035, 8, 6), 0, tall + 0.18, 0), "#6b5535"));
    }
    for (const part of parts) blades.push(part.applyMatrix4(lean));
  }
  group.add(solid(mergeGeometries(blades), iron));
  return { group, lamp: new THREE.Vector3(0, 1.3, 0), pose() {} };
}

const BUILD = { shrine: createShrine, ambush: createChest, champion: createChallengers, ring: createRingOfCandles, vigil: createVigil, bell: createBell, treasure: createChest, shop: createStall };

/**
 * A place of a zone with something solid on it: an event, the treasure or the merchant. `update` gets the state from the
 * saved zone, undefined until it begins, whether a chest still holds something and how far away the hero is.
 */
export function createSite({ id, kind, cell }, seed, { shared, ...stuff }) {
  const color = LIGHT[kind], point = worldAt(cell), { seal, strength } = CARVED.includes(kind) ? createSeal(color, shared) : {};
  const { group, lamp, flames = [], carved, pose } = BUILD[kind]({ kind, shared, color, rng: createRng(`${seed}:${id}:site`), ...stuff });
  if (seal) group.add(seal);
  seal?.scale.multiplyScalar((carved ?? GROOVE) / GROOVE / group.scale.x);
  group.position.set(point.x, 0, point.z);
  Object.assign(group.userData, { color, lamp: lamp.add(group.position), flames, update(time, { state, full = false, away = Infinity, trial }) {
    if (seal) strength.value = state === "used" ? 0 : state === "active" ? 2.4 + 0.5 * Math.sin(time * 5) : 1;
    pose(time, state, full, away, trial);
  } });
  return group;
}

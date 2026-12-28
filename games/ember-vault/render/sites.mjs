import * as THREE from "../vendor/three/three.module.js";
import { mergeGeometries } from "../vendor/three/addons/utils/BufferGeometryUtils.js";
import { createRng } from "../../../template/src/procgen/index.js";
import { worldAt } from "../zone.mjs";
import { NOISE } from "./materials.mjs";
import { createFlames, GLOW, OUTPUT, painted, place } from "./props.mjs";

/** What each event glows with, on its stones and as a light on everything around it. */
const LIGHT = { shrine: "#63dfeb", ambush: "#c198ff", champion: "#ffd27a" };
/** Seconds the lid takes to swing open, and how far it goes. */
const LID = { time: 0.7, open: 1.9 };

/** A carved ring in the paving, worn away in places. Its light says whether the event still waits. */
function createSeal(color, shared) {
  const strength = { value: 1 };
  const seal = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 5.2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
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

/** An iron-bound chest under crossed chains. The chains fall when the seal breaks, and the lid opens when its guards are dead. */
function createSealedChest({ stone, iron, wood, color, rng }) {
  const group = new THREE.Group(), wide = 1.36, deep = 0.84, tall = 0.52, radius = deep / 2, base = 0.2;
  group.add(solid(stepGeometry(1.14, base, 0), stone));
  const box = (w, h, d, tint, ...pose) => painted(place(new THREE.BoxGeometry(w, h, d), ...pose), tint);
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
  for (const y of [0.03, tall - 0.03]) straps.push(box(wide + 0.03, 0.06, deep + 0.03, "#3f3935", 0, base + y, 0));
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
  chains.add(solid(mergeGeometries([...chainGeometry(over(-0.52, 0.52), "#6e645c"), ...chainGeometry(over(0.52, -0.52), "#5c534d")]), iron));
  // The seal itself: a stone of light where the chains cross, over the lock.
  const shine = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.8, roughness: 0.25, metalness: 0.1, flatShading: true });
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.1).scale(1, 1, 0.6), shine), escaping = new THREE.Mesh(new THREE.BoxGeometry(wide - 0.08, 0.035, deep - 0.06), shine);
  gem.position.set(0, base + tall - 0.12, -deep / 2 - 0.06);
  escaping.position.y = base + tall;
  const gold = new THREE.Mesh(new THREE.PlaneGeometry(wide - 0.14, deep - 0.14).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: "#8a5c1c", emissive: "#ffb347", emissiveIntensity: 1.5, roughness: 0.6 }));
  gold.position.y = base + tall - 0.16;
  group.add(solid(mergeGeometries(body), wood), solid(mergeGeometries(straps), iron), top, chains, gem, escaping, gold);
  let opened = null, begun = false;
  return { group, lamp: new THREE.Vector3(0, 2, -1.3), pose(time, state, full) {
    const used = state === "used", active = state === "active";
    // One that was already open when the zone was entered does not swing open again.
    opened = !used ? null : opened ?? (begun ? time : -Infinity);
    begun = true;
    const part = used ? Math.min(1, (time - opened) / LID.time) : 0;
    top.rotation.x = LID.open * (1 - (1 - part) ** 3);
    chains.visible = !state;
    gem.visible = !used;
    escaping.visible = active;
    gold.visible = used && full;
    shine.emissiveIntensity = active ? 2.6 + 0.9 * Math.sin(time * 6) : 0.7 + 0.25 * Math.sin(time * 1.6);
  } };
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

const BUILD = { shrine: createShrine, ambush: createSealedChest, champion: createChallengers };

/**
 * One event as it stands in the zone: solid things on a carved ring. `update` gets the state from the saved zone,
 * undefined until it begins, and `full` while a chest still holds what was won.
 */
export function createEventSite(event, seed, { shared, ...stuff }) {
  const color = LIGHT[event.kind], point = worldAt(event.cell), { seal, strength } = createSeal(color, shared);
  const { group, lamp, flames = [], pose } = BUILD[event.kind]({ shared, color, rng: createRng(`${seed}:${event.id}:site`), ...stuff });
  seal.scale.divideScalar(group.scale.x);
  group.add(seal);
  group.position.set(point.x, 0, point.z);
  Object.assign(group.userData, { color, lamp: lamp.add(group.position), flames, update(time, state, full = false) {
    strength.value = state === "used" ? 0 : state === "active" ? 2.4 + 0.5 * Math.sin(time * 5) : 1;
    pose(time, state, full);
  } });
  return group;
}

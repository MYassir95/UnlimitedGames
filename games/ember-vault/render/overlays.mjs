import * as THREE from "../vendor/three/three.module.js";
import { overheadHeight, windupState } from "../visuals.mjs";
import { NOISE } from "./materials.mjs";

const flat = (color, extra = {}) => new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, depthTest: false, fog: false, ...extra });

const EDGE = 0.18, ROUND = 72;

function arc(radius, from, to, steps, [x, z] = [0, 0]) {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const angle = from + (to - from) * i / steps;
    return [x + Math.sin(angle) * radius, z + Math.cos(angle) * radius];
  });
}

/** Splits an attack shape into pieces: `loops` are its borders, `fans` triangles as [x, z, share of the way to the edge]. */
function pieces(shape) {
  const fan = (tip, rim) => rim.slice(1).flatMap((point, i) => [[...tip, 0], [...rim[i], 1], [...point, 1]]);
  if (shape.type === "circle") return (shape.points ?? [[0, 0]]).map((point) => {
    const rim = arc(shape.radius, 0, Math.PI * 2, ROUND, point);
    return { triangles: fan(point, rim), loops: [rim.slice(1)] };
  });
  if (shape.type === "cone") {
    const rim = arc(shape.radius, -shape.angle / 2, shape.angle / 2, ROUND);
    return [{ triangles: fan([0, 0], rim), loops: [[[0, 0], ...rim]] }];
  }
  if (shape.type === "ring") {
    const near = arc(shape.inner, 0, Math.PI * 2, ROUND), far = arc(shape.outer, 0, Math.PI * 2, ROUND);
    return [{ loops: [far.slice(1), near.slice(1).reverse()], triangles: far.slice(1).flatMap((point, i) => [
      [...near[i], 0], [...far[i], 1], [...point, 1], [...near[i], 0], [...point, 1], [...near[i + 1], 0]]) }];
  }
  return (shape.turns ?? [0]).map((turn) => {
    const c = Math.cos(turn), s = Math.sin(turn), half = shape.width / 2;
    const at = (x, z) => [x * c + z * s, z * c - x * s];
    const [a, b, d, e] = [at(-half, 0), at(-half, shape.length), at(half, shape.length), at(half, 0)];
    return { loops: [[a, b, d, e]], triangles: [[...a, 0], [...b, 1], [...d, 1], [...a, 0], [...d, 1], [...e, 0]] };
  });
}

/**
 * A border strip just inside a loop, as [x, z, share of the way along the loop, share of the way across the strip].
 * Loops run clockwise seen from above, holes the other way.
 */
function border(loop) {
  const inner = loop.map(([x, z], i) => {
    const [px, pz] = loop.at(i - 1), [nx, nz] = loop[(i + 1) % loop.length];
    const a = Math.hypot(x - px, z - pz), b = Math.hypot(nx - x, nz - z);
    const ax = (z - pz) / a, az = (px - x) / a, bx = (nz - z) / b, bz = (x - nx) / b, scale = EDGE / (1 + ax * bx + az * bz);
    return [x + (ax + bx) * scale, z + (az + bz) * scale];
  });
  const along = [0];
  for (const [i, [x, z]] of loop.entries()) {
    const [nx, nz] = loop[(i + 1) % loop.length];
    along.push(along[i] + Math.hypot(nx - x, nz - z));
  }
  return loop.flatMap((point, i) => {
    const j = (i + 1) % loop.length, from = along[i] / along.at(-1), to = along[i + 1] / along.at(-1);
    return [[...point, from, 0], [...loop[j], to, 0], [...inner[j], to, 1], [...point, from, 0], [...inner[j], to, 1], [...inner[i], from, 1]];
  });
}

/** Ground geometry for an attack shape, facing +z like the shape itself. Its outline is exactly the area that is hit. */
export function warningGeometry(shape) {
  const parts = pieces(shape), area = new THREE.BufferGeometry(), edge = new THREE.BufferGeometry();
  const triangles = parts.flatMap((part) => part.triangles), strips = parts.flatMap(({ loops }) => loops.flatMap(border));
  area.setAttribute("position", new THREE.Float32BufferAttribute(triangles.flatMap(([x, z]) => [x, 0, z]), 3));
  area.setAttribute("share", new THREE.Float32BufferAttribute(triangles.map(([, , share]) => share), 1));
  edge.setAttribute("position", new THREE.Float32BufferAttribute(strips.flatMap(([x, z]) => [x, 0, z]), 3));
  edge.setAttribute("strip", new THREE.Float32BufferAttribute(strips.flatMap(([, , along, across]) => [along, across]), 2));
  area.userData.size = triangles.reduce((sum, [x, z], i) => {
    if (i % 3) return sum;
    const [[bx, bz], [cx, cz]] = [triangles[i + 1], triangles[i + 2]];
    return sum + Math.abs((bx - x) * (cz - z) - (bz - z) * (cx - x)) / 2;
  }, 0);
  return { area, edge };
}

/**
 * The ground splits and glows. The cracks only smoulder until the cue to dodge, then they ignite. The burning part
 * spreads out from the attacker and reaches the border at the moment of the hit.
 */
const areaMaterial = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide,
  uniforms: { uFill: { value: 0 }, uNear: { value: 0 }, uCued: { value: 0 }, uFlash: { value: 0 }, uTime: { value: 0 } },
  vertexShader: "attribute float share; varying float vShare; varying vec2 vGround; void main() { vShare = share; vGround = (modelMatrix * vec4(position, 1.0)).xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
  fragmentShader: `uniform float uFill, uNear, uCued, uFlash, uTime; varying float vShare; varying vec2 vGround; ${NOISE} void main() {
    float reached = smoothstep(uFill + 0.012, uFill - 0.012, vShare), front = reached * smoothstep(uFill - 0.16, uFill, vShare);
    vec2 bent = vGround + 0.35 * vec2(noise2(vGround * 1.7), noise2(vGround * 1.7 + 9.0));
    float vein = min(abs(noise2(bent * 1.5) - 0.5), abs(noise2(bent * 2.9 + 5.0) - 0.5) * 1.25);
    float crack = smoothstep(0.075, 0.012, vein), heat = 0.75 + 0.25 * sin(uTime * 5.0 + bent.x * 3.0 + bent.y * 2.0);
    vec4 smoulder = vec4(mix(vec3(0.3, 0.02, 0.008), vec3(0.8, 0.09, 0.02), crack * (0.4 + 0.6 * uNear)), 0.36 + 0.1 * uNear + 0.2 * crack);
    vec3 ahead = mix(vec3(0.55, 0.045, 0.012), vec3(1.2, 0.2, 0.04), crack);
    vec3 struck = mix(vec3(0.85, 0.085, 0.02), vec3(2.6, 0.75, 0.16) * heat, crack) + vec3(1.3, 0.3, 0.06) * front;
    vec4 burning = vec4(mix(ahead, struck, reached), mix(0.56 + 0.2 * crack, 0.7 + 0.28 * max(crack, front), reached));
    gl_FragColor = mix(mix(smoulder, burning, uCued), vec4(2.4, 1.5, 0.7, 0.9), uFlash);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }` });

/**
 * The countdown to the cue: a hot seam runs both ways round a dim border, at the same pace for every attack, and is
 * still a third open when the border snaps thick and solid. `uCrowd` keeps ordinary enemies' solid borders thinner
 * and darker, as several often overlap.
 */
const edgeMaterial = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide,
  uniforms: { uGap: { value: 1 }, uCued: { value: 0 }, uFlash: { value: 0 }, uCrowd: { value: 0 } },
  vertexShader: "attribute vec2 strip; varying vec2 vStrip; void main() { vStrip = strip; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
  fragmentShader: `uniform float uGap, uCued, uFlash, uCrowd; varying vec2 vStrip; void main() {
    float far = abs(vStrip.x * 2.0 - 1.0), run = 1.0 - uGap, seam = max(uCued, step(far, run)), tip = seam * (1.0 - uCued) * smoothstep(run - 0.07, run, far);
    if (vStrip.y > mix(mix(0.4, 0.7, seam), mix(1.0, 0.6, uCrowd), uCued)) discard;
    vec3 color = mix(vec3(0.75, 0.09, 0.025), mix(vec3(1.6, 0.42, 0.08), vec3(1.9, 0.62, 0.16) * mix(1.0, 0.8, uCrowd), uCued), seam) + vec3(1.2, 0.9, 0.5) * max(tip, uFlash);
    gl_FragColor = vec4(color, mix(0.6, mix(1.0, 0.8, uCrowd * uCued), seam));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }` });

/** Health bars, the glint over an attacker and the ground warnings. They draw after combat effects so nothing can cover them. */
export function createOverlays() {
  const object = new THREE.Group(), entries = [], grounds = [], shapes = new Map();
  const bar = new THREE.PlaneGeometry(1, 1);
  // A drawn blade catching the light: a tall four-pointed star.
  const mark = new THREE.ShapeGeometry(new THREE.Shape([[0, 0.26], [0.045, 0.045], [0.17, 0], [0.045, -0.045], [0, -0.26], [-0.045, -0.045], [-0.17, 0], [-0.045, 0.045]].map(([x, y]) => new THREE.Vector2(x, y))));
  const paints = {
    frame: flat("#0b0809", { opacity: 0.86 }), health: flat("#8f1d17"),
    mark: flat("#ffe2b0"), shade: flat("#c2280c", { opacity: 0.85 }),
  };
  const mesh = (geometry, paint, order, parent) => {
    const item = new THREE.Mesh(geometry, paints[paint]);
    item.renderOrder = order;
    parent.add(item);
    return item;
  };
  const make = () => {
    const root = new THREE.Group(), board = new THREE.Group(), warning = new THREE.Group();
    const entry = { root, board, warning,
      frame: mesh(bar, "frame", 34, board), health: mesh(bar, "health", 35, board) };
    mesh(mark, "shade", 36, warning).scale.set(1.5, 1.2, 1);
    mesh(mark, "mark", 37, warning);
    root.add(board, warning);
    object.add(root);
    entries.push(entry);
    return entry;
  };
  const makeGround = () => {
    const root = new THREE.Group(), area = new THREE.Mesh(undefined, areaMaterial()), edge = new THREE.Mesh(undefined, edgeMaterial());
    area.renderOrder = 30;
    edge.renderOrder = 31;
    root.add(area, edge);
    root.position.y = 0.06;
    object.add(root);
    grounds.push({ root, area, edge });
    return grounds.at(-1);
  };
  /** Drawn for every wind-up, whether or not its owner is on screen. */
  function drawGround(attacks, time) {
    let used = 0;
    for (const state of attacks) {
      const { active, fill, cueIn, cued, flash } = windupState(state);
      if (!active) continue;
      const { x, z, dx, dz, shape } = state.area, ground = grounds[used++] ?? makeGround();
      if (!shapes.has(shape)) shapes.set(shape, warningGeometry(shape));
      const { area, edge } = shapes.get(shape);
      ground.root.visible = true;
      ground.root.position.x = x;
      ground.root.position.z = z;
      ground.root.rotation.y = Math.atan2(dx, dz);
      ground.area.geometry = area;
      const { uniforms } = ground.area.material, lines = ground.edge.material.uniforms;
      uniforms.uFill.value = fill;
      uniforms.uTime.value = time;
      uniforms.uCued.value = lines.uCued.value = Number(cued);
      lines.uGap.value = 1 / 3 + 0.45 * Math.min(1, cueIn / 0.6);
      uniforms.uNear.value = 1 - lines.uGap.value;
      // The larger the area, the fainter its flash, so none of them lights up the whole screen.
      uniforms.uFlash.value = flash * (state.boss ? 0.6 : 0.25) * Math.min(1, Math.sqrt(12 / area.userData.size));
      lines.uFlash.value = flash * (state.boss ? 1 : 0.3);
      lines.uCrowd.value = state.boss ? 0 : 1;
      ground.edge.geometry = edge;
    }
    for (let i = used; i < grounds.length; i++) grounds[i].root.visible = false;
  }
  return {
    object,
    update(enemies, camera, attacks = [], time = 0) {
      drawGround(attacks, time);
      let used = 0;
      for (const { enemy, pose, attack } of enemies) {
        const windup = windupState(attack), hurt = enemy.hp < enemy.maxHp;
        if (enemy.hp <= 0 || (!windup.cued && !hurt)) continue;
        const entry = entries[used++] ?? make(), width = enemy.boss ? 1.7 : 0.95;
        entry.root.visible = true;
        entry.root.position.set(pose.x, overheadHeight(enemy), pose.z);
        entry.root.quaternion.copy(camera.quaternion);
        entry.board.visible = hurt;
        entry.frame.scale.set(width + 0.05, 0.1, 1);
        const share = Math.max(0.01, enemy.hp / enemy.maxHp);
        entry.health.scale.set(width * share, 0.055, 1);
        entry.health.position.x = -width * (1 - share) / 2;
        entry.warning.visible = windup.cued;
        // Above the bar on screen, whatever the camera's angle. It lands large and settles.
        const size = (enemy.boss ? 0.8 : 0.62) * (1 + windup.flash * (enemy.boss ? 0.7 : 0.35));
        entry.warning.position.y = 0.16 + size * 0.35;
        entry.warning.scale.setScalar(size);
      }
      for (let i = used; i < entries.length; i++) entries[i].root.visible = false;
    },
    dispose() {
      const areas = grounds.flatMap(({ area, edge }) => [area.material, edge.material]), geometries = [...shapes.values()].flatMap(Object.values);
      for (const item of [bar, mark, ...areas, ...geometries, ...Object.values(paints)]) item.dispose();
    },
  };
}

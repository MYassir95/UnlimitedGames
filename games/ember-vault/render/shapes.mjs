import * as THREE from "../vendor/three/three.module.js";

export const BONES = ["root", "hips", "chest", "head", "armR", "foreR", "handR", "armL", "foreL", "handL",
  "legR", "shinR", "legL", "shinL", "cape", "hem", "weapon"];

const REST = {
  root: [null, 0, 0, 0], hips: ["root", 0, 0.96, 0], chest: ["hips", 0, 1.1, 0], head: ["chest", 0, 1.53, 0],
  armR: ["chest", -0.225, 1.42, 0], foreR: ["armR", -0.225, 1.13, 0], handR: ["foreR", -0.225, 0.85, 0],
  armL: ["chest", 0.225, 1.42, 0], foreL: ["armL", 0.225, 1.13, 0], handL: ["foreL", 0.225, 0.85, 0],
  legR: ["hips", -0.105, 0.92, 0], shinR: ["legR", -0.105, 0.5, 0], legL: ["hips", 0.105, 0.92, 0], shinL: ["legL", 0.105, 0.5, 0],
  cape: ["chest", 0, 1.42, -0.14], hem: ["cape", 0, 0.9, -0.2], weapon: ["root", 0, 0, 0],
};

/** Builds the shared rig. Bones sit in the same place for every procedural body. */
export function createRig() {
  const bones = {};
  for (const name of BONES) {
    const [parent, x, y, z] = REST[name], bone = new THREE.Bone();
    bone.name = name;
    const from = parent ? REST[parent] : [null, 0, 0, 0];
    bone.position.set(x - from[1], y - from[2], z - from[3]);
    if (parent) bones[parent].add(bone);
    bones[name] = bone;
  }
  return bones;
}

/**
 * Collects simple shapes into one skinned geometry. A shape is painted with a colour, a roughness,
 * a metalness and a glow, and follows one bone or a blend of bones chosen per vertex.
 */
export function createBody() {
  const position = [], normal = [], color = [], surface = [], skinIndex = [], skinWeight = [];
  const paint = new THREE.Color();

  function write(points, indices, { bone = "root", tint = "#888", rough = 0.8, metal = 0, glow = 0, at = null, turn = null, blend = null, shade = null }) {
    const shape = new THREE.BufferGeometry();
    shape.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
    shape.setIndex(indices);
    if (turn) shape.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(turn[0], turn[1], turn[2], "YXZ")));
    if (at) shape.translate(at[0], at[1], at[2]);
    shape.computeVertexNormals();
    const p = shape.attributes.position, n = shape.attributes.normal;
    for (const i of indices) {
      position.push(p.getX(i), p.getY(i), p.getZ(i));
      normal.push(n.getX(i), n.getY(i), n.getZ(i));
      const tone = shade ? shade(p.getX(i), p.getY(i), p.getZ(i)) : 1;
      paint.set(tint);
      color.push(paint.r * tone, paint.g * tone, paint.b * tone);
      surface.push(rough, metal, glow);
      const weights = blend ? blend(p.getX(i), p.getY(i), p.getZ(i)) : [[bone, 1]];
      for (let k = 0; k < 4; k++) {
        skinIndex.push(k < weights.length ? BONES.indexOf(weights[k][0]) : 0);
        skinWeight.push(k < weights.length ? weights[k][1] : 0);
      }
    }
  }

  return {
    /** A tube through rings of [y, radiusX, radiusZ, centreX, centreZ], closed at both ends. */
    loft(rings, options = {}) {
      const { sides = 12, square = 1, open = false, jag = 0 } = options;
      const points = [], indices = [];
      rings.forEach(([y, rx, rz = rx, cx = 0, cz = 0], r) => {
        for (let i = 0; i < sides; i++) {
          const angle = i / sides * Math.PI * 2, c = Math.cos(angle), s = Math.sin(angle);
          const bend = (value) => Math.sign(value) * Math.abs(value) ** square;
          const tear = jag && r === 0 ? jag * (0.5 + 0.5 * Math.sin(i * 2.4) * Math.cos(i * 1.1)) : 0;
          points.push(cx + bend(c) * rx, y + tear, cz + bend(s) * rz);
        }
      });
      for (let r = 0; r + 1 < rings.length; r++) for (let i = 0; i < sides; i++) {
        const a = r * sides + i, b = r * sides + (i + 1) % sides;
        indices.push(a, a + sides, b, b, a + sides, b + sides);
      }
      if (!open) for (const r of [0, rings.length - 1]) {
        const [y, , , cx = 0, cz = 0] = rings[r], center = points.length / 3;
        points.push(cx, y, cz);
        for (let i = 0; i < sides; i++) {
          const a = r * sides + i, b = r * sides + (i + 1) % sides;
          indices.push(center, r ? b : a, r ? a : b);
        }
      }
      write(points, indices, options);
    },
    /** A faceted plate or block with hard edges, tapered by the top scale. */
    block([w, h, d], options = {}) {
      const [tx, tz] = options.taper ?? [1, 1], points = [], indices = [];
      const corner = (x, y, z) => [x * w / 2 * (y > 0 ? tx : 1), y * h / 2, z * d / 2 * (y > 0 ? tz : 1)];
      const faces = [[[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]], [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]],
        [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]], [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]],
        [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]], [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]]];
      for (const face of faces) {
        const start = points.length / 3;
        for (const [x, y, z] of face) points.push(...corner(x, y, z));
        indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
      }
      write(points, indices, options);
    },
    /** A round tube along a list of points, for bows, horns and straps. */
    tube(path, radii, options = {}) {
      const sides = options.sides ?? 7, points = [], indices = [];
      const curve = path.map((p) => new THREE.Vector3(...p)), up = new THREE.Vector3(...(options.up ?? [1, 0, 0]));
      curve.forEach((p, r) => {
        const along = curve[Math.min(curve.length - 1, r + 1)].clone().sub(curve[Math.max(0, r - 1)]).normalize();
        const u = up.clone().cross(along).normalize(), v = along.clone().cross(u), radius = Array.isArray(radii) ? radii[r] : radii;
        for (let i = 0; i < sides; i++) {
          const angle = i / sides * Math.PI * 2;
          const q = p.clone().addScaledVector(u, Math.cos(angle) * radius).addScaledVector(v, Math.sin(angle) * radius);
          points.push(q.x, q.y, q.z);
        }
      });
      for (let r = 0; r + 1 < path.length; r++) for (let i = 0; i < sides; i++) {
        const a = r * sides + i, b = r * sides + (i + 1) % sides;
        indices.push(a, b, a + sides, b, b + sides, a + sides);
      }
      write(points, indices, options);
    },
    build() {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
      geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
      geometry.setAttribute("color", new THREE.Float32BufferAttribute(color, 3));
      geometry.setAttribute("surface", new THREE.Float32BufferAttribute(surface, 3));
      geometry.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(skinIndex, 4));
      geometry.setAttribute("skinWeight", new THREE.Float32BufferAttribute(skinWeight, 4));
      geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 2.4);
      return geometry;
    },
  };
}

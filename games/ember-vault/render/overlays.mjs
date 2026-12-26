import * as THREE from "../vendor/three/three.module.js";
import { overheadHeights, windupState } from "../visuals.mjs";

const flat = (color, extra = {}) => new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, depthTest: false, fog: false, ...extra });

/** Health bars, the "!" and the red floor disc. They draw after combat effects so nothing can cover them. */
export function createOverlays() {
  const object = new THREE.Group(), entries = [];
  const bar = new THREE.PlaneGeometry(1, 1), disc = new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2);
  const ring = new THREE.RingGeometry(0.93, 1, 56).rotateX(-Math.PI / 2);
  const mark = new THREE.ShapeGeometry([
    new THREE.Shape([[-0.085, 0.24], [0.085, 0.24], [0.045, -0.1], [-0.045, -0.1]].map(([x, y]) => new THREE.Vector2(x, y))),
    new THREE.Shape(Array.from({ length: 16 }, (_, i) => new THREE.Vector2(Math.cos(i / 8 * Math.PI) * 0.06, -0.22 + Math.sin(i / 8 * Math.PI) * 0.06))),
  ]);
  const paints = {
    frame: flat("#0b0809", { opacity: 0.86 }), health: flat("#b8372c"), floor: flat("#d8301c", { opacity: 0.42, depthTest: true }),
    fill: flat("#ff4a26", { opacity: 0.5, depthTest: true }), ring: flat("#ff5a34", { depthTest: true }),
    mark: flat("#ffd23c"), shade: flat("#1a0705"),
  };
  const mesh = (geometry, paint, order, parent) => {
    const item = new THREE.Mesh(geometry, paints[paint]);
    item.renderOrder = order;
    parent.add(item);
    return item;
  };
  const make = () => {
    const root = new THREE.Group(), board = new THREE.Group(), warning = new THREE.Group(), ground = new THREE.Group();
    const entry = { root, board, warning, ground,
      frame: mesh(bar, "frame", 34, board), health: mesh(bar, "health", 35, board),
      floor: mesh(disc, "floor", 30, ground), fill: mesh(disc, "fill", 31, ground), ring: mesh(ring, "ring", 32, ground) };
    mesh(mark, "shade", 36, warning).scale.set(1.45, 1.24, 1);
    mesh(mark, "mark", 37, warning);
    ground.position.y = 0.06;
    root.add(board, warning, ground);
    object.add(root);
    entries.push(entry);
    return entry;
  };
  return {
    object,
    update(enemies, camera) {
      let used = 0;
      for (const { enemy, pose, attack } of enemies) {
        const windup = windupState(attack), hurt = enemy.hp < enemy.maxHp;
        if (enemy.hp <= 0 || (!windup.active && !hurt)) continue;
        const entry = entries[used++] ?? make(), heights = overheadHeights(enemy), width = enemy.boss ? 1.7 : 0.95;
        entry.root.visible = true;
        entry.root.position.set(pose.x, 0, pose.z);
        entry.board.visible = hurt;
        entry.board.position.y = heights.bar;
        entry.board.quaternion.copy(camera.quaternion);
        entry.frame.scale.set(width + 0.07, 0.17, 1);
        const share = Math.max(0.01, enemy.hp / enemy.maxHp);
        entry.health.scale.set(width * share, 0.1, 1);
        entry.health.position.x = -width * (1 - share) / 2;
        entry.warning.visible = entry.ground.visible = windup.active;
        entry.warning.position.y = heights.warning + (hurt ? 0.16 : 0);
        entry.warning.quaternion.copy(camera.quaternion);
        entry.warning.scale.setScalar(enemy.boss ? 1.5 : 1.15);
        entry.ground.scale.set(heights.disc, 1, heights.disc);
        entry.fill.scale.set(windup.progress, 1, windup.progress);
      }
      for (let i = used; i < entries.length; i++) entries[i].root.visible = false;
    },
    dispose() {
      for (const item of [bar, disc, ring, mark, ...Object.values(paints)]) item.dispose();
    },
  };
}

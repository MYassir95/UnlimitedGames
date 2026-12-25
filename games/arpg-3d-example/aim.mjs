import { createPointerRay, pickGround } from "../../template/src/genres/arpg/index.js";

export function groundUnderPointer(pointer, camera, size) {
  if (!pointer) return null;
  const ray = createPointerRay({
    x: pointer.x * size.width, y: pointer.y * size.height,
    width: size.width, height: size.height, camera,
  });
  return pickGround(ray);
}

export function enemiesInNova(enemies, point) {
  return enemies.filter((enemy) => enemy.alive && Math.hypot(enemy.x - point.x, enemy.z - point.z) < 3);
}

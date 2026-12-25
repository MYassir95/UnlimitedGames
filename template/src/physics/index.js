export function intersectsAABB(a, b) {
  return a.x < b.x + b.width
    && a.x + a.width > b.x
    && a.y < b.y + b.height
    && a.y + a.height > b.y;
}

export function intersectsAABB3D(a, b) {
  return a.x < b.x + b.width
    && a.x + a.width > b.x
    && a.y < b.y + b.height
    && a.y + a.height > b.y
    && a.z < b.z + b.depth
    && a.z + a.depth > b.z;
}

export function clampAABB3D(box, bounds) {
  const x = Math.min(Math.max(box.x, bounds.x), bounds.x + bounds.width - box.width);
  const y = Math.min(Math.max(box.y, bounds.y), bounds.y + bounds.height - box.height);
  const z = Math.min(Math.max(box.z, bounds.z), bounds.z + bounds.depth - box.depth);
  return {
    box: { ...box, x, y, z },
    hitX: x !== box.x,
    hitY: y !== box.y,
    hitZ: z !== box.z,
  };
}

export function clampAABB(box, bounds) {
  const x = Math.min(Math.max(box.x, bounds.x), bounds.x + bounds.width - box.width);
  const y = Math.min(Math.max(box.y, bounds.y), bounds.y + bounds.height - box.height);
  return {
    box: { ...box, x, y },
    hitX: x !== box.x,
    hitY: y !== box.y,
  };
}

export function intersectsCircle(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const radius = a.radius + b.radius;
  return dx * dx + dy * dy < radius * radius;
}

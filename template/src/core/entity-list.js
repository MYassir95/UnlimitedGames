export function createEntityList() {
  const entities = [];
  const active = new Set();
  const registered = new Set();

  return {
    add(entity) {
      if (!entity || typeof entity !== "object") throw new TypeError("Entity must be an object");
      if (!registered.has(entity)) {
        registered.add(entity);
        active.add(entity);
        entities.push(entity);
      } else {
        active.add(entity);
      }
      return entity;
    },
    remove(entity) {
      active.delete(entity);
    },
    update(deltaSeconds) {
      for (const entity of [...entities]) {
        if (active.has(entity)) entity.update?.(deltaSeconds);
      }
      for (let index = entities.length - 1; index >= 0; index -= 1) {
        if (!active.has(entities[index])) {
          registered.delete(entities[index]);
          entities.splice(index, 1);
        }
      }
    },
    render(renderer, interpolation) {
      for (const entity of [...entities]) {
        if (active.has(entity)) entity.render?.(renderer, interpolation);
      }
    },
    clear() {
      entities.length = 0;
      active.clear();
      registered.clear();
    },
    get size() {
      return active.size;
    },
  };
}

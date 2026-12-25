function normalizeTags(tags) {
  if (tags === undefined || tags === null) return new Set();
  const values = typeof tags === "string" ? [tags] : tags;
  if (!Array.isArray(values) && !(values instanceof Set)) {
    throw new TypeError("Entity tags must be a string, array, or Set");
  }
  for (const tag of values) {
    if (typeof tag !== "string" || tag.length === 0) {
      throw new TypeError("Entity tags must be non-empty strings");
    }
  }
  return new Set(values);
}

export function createEntityPool(factory, { initialSize = 0, maxSize = Infinity, reset } = {}) {
  if (typeof factory !== "function") throw new TypeError("Entity pool requires a factory function");
  if (!Number.isInteger(initialSize) || initialSize < 0) {
    throw new RangeError("initialSize must be a non-negative integer");
  }
  if (!(maxSize === Infinity || (Number.isInteger(maxSize) && maxSize >= 0))) {
    throw new RangeError("maxSize must be a non-negative integer or Infinity");
  }
  if (initialSize > maxSize) throw new RangeError("initialSize cannot exceed maxSize");
  if (reset !== undefined && typeof reset !== "function") {
    throw new TypeError("reset must be a function");
  }

  const available = [];
  const active = new Set();
  for (let index = 0; index < initialSize; index += 1) available.push(factory());

  return {
    acquire(...args) {
      const reused = available.length > 0;
      const entity = reused ? available.pop() : factory(...args);
      if (!entity || typeof entity !== "object") {
        throw new TypeError("Entity pool factory must return an object");
      }
      if (reused) reset?.(entity, ...args);
      active.add(entity);
      return entity;
    },
    release(entity) {
      if (!active.delete(entity)) return false;
      if (available.length < maxSize) available.push(entity);
      return true;
    },
    clear() {
      available.length = 0;
      active.clear();
    },
    get size() {
      return available.length;
    },
    get activeCount() {
      return active.size;
    },
  };
}

export function createEntityList({ bus } = {}) {
  const entities = [];
  const active = new Set();
  const registered = new Set();
  const metadata = new Map();
  let nextOrder = 0;

  function emit(type, entity) {
    if (!bus || typeof bus.emit !== "function") return;
    const details = metadata.get(entity);
    bus.emit(type, {
      entity,
      tags: [...(details?.tags ?? [])],
      layer: details?.layer ?? 0,
    });
  }

  function setMetadata(entity, { tags, layer } = {}) {
    const existing = metadata.get(entity);
    const nextLayer = layer ?? existing?.layer ?? entity.layer ?? 0;
    if (!Number.isFinite(nextLayer)) throw new TypeError("Entity layer must be a finite number");
    const nextTags = tags === undefined && existing
      ? existing.tags
      : normalizeTags(tags ?? entity.tags);
    if (!existing) {
      metadata.set(entity, {
        tags: nextTags,
        layer: nextLayer,
        order: nextOrder++,
      });
    } else {
      existing.tags = nextTags;
      existing.layer = nextLayer;
    }
  }

  function add(entity, options = {}) {
    if (!entity || typeof entity !== "object") throw new TypeError("Entity must be an object");
    setMetadata(entity, options);
    if (!registered.has(entity)) {
      registered.add(entity);
      entities.push(entity);
    }
    if (!active.has(entity)) {
      active.add(entity);
      emit("entity:spawn", entity);
    }
    return entity;
  }

  function remove(entity) {
    if (!active.delete(entity)) return false;
    emit("entity:despawn", entity);
    return true;
  }

  return {
    add,
    spawn(pool, ...args) {
      if (!pool || typeof pool.acquire !== "function") {
        throw new TypeError("spawn requires an entity pool");
      }
      return add(pool.acquire(...args));
    },
    remove,
    despawn(entity, pool) {
      if (pool !== undefined && (!pool || typeof pool.release !== "function")) {
        throw new TypeError("despawn pool must expose release(entity)");
      }
      const removed = remove(entity);
      if (removed && pool !== undefined) pool.release(entity);
      return removed;
    },
    addTag(entity, tag) {
      const details = metadata.get(entity);
      if (!details) throw new Error("Entity is not registered");
      if (typeof tag !== "string" || tag.length === 0) throw new TypeError("Tag must be a non-empty string");
      details.tags.add(tag);
      return entity;
    },
    removeTag(entity, tag) {
      return metadata.get(entity)?.tags.delete(tag) ?? false;
    },
    hasTag(entity, tag) {
      return metadata.get(entity)?.tags.has(tag) ?? false;
    },
    setTags(entity, tags) {
      const details = metadata.get(entity);
      if (!details) throw new Error("Entity is not registered");
      details.tags = normalizeTags(tags);
    },
    setLayer(entity, layer) {
      const details = metadata.get(entity);
      if (!details) throw new Error("Entity is not registered");
      if (!Number.isFinite(layer)) throw new TypeError("Entity layer must be a finite number");
      details.layer = layer;
    },
    queryTag(tag) {
      return entities.filter((entity) => active.has(entity) && metadata.get(entity).tags.has(tag));
    },
    query(predicate) {
      if (typeof predicate !== "function") throw new TypeError("Entity query requires a predicate");
      return entities.filter((entity) => active.has(entity) && predicate(entity));
    },
    update(deltaSeconds) {
      for (const entity of [...entities]) {
        if (active.has(entity)) entity.update?.(deltaSeconds);
      }
      for (let index = entities.length - 1; index >= 0; index -= 1) {
        if (!active.has(entities[index])) {
          const [removed] = entities.splice(index, 1);
          registered.delete(removed);
          metadata.delete(removed);
        }
      }
    },
    render(renderer, interpolation) {
      const ordered = entities
        .filter((entity) => active.has(entity))
        .sort((a, b) => metadata.get(a).layer - metadata.get(b).layer
          || metadata.get(a).order - metadata.get(b).order);
      for (const entity of ordered) entity.render?.(renderer, interpolation);
    },
    clear() {
      for (const entity of entities) {
        if (active.has(entity)) emit("entity:despawn", entity);
      }
      entities.length = 0;
      active.clear();
      registered.clear();
      metadata.clear();
    },
    get size() {
      return active.size;
    },
  };
}

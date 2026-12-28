import { BOSSES } from "../data.mjs";
import { packModels } from "../sim/packs.mjs";

/** Include chest waves and any extra kinds in the checkpoint, including the two classic layouts. */
export function floorModels(level, enemies = []) {
  const kinds = packModels(level);
  kinds.add(BOSSES[level - 1].id);
  for (const { kind } of enemies) kinds.add(kind);
  return [...kinds];
}

/** Entry shares unfinished downloads with the background loader. Only complete figures stay cached. */
export function figureLibrary(load) {
  const figures = {}, pending = new Map();
  function prepare(kinds) {
    const needed = kinds.filter((kind) => !figures[kind]);
    if (!needed.length) return;
    return Promise.all(needed.map((kind) => {
      if (!pending.has(kind)) {
        const job = load(kind).then((model) => { figures[kind] = model; });
        pending.set(kind, job.finally(() => pending.delete(kind)));
      }
      return pending.get(kind);
    }));
  }
  return { figures, prepare };
}

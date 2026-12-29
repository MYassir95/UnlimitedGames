/**
 * Two tabs would overwrite each other's progress, because each writes everything it knows. So the tab that opened last
 * plays on: opening the game always writes, every other tab hears of it, and from then on it writes nothing more.
 * What an older tab writes while this one still loads does not count.
 */
export function onlyOneTab(store, { key, target, onTaken }) {
  let taken = false, opened = false;
  target.addEventListener("storage", (event) => {
    if (event.key !== key || !opened || taken) return;
    taken = true;
    onTaken();
  });
  return Object.assign(Object.create(store), {
    save(slot, value) {
      if (taken) return value;
      opened = true;
      return store.save(slot, value);
    },
    remove: (slot) => !taken && store.remove(slot),
  });
}

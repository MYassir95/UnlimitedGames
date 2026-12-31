/**
 * Counts what a run did, for the screen at its end. The session doesn't keep these, so a run that was picked up again
 * from a save has no honest total: `whole` is false for it, and the screen leaves the numbers out.
 */
export function createTally(bus) {
  let counts, whole = false;
  const clear = () => { counts = { kills: 0, dealt: 0, best: 0, taken: 0, evaded: 0, skills: 0 }; };
  clear();
  bus.on("vault:zone:entered", ({ floor, resumed }) => {
    if (resumed) whole = false;
    else if (floor.floor === 1) { clear(); whole = true; }
  });
  bus.on("vault:enemy:death", () => counts.kills++);
  bus.on("vault:skill:land", () => counts.skills++);
  bus.on("vault:dodge:evade", ({ blocked }) => { if (!blocked) counts.evaded++; });
  bus.on("vault:impact", ({ targetId, attackerId, amount = 0 }) => {
    if (targetId === "hero") counts.taken += amount;
    else if (attackerId === "hero") { counts.dealt += amount; counts.best = Math.max(counts.best, amount); }
  });
  return { get whole() { return whole; }, get counts() { return { ...counts }; } };
}

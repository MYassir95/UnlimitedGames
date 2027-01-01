/** Repeatable CPU samples on the campaign Vault. No browser, saves on disk or frame-rate estimates. */
import { createSession } from "../session.mjs";
import { revealMap } from "../sim/navigation.mjs";
import { inTheFight, underThreat } from "../sim/threat.mjs";
import { worldAt } from "../zone.mjs";

const session = createSession();
session.start({ seed: "performance", fixedRoute: true, floor: 3 });
const { world } = session;
const route = world.floor.encounters.flatMap(pack => pack.cells.map(worldAt));
const move = i => Object.assign(world.hero, route[i % route.length]);
for (let i = 0; i < route.length; i++) {
  move(i);
  revealMap(world);
}
console.log(world.enemies.length, "actors,", world.zone.explored.length, "explored cells");

function measure(label, count, sample) {
  const times = [];
  let checksum = 0;
  for (let round = 0; round < 9; round++) {
    const start = performance.now();
    for (let i = 0; i < count; i++) {
      move(i);
      checksum += sample();
    }
    if (round >= 2) times.push((performance.now() - start) * 1000 / count);
  }
  times.sort((a, b) => a - b);
  console.log(label, times[3].toFixed(3), "microseconds per call (median of 7 batches), checksum", checksum);
}
measure("Revisit explored cells", 3000, () => {
  revealMap(world);
  return world.zone.explored.length;
});
measure("Nearby enemies", 30000, () => inTheFight(world).length);
measure("Threat present", 30000, () => Number(underThreat(world)));
session.dispose();

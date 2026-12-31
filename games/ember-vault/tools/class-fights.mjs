/** Reproducible first-pass class timings. Run with node games/ember-vault/tools/class-fights.mjs. */
import { CLASSES } from "../data.mjs";
import { createEnemy } from "../sim/enemies.mjs";
import { STEP } from "../sim/world.mjs";
import { arena, plain } from "./builds.mjs";

// Same open room, no build, full Focus. Five ordinary floor-one husks in the pack trial.
function measure(id, floor, skills, dodge) {
  const world = arena(plain(id), floor || 1), { hero, zone } = world;
  if (!floor) {
    zone.arenaLocked = false;
    zone.bossDefeated = true;
    zone.boss.hp = 0;
    for (let i = 0; i < 5; i++) {
      world.join(createEnemy({ id: String(i), kind: "husk", level: 1,
        point: { x: hero.x + (i - 2) * 0.9, z: hero.z - 5 - (i % 2) } }));
    }
  }
  const distance = (e) => Math.hypot(e.x - hero.x, e.z - hero.z);
  const target = () => world.enemies.filter((e) => e.hp > 0).sort((a, b) => distance(a) - distance(b))[0];
  for (let i = 0; i < 120 / STEP && hero.hp > 0; i++) {
    const foe = target();
    if (!foe) break;
    const near = distance(foe), close = near < world.stats.range * 0.85;
    const due = dodge && [...world.enemyAttacks.values()].some((a) => a.windup > 0 && a.windup < 0.16);
    // A player dodging every swing has no use for a counter. Save short attacks for close range.
    const slots = id === "warden" && dodge ? ["skill2", "skill1"] : ["ultimate", "skill2", "skill1", "secondary"];
    const skill = skills && !due && slots.find((slot) => world.skills.canCast(slot)
      && (slot === "secondary" ? near < (id === "arcanist" ? 2.5 : 2) : slot !== "skill1" || id !== "warden" || near < 4));
    world.update(STEP, { cursor: foe, attack: true, skill, dodge: due, holdGround: close, walkTo: close ? null : foe });
  }
  const result = target() ? "loss" : "win";
  const time = world.time.toFixed(1);
  world.dispose();
  return result + " " + time;
}

console.log("Seconds of simulation, excluding hit stop. Plain heroes, full Focus.");
for (const { id } of CLASSES) {
  for (const floor of [0, 1, 2, 3]) {
    console.log(id, floor || "pack", "basic", measure(id, floor, false, true),
      "skills", measure(id, floor, true, true), "skills without dodge", measure(id, floor, true, false));
  }
}

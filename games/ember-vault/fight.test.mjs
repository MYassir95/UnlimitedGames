import test from "node:test";
import assert from "node:assert/strict";
import { createEnemyAttack, createDodge, requestDodge, startDodge, updateEnemyAttack } from "./combat.mjs";
import { ENEMY_ATTACKS } from "./attacks.mjs";
import { loadFight, saveFight } from "./fight.mjs";
import { createGuard } from "./guard.mjs";
import { createPassives } from "./passives.mjs";

const { attacks, rest } = ENEMY_ATTACKS.gatekeeper;
const enemy = { id: "gatekeeper", boss: true, x: 0, z: 0, hp: 50, maxHp: 100 }, hero = { x: 0, z: 2, hp: 80, gold: 0 };
const throughSave = (fight, enemies = [enemy]) => loadFight(JSON.parse(JSON.stringify(saveFight(fight))), enemies, 50);
const idle = () => ({ guard: createGuard(50), dodge: createDodge(), playerAttack: { cooldown: 0, pending: 0 }, passives: createPassives(), projectiles: [], enemyAttacks: new Map() });

test("continuing a saved descent goes on with the same blow, broken shield, used dodge and lost focus", () => {
  const fight = idle(), attack = createEnemyAttack();
  const step = (state, dt) => updateEnemyAttack(state, dt, { attacks, rest, enemy, target: hero, canStart: true });
  assert.equal(step(attack, 0.1), "start");
  step(attack, 0.3);
  fight.enemyAttacks.set(enemy.id, attack);
  Object.assign(fight.guard, { points: 0, broken: 1.2 });
  requestDodge(fight.dodge);
  startDodge(fight.dodge, { x: 1, z: 0 });
  const a = { health: 100, damage: 16, passiveDamage: 6 };
  fight.passives.suffer(a, hero, 5);

  const back = throughSave(fight), resumed = back.enemyAttacks.get(enemy.id);
  assert.deepEqual(resumed, attack);
  assert.equal(resumed.area.shape, attacks[0].shape, "the shape is the shared one, or its drawing would be built again");
  assert.deepEqual([back.guard, back.dodge], [fight.guard, fight.dodge]);
  requestDodge(back.dodge);
  assert.equal(startDodge(back.dodge, { x: 1, z: 0 }), false);
  assert.equal(back.passives.strike(a, { target: enemy, player: hero }).amount, 10);
  let event = null, waited = 0;
  while (event !== "impact" && waited < 2) { event = step(resumed, 0.05); waited += 0.05; }
  assert.ok(waited < attacks[0].windup - 0.2, "the warning does not start over");
});

test("a fight at rest, an older save and an attack that no longer exists all load", () => {
  assert.equal(throughSave(idle()).dodge.elapsed, Infinity);
  assert.deepEqual([loadFight(undefined, [], 70).guard.points, loadFight(undefined, [], 70).enemyAttacks.size], [70, 0]);
  const saved = saveFight({ ...idle(), enemyAttacks: new Map([[enemy.id, { ...createEnemyAttack(), attack: { id: "gone" }, area: { x: 0, z: 0 } }], ["dead", createEnemyAttack()]]) });
  assert.equal(loadFight(saved, [enemy], 50).enemyAttacks.size, 0);
});

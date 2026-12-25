import test from "node:test";
import assert from "node:assert/strict";
import { generateFloor } from "./rules.mjs";
import { drawVault } from "./visuals.mjs";

const zone = generateFloor({ seed: "visual-hands", floor: 1 });
const boss = { id: "boss", x: 30, z: 30, hp: 0 };

function render(kind, pose, enemy = null, enemyAttacks = new Map(), drawEffects = null) {
  const calls = [];
  const renderer = { beginFrame: () => true, drawMesh: (_mesh, transform, material) => calls.push({ transform, material }) };
  const player = { x: pose.x, z: pose.z, hp: 100 };
  const data = { player, classId: kind, zone: { treasure: { claimed: true }, shop: { claimed: true },
    bossDefeated: false, enemies: enemy ? [enemy] : [], boss } };
  const animations = new Map([["hero", { sample: () => pose }]]);
  if (enemy) animations.set(enemy.id, { sample: () => ({ ...pose, x: enemy.x, z: enemy.z }) });
  drawVault(renderer, { yaw: 0 }, data, zone, 0, true, new Map(), animations, 1, [], enemyAttacks, drawEffects && (() => drawEffects(calls)));
  return calls;
}

function localX(position, pose) {
  return (position.x - pose.x) * Math.cos(pose.yaw) - (position.z - pose.z) * Math.sin(pose.yaw);
}

function localZ(position, pose) {
  return (position.x - pose.x) * Math.sin(pose.yaw) + (position.z - pose.z) * Math.cos(pose.yaw);
}

test("weapons and striking arms remain on the intended sides at different facings", () => {
  for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 3]) {
    for (const attack of [0, 0.5]) {
      const pose = { x: 10, z: 10, yaw, speed: 3, forward: 1, strafe: 0, stride: Math.PI / 2, attack, hit: 0, death: 0 };
      for (const [kind, color] of [["warden", "#62727a"], ["arcanist", "#675572"], ["ranger", "#536348"]]) {
        const calls = render(kind, pose);
        const arms = calls.filter(({ material, transform }) => material === color && transform.scale?.x === 0.16);
        assert.equal(arms.length, 2);
        const right = arms.find(({ transform }) => localX(transform.position, pose) < 0);
        assert.ok(right);
        const weapon = calls.find(({ material, transform }) => material === (kind === "arcanist" ? "#a98b62" : "#b8aaa0") && transform.scale?.x === 0.045);
        assert.ok(localX(weapon.transform.position, pose) < 0, `${kind} right hand at yaw ${yaw}`);
        if (kind === "arcanist") {
          const flame = calls.find(({ transform }) => transform.scale?.x === 0.11);
          assert.ok(localX(flame.transform.position, pose) < 0);
        }
        if (kind === "ranger") {
          const bow = calls.find(({ material }) => material === "#ae8c60");
          assert.ok(localX(bow.transform.position, pose) > 0, `bow in left hand at yaw ${yaw}`);
        }
      }
    }
  }
});

test("hostile striking arm is on the right", () => {
  const pose = { x: 10, z: 10, yaw: Math.PI / 3, speed: 0, forward: 0, strafe: 0, stride: 0, attack: 0.5, hit: 0, death: 0 };
  const enemy = { id: "enemy", x: 15, z: 15, hp: 100, maxHp: 100 };
  const calls = render("warden", pose, enemy);
  const arms = calls.filter(({ material, transform }) => material === "#76574b" && transform.scale?.x === 0.16);
  const striking = arms.find(({ transform }) => transform.rotation.x < 0);
  assert.ok(localX(striking.transform.position, { ...pose, x: enemy.x, z: enemy.z }) < 0);
});

test("attacks swing hands and weapon tips forward", () => {
  for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 3]) {
    const idle = { x: 10, z: 10, yaw, speed: 0, forward: 0, strafe: 0, stride: 0, attack: 0, hit: 0, death: 0 };
    const attacking = { ...idle, attack: 0.5 };
    for (const [kind, color] of [["warden", "#62727a"], ["arcanist", "#675572"], ["ranger", "#536348"], ["enemy", "#76574b"]]) {
      const enemy = kind === "enemy" ? { id: "enemy", x: 15, z: 15, hp: 100, maxHp: 100 } : null;
      const actorPose = enemy ? { ...idle, x: enemy.x, z: enemy.z } : idle;
      const armAt = (pose) => render(kind, pose, enemy).find(({ material, transform }) =>
        material === color && transform.scale?.x === 0.16 && localX(transform.position, actorPose) < 0).transform;
      const handZ = (arm) => localZ(arm.position, actorPose) - arm.scale.y * Math.sin(arm.rotation.x);
      const attackingHandZ = handZ(armAt(attacking));
      assert.ok(attackingHandZ > handZ(armAt(idle)), `${kind} hand at yaw ${yaw}`);
      if (!enemy) {
        const weapon = render(kind, attacking).find(({ material }) =>
          material === (kind === "arcanist" ? "#a98b62" : "#b8aaa0")).transform;
        const tipZ = localZ(weapon.position, idle) + weapon.scale.y * Math.sin(weapon.rotation.x);
        assert.ok(tipZ > attackingHandZ, `${kind} tip ahead of hand at yaw ${yaw}`);
      }
    }
  }
});

test("walking arm hand swings with its center and opposite its leg", () => {
  for (const stride of [Math.PI / 2, -Math.PI / 2]) {
    const pose = { x: 10, z: 10, yaw: Math.PI / 3, speed: 3, forward: 1, strafe: 0, stride, attack: 0, hit: 0, death: 0 };
    const calls = render("warden", pose);
    const arms = calls.filter(({ material, transform }) => material === "#62727a" && transform.scale?.x === 0.16);
    const legs = calls.filter(({ material, transform }) => material === "#29282a" && transform.scale?.x === 0.17);
    for (const arm of arms) {
      const side = Math.sign(localX(arm.transform.position, pose));
      const leg = legs.find(({ transform }) => Math.sign(localX(transform.position, pose)) === side);
      const armZ = localZ(arm.transform.position, pose);
      const handZ = armZ - arm.transform.scale.y * Math.sin(arm.transform.rotation.x);
      assert.equal(Math.sign(handZ), Math.sign(armZ));
      assert.equal(Math.sign(handZ), -Math.sign(localZ(leg.transform.position, pose)));
    }
  }
});

test("staff flame stays at its tip during attacks and death", () => {
  for (const death of [0, 0.5]) for (const attack of [0, 0.5]) {
    const pose = { x: 10, z: 10, yaw: Math.PI / 3, speed: 0, forward: 0, strafe: 0, stride: 0, attack, hit: 0, death };
    const calls = render("arcanist", pose);
    const staff = calls.find(({ material }) => material === "#a98b62").transform;
    const flame = calls.find(({ transform }) => transform.scale?.x === 0.11 * (1 - death)).transform.position;
    const angle = staff.rotation.x;
    const length = staff.scale.y;
    assert.ok(Math.abs(flame.x - (staff.position.x + Math.sin(pose.yaw) * length * Math.sin(angle))) < 1e-10);
    assert.ok(Math.abs(flame.y - (staff.position.y + length * Math.cos(angle))) < 1e-10);
    assert.ok(Math.abs(flame.z - (staff.position.z + Math.cos(pose.yaw) * length * Math.sin(angle))) < 1e-10);
  }
});

test("enemy windup is visible and death falls before disappearing", () => {
  const pose = { x: 10, z: 10, yaw: 0, speed: 0, forward: 0, strafe: 0, stride: 0, attack: 0, hit: 0, death: 0 };
  const enemy = { id: "enemy", x: 15, z: 15, hp: 100, maxHp: 100 };
  const calls = render("warden", pose, enemy, new Map([[enemy.id, { windup: 0.2 }]]));
  assert.ok(calls.some(({ transform }) => transform.scale?.x === 0.065));
  const head = (death) => render("warden", { ...pose, death }, { ...enemy, hp: 0 })
    .find(({ material }) => material === "#a98772")?.transform.position;
  assert.ok(head(0.5).y < head(0).y);
  assert.ok(head(0.5).z > head(0).z);
  assert.equal(head(1), undefined);
});

test("wind-up warnings are drawn after combat effects", () => {
  const pose = { x: 10, z: 10, yaw: 0, speed: 0, forward: 0, strafe: 0, stride: 0, attack: 0, hit: 0, death: 0 };
  const enemy = { id: "enemy", x: 15, z: 15, hp: 100, maxHp: 100 };
  const calls = render("warden", pose, enemy, new Map([["enemy", { windup: 0.3, cooldown: 1 }]]), (list) => list.push("effects"));
  const effects = calls.indexOf("effects");
  assert.ok(effects > 0);
  assert.equal(calls.slice(effects + 1).length, 3);
  assert.equal(calls[effects + 1].material, "#a94830");
  assert.ok(!calls.slice(0, effects).some(({ material }) => material === "#a94830"));
});

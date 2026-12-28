import test from "node:test";
import assert from "node:assert/strict";
import { createEventBus } from "../../template/src/core/event-bus.js";
import { ENEMY_ATTACKS, insideArea } from "./attacks.mjs";
import { createCombatEffects, EFFECT_LIMITS, strikeSpots } from "./effects.mjs";

const still = { x: 0, z: 0, yaw: 0, speed: 0, forward: 0, strafe: 0, stride: 0, attack: 0, hit: 0, death: 0 };

const REACH = 1;

/** A weapon that swings across the hero's front, like the drawn one does. */
const weaponAt = (pose) => {
  const angle = pose.yaw - 1.2 + (1 - pose.attack) * 3, x = Math.sin(angle), z = Math.cos(angle);
  return { reach: REACH, bow: null, at: (distance, out = {}) => Object.assign(out, { x: pose.x + x * (0.3 + distance), y: 1.1, z: pose.z + z * (0.3 + distance) }) };
};

function setup() {
  const bus = createEventBus();
  const poses = new Map([["hero", { ...still }], ["foe", { ...still, x: 3 }], ["boss", { ...still, x: 3 }]]);
  let seed = 1;
  const effects = createCombatEffects({ bus, weaponOf: () => weaponAt(poses.get("hero")), poseOf: (id) => poses.get(id), actorOf: (id) => ({ id, boss: id === "boss" }),
    random: () => (seed = seed * 16807 % 2147483647) / 2147483647 });
  const draw = (options) => {
    const sprites = [], bands = [];
    effects.render({ forward: [0, -0.78, -0.62], begin() {}, flush() {},
      sprite: (x, y, z, width, length, color, opacity) => sprites.push({ x, y, z, width, length, color, opacity }),
      band: (a0, b0, o0, a1, b1, o1) => bands.push({ a: { ...a1 }, b: { ...b1 }, opacity: o1 }) }, null, options);
    return { sprites, bands };
  };
  const hit = (extra = {}) => bus.emit("vault:impact", { attackerId: "hero", targetId: "foe", damage: 5, x: 3, z: 0,
    direction: { x: 1, z: 0 }, killing: false, ...extra });
  return { bus, poses, effects, draw, hit };
}

test("a blocked blow draws the shield's sparks and not the hero's blood", () => {
  const count = (blocked, killing = false) => {
    const { draw, hit } = setup();
    hit({ attackerId: "foe", targetId: "hero", x: 0, z: 0, blocked, killing });
    return draw().sprites.length;
  };
  assert.equal(count("block"), 0);
  assert.ok(count("break") > 0 && count("block", true) > 0);
  const shield = (result) => {
    const { bus, draw } = setup();
    bus.emit(`vault:guard:${result}`, { attackerId: "foe", x: 0, z: 0, dx: 1, dz: 0 });
    return draw().sprites.length;
  };
  assert.ok(shield("block") > 0 && shield("timed") > shield("block"));
});

test("a timed block drives its sparks at the attacker, a broken guard throws its wood back past the hero", () => {
  for (const [dx, dz] of [[1, 0], [0, -1], [-0.6, 0.8]]) {
    const travel = (result) => {
      const { bus, effects, draw } = setup();
      bus.emit(`vault:guard:${result}`, { attackerId: "foe", x: 0, z: 0, dx, dz });
      const ahead = () => { const { sprites } = draw(); return sprites.reduce((sum, s) => sum + s.x * dx + s.z * dz, 0) / sprites.length; };
      const before = ahead();
      for (let i = 0; i < 6; i += 1) effects.update(1 / 60);
      return ahead() - before;
    };
    assert.ok(travel("timed") > 0.2 && travel("break") < -0.1, `towards ${dx},${dz}`);
  }
});

test("a broken guard parts the shield's outline, a held one keeps it whole", () => {
  const widened = (result) => {
    const { bus, effects, draw } = setup();
    bus.emit(`vault:guard:${result}`, { attackerId: "foe", x: 0, z: 0, dx: 0, dz: 1 });
    const width = () => { const x = draw().bands.map(({ a }) => a.x); return Math.max(...x) - Math.min(...x); };
    const before = width();
    for (let i = 0; i < 6; i += 1) effects.update(1 / 60);
    return width() - before;
  };
  assert.ok(widened("break") > 0.2);
  assert.ok(Math.abs(widened("block")) < 0.01);
});

test("only the enemy the counter was aimed at gets the heavy effect, and only once", () => {
  const size = (countered, extra) => {
    const { bus, effects, hit } = setup();
    if (countered) bus.emit("vault:guard:counter", { targetId: countered, struck: [], x: 3, z: 0 });
    hit(extra);
    const first = effects.size;
    hit(extra);
    return [first, effects.size - first];
  };
  const [plain] = size(null), [heavy, next] = size("foe", { counter: true }), [other] = size("boss", { counter: true });
  assert.ok(heavy > plain + 30);
  assert.equal(next, plain);
  assert.equal(other, plain);
});

test("impact sparks fly along the hit direction for every attack kind", () => {
  for (const projectileKind of [undefined, "ranger", "arcanist"]) {
    for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0.6, -0.8]]) {
      const { effects, draw, hit } = setup();
      hit({ projectileKind, direction: { x, z } });
      const travel = () => { const { sprites } = draw(); return sprites.reduce((sum, s) => sum + (s.x - 3) * x + s.z * z, 0) / sprites.length; };
      const before = travel();
      for (let i = 0; i < 6; i += 1) effects.update(1 / 60);
      assert.ok(travel() > before + 0.2, `${projectileKind ?? "melee"} towards ${x},${z}`);
    }
  }
});

test("impacts differ by attack kind and grow for kills and bosses", () => {
  const measure = (extra) => { const { effects, draw, hit } = setup(); hit(extra);
    return { count: effects.size, reach: Math.max(...draw().sprites.map((s) => s.width)), color: String(draw().sprites[0].color) }; };
  const kinds = [undefined, "ranger", "arcanist"];
  assert.equal(new Set(kinds.map((projectileKind) => measure({ projectileKind }).color)).size, 3);
  for (const projectileKind of kinds) {
    const normal = measure({ projectileKind });
    assert.ok(measure({ projectileKind, killing: true }).count > normal.count);
    const boss = measure({ projectileKind, targetId: "boss" });
    assert.ok(boss.count > normal.count && boss.reach > normal.reach);
  }
});

test("a hit on the hero throws sparks away from the attacker", () => {
  const { effects, draw, hit } = setup();
  hit({ attackerId: "foe", targetId: "hero", x: 0, direction: undefined });
  assert.ok(effects.size > 0);
  for (let i = 0; i < 8; i += 1) effects.update(1 / 60);
  const { sprites } = draw();
  assert.ok(sprites.reduce((sum, s) => sum + s.x, 0) / sprites.length < 0);
});

test("the warden trail runs from hilt to tip at every facing and only during the strike", () => {
  for (const yaw of [0, Math.PI / 2, Math.PI, -0.7]) {
    const { bus, poses, effects, draw } = setup();
    const pose = Object.assign(poses.get("hero"), { yaw, attack: 1 });
    bus.emit("vault:attack:start", { attackerId: "hero", classId: "warden" });
    let bands;
    for (let i = 0; i < 12; i += 1) { pose.attack = 1 - i / 20; effects.update(1 / 60); ({ bands } = draw()); }
    assert.ok(bands.length > 4);
    const weapon = weaponAt(pose), grip = weapon.at(0);
    const along = (p) => Math.hypot(p.x - grip.x, p.y - grip.y, p.z - grip.z);
    const off = (p) => { const q = weapon.at(along(p)); return Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z); };
    const blade = bands.at(-2).b, edge = bands.at(-1).b;
    assert.ok(off(blade) < 0.01, `leads with the blade at yaw ${yaw}`);
    assert.ok(along(blade) > REACH - 0.15 && along(edge) < REACH + 0.05, `ends at the tip at yaw ${yaw}`);
    pose.attack = 0.3;
    for (let i = 0; i < 20; i += 1) { effects.update(1 / 60); draw(); }
    assert.equal(draw().bands.length, 0);
  }
  const { bus, effects } = setup();
  bus.emit("vault:attack:start", { attackerId: "hero", classId: "ranger" });
  bus.emit("vault:attack:start", { attackerId: "foe" });
  effects.update(1 / 60);
  assert.equal(effects.trailSize, 0);
});

test("a death leaves embers and dust once, then stops", () => {
  const { bus, poses, effects } = setup();
  bus.emit("vault:enemy:death", { id: "foe", x: 3, z: 0 });
  assert.equal(effects.size, 0);
  let peak = 0;
  for (let i = 0; i <= 40; i += 1) {
    poses.get("foe").death = Math.min(1, i / 38);
    effects.update(1 / 60);
    peak = Math.max(peak, effects.size);
  }
  assert.ok(peak > 8 && peak < 40);
  for (let i = 0; i < 90; i += 1) effects.update(1 / 60);
  assert.equal(effects.size, 0);
});

test("a dodge kicks dust back, scuffs along the way and then stops", () => {
  const { bus, poses, effects, draw } = setup();
  bus.emit("vault:dodge:start", { x: 0, z: 0, dx: 1, dz: 0, duration: 0.32 });
  const kicked = effects.size;
  assert.ok(kicked > 0);
  for (let i = 0; i < 6; i += 1) effects.update(1 / 60);
  assert.ok(draw().sprites.reduce((sum, s) => sum + s.x, 0) < 0);
  for (let i = 6; i < 22; i += 1) { poses.get("hero").x = Math.min(3.6, i / 20 * 3.6); effects.update(1 / 60); }
  assert.ok(effects.size > kicked && draw().sprites.some((s) => s.x > 3));
  for (let i = 0; i < 90; i += 1) effects.update(1 / 60);
  assert.equal(effects.size, 0);
});

test("a blow only throws up ground it hits, and more of it for a boss", () => {
  let seed = 7;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (const [kind, { attacks }] of Object.entries(ENEMY_ATTACKS)) {
    for (const attack of attacks) {
      const area = { x: 2, z: -1, dx: 0.6, dz: 0.8, shape: attack.shape };
      for (const { side, ahead } of strikeSpots(attack.shape, 60, random)) {
        const point = { x: area.x + side * area.dz + ahead * area.dx, z: area.z + ahead * area.dz - side * area.dx };
        assert.ok(insideArea(area, point), `${kind} ${attack.id}`);
      }
      const sizes = [false, true].map((boss) => {
        const { bus, effects } = setup();
        bus.emit("vault:attack:strike", { attackerId: boss ? kind : "foe", attack: attack.id, boss, area });
        return effects.size;
      });
      assert.ok(sizes[0] > 0 && sizes[0] < 6 && sizes[1] > sizes[0] && sizes[1] < 70, `${kind} ${attack.id} ${sizes}`);
    }
  }
});

test("low effects emit and draw nothing, and switching clears what is live", () => {
  const { bus, effects, draw, hit } = setup();
  const projectiles = [{ kind: "arcanist", x: 1, z: 0, dx: 1, dz: 0 }];
  const everything = () => {
    hit({ killing: true });
    bus.emit("vault:attack:start", { attackerId: "hero", classId: "warden" });
    bus.emit("vault:projectile:spawn", projectiles[0]);
    bus.emit("vault:enemy:death", { id: "foe" });
    bus.emit("vault:dodge:start", { x: 0, z: 0, dx: 1, dz: 0, duration: 0.32 });
    bus.emit("vault:dodge:evade", { attackerId: "foe", attack: "rake" });
    bus.emit("vault:attack:strike", { attackerId: "foe", attack: "rake", boss: false, area: { x: 3, z: 0, dx: -1, dz: 0, shape: { type: "circle", radius: 1 } } });
    effects.update(1 / 60);
  };
  everything();
  assert.ok(effects.size > 0 && draw({ projectiles }).sprites.length > 0);
  effects.setEnabled(false);
  everything();
  assert.equal(effects.size + effects.trailSize, 0);
  assert.deepEqual(draw({ projectiles }), { sprites: [], bands: [] });
});

test("low effects still show what the shield did, with fewer particles", () => {
  for (const result of ["block", "timed", "break"]) {
    const [full, plain] = [true, false].map((enabled) => {
      const { bus, effects, draw } = setup();
      effects.setEnabled(enabled);
      bus.emit(`vault:guard:${result}`, { attackerId: "foe", x: 0, z: 0, dx: 1, dz: 0 });
      const drawn = draw();
      for (let i = 0; i < 90; i += 1) effects.update(1 / 60);
      assert.deepEqual(draw(), { sprites: [], bands: [] }, `${result} ends`);
      return drawn;
    });
    assert.ok(plain.sprites.length > 0 && plain.sprites.length < full.sprites.length * 0.7, result);
    assert.ok(plain.bands.length > 0, `${result} shows on the rim`);
  }
});

test("a crowded fight stays within the particle limit and still shows the newest hit", () => {
  const { effects, draw, hit } = setup();
  for (let i = 0; i < 60; i += 1) hit({ targetId: "boss", killing: true });
  assert.equal(effects.size, EFFECT_LIMITS.particles);
  hit({ targetId: "hero", attackerId: "foe" });
  assert.equal(effects.size, EFFECT_LIMITS.particles);
  assert.ok(draw().sprites.some((s) => s.x < 1.5));
});

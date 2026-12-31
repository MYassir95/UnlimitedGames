import test from "node:test";
import assert from "node:assert/strict";
import { createEventBus } from "../../template/src/core/event-bus.js";
import { ENEMY_ATTACKS, insideArea } from "./attacks.mjs";
import { createCombatEffects, EFFECT_LIMITS, FIELD_STYLES, strikeSpots } from "./effects.mjs";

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

test("a level stands on the hero as light and rising embers, then is gone", () => {
  const { bus, poses, effects, draw } = setup();
  const before = draw().sprites.length;
  bus.emit("rpg:level:up", { ownerId: "hero", level: 2 });
  assert.ok(effects.size > 20);
  poses.get("hero").x = 2;
  effects.update(0.1);
  const shaft = draw().sprites.filter((sprite) => sprite.x === 2 && sprite.y > 2);
  assert.equal(shaft.length, 2, "it follows the hero");
  for (let i = 0; i < 120; i += 1) effects.update(1 / 60);
  assert.equal(effects.size, 0);
  assert.equal(draw().sprites.length, before);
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

const guarded = (extra = {}) => {
  const shield = { points: 50, raised: true, elapsed: 1, timed: false, parried: false, rearm: 0, broken: 0, ...extra };
  return { shield, stats: { guardPoints: 50, timedWindow: 0.22, openTime: 1.5 }, aim: { x: 0, z: 1 }, hero: { x: 0, z: 0, hp: 9 }, data: { classId: "warden" }, enemies: [], areas: [],
    statuses: { get: () => null }, skills: { casting: null, dash: null }, enemyAttacks: new Map(), playerAttack: {} };
};

test("the raised shield is drawn over the side it covers and as long as its guard, with low effects too", () => {
  for (const enabled of [true, false]) {
    const { effects, draw } = setup(), lit = (world) => { const { bands } = draw({ world }); return bands.filter(({ opacity }) => opacity > 0.5); };
    effects.setEnabled(enabled);
    const whole = guarded(), worn = guarded({ points: 10 });
    for (let i = 0; i < 12; i++) effects.update(1 / 60, whole);
    const full = lit(whole);
    assert.ok(full.length > 10 && full.every(({ a }) => a.z > -0.05), "in front");
    assert.ok(lit(worn).length < full.length / 3);
    for (let i = 0; i < 20; i++) effects.update(1 / 60, guarded({ raised: false }));
    assert.equal(lit(guarded({ raised: false })).length, 0);
    assert.ok(lit(guarded({ raised: false, broken: 1 })).length > 0);
  }
});

test("an enemy knocked open reels and wears a ring until its opening is spent", () => {
  const { bus, effects, draw } = setup(), world = guarded({ raised: false }), state = { opened: 1.5, counter: true };
  world.enemies = [{ id: "foe", x: 3, z: 0, hp: 5 }];
  world.enemyAttacks.set("foe", state);
  bus.emit("vault:enemy:open", { id: "foe", seconds: 1.5 });
  state.opened = 0.75;
  assert.deepEqual(effects.actionOf(world, "foe", still, 1), { skill: "stagger", progress: 0.5 });
  const { bands } = draw({ world });
  assert.ok(bands.length && bands.every(({ a }) => Math.abs(a.x - 3) < 1.5));
  state.counter = false;
  assert.equal(draw({ world }).bands.length, 0);
});

test("a held blow leaves sparks on the shield and none on the hero", () => {
  const { bus, effects, hit } = setup();
  hit({ attackerId: "foe", targetId: "hero", blocked: "block", direction: undefined });
  bus.emit("vault:dodge:evade", { attackerId: "foe", blocked: true });
  assert.equal(effects.size, 0);
  for (const kind of ["block", "timed", "break"]) {
    const before = effects.size;
    bus.emit(`vault:shield:${kind}`, { attackerId: "foe", x: 0, z: 0, dx: 1, dz: 0 });
    assert.ok(effects.size > before, kind);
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

test("a crowded fight stays within the particle limit and still shows the newest hit", () => {
  const { effects, draw, hit } = setup();
  for (let i = 0; i < 60; i += 1) hit({ targetId: "boss", killing: true });
  assert.equal(effects.size, EFFECT_LIMITS.particles);
  hit({ targetId: "hero", attackerId: "foe" });
  assert.equal(effects.size, EFFECT_LIMITS.particles);
  assert.ok(draw().sprites.some((s) => s.x < 1.5));
});

test("the burst of every kind of area, and the blows it deals, can be drawn", () => {
  for (const kind of Object.keys(FIELD_STYLES)) {
    const { bus, effects, draw, hit } = setup();
    assert.doesNotThrow(() => {
      bus.emit("vault:area:burst", { kind, team: "hero", x: 0, z: 0, dx: 0, dz: 1, shape: { type: "circle", radius: 3.5 } });
      assert.ok(effects.size > 0);
      hit({ attack: kind });
      effects.update(1 / 60);
      draw();
    }, kind);
  }
});

import test from "node:test";
import assert from "node:assert/strict";
import { createCombatEffects, EFFECT_LIMITS } from "./effects.mjs";
import { PEARL, SHAFT, STEEL } from "./effect-shapes.mjs";
import { play, room } from "./sim/fixtures.mjs";

/** A real fight, with the effects drawn into lists instead of onto the screen. */
function stage(classId, { enabled = true } = {}) {
  const world = room({ classId });
  const poseOf = (id) => { const actor = world.actors.get(id); return actor && { x: actor.x, z: actor.z, yaw: 0, attack: 0, death: 0 }; };
  const effects = createCombatEffects({ bus: world.bus, poseOf, actorOf: (id) => world.actors.get(id), weaponOf: () => null, random: () => 0.5 });
  effects.setEnabled(enabled);
  const [foe] = world.enemies;
  Object.assign(foe, { speed: 0, timer: 999, hp: 5000, maxHp: 5000 });
  const draw = () => {
    const sprites = [], bands = [];
    effects.render({ begin() {}, flush() {}, sprite: (x, y, z, width, length, color, opacity, solid, axis) => sprites.push({ x, y, z, width, length, color, opacity, axis }),
      band: (a0, b0, o0, a1, b1, o1, color) => bands.push({ ...a1, color, opacity: o1 }) }, null, { world, projectiles: world.projectiles });
    return { sprites, bands };
  };
  const step = (frames, intent = {}) => { for (let i = 0; i < frames; i++) { play(world, 1, { cursor: foe, ...intent }); effects.update(1 / 60, world); } };
  const cast = (skill, cursor = foe) => { world.hero.focus = 100; step(1, { skill, cursor }); };
  return { world, effects, foe, draw, step, cast };
}

test("every skill draws from start to end, with effects on and off, within the limits", () => {
  for (const classId of ["warden", "ranger", "arcanist"]) for (const enabled of [true, false]) for (const skill of ["secondary", "skill1", "skill2", "ultimate"]) {
    if (classId === "warden" && skill === "secondary") continue;
    const { effects, draw, step, cast } = stage(classId, { enabled });
    cast(skill);
    let most = 0;
    for (let i = 0; i < 260; i++) {
      step(1);
      const { sprites, bands } = draw(), numbers = [...sprites, ...bands].flatMap(({ x, y, z, opacity, width = 1, length = 1 }) => [x, y, z, opacity, width, length]);
      assert.ok(numbers.every(Number.isFinite), `${classId} ${skill}`);
      most = Math.max(most, sprites.length + bands.length);
      if (!enabled) assert.equal(effects.size, 0);
    }
    assert.ok(most > 0 && most < EFFECT_LIMITS.quads, `${classId} ${skill}: ${most}`);
  }
});

test("an orb opens its rings when a bolt can set it off, and not before", () => {
  const { world, draw, step, cast } = stage("arcanist", { enabled: false });
  const rings = () => draw().bands.filter(({ y, color }) => y > 0.5 && color === PEARL).length;
  cast("skill1");
  while (!world.areas.length) step(1);
  const { arm } = world.areas[0].charged;
  step(Math.floor(arm * 60) - 3);
  assert.equal(rings(), 0);
  step(6);
  assert.ok(rings() > 0);
});

test("a pinned enemy wears the shot, and one that is only rooted stands in stakes", () => {
  const { world, foe, draw, step, cast } = stage("ranger", { enabled: false });
  const shafts = () => draw().sprites.filter(({ color, x, z }) => color === SHAFT && Math.hypot(x - foe.x, z - foe.z) < 1.2);
  world.statuses.apply("one", { kind: "root", duration: 0.3 });
  step(2);
  assert.equal(shafts().length, 6);
  step(30);
  assert.equal(shafts().length, 0);
  // Close to the south wall of the room, which stops the push.
  Object.assign(foe, { x: 8, z: 30 });
  world.hero.z = 25;
  cast("skill1");
  for (let i = 0; i < 90 && !world.statuses.get("one", "root"); i++) step(1);
  step(2);
  assert.equal(shafts().length, 1);
  assert.ok(Math.abs(shafts()[0].axis.z) > 0.9, "it points the way the shot flew");
  step(120);
  assert.equal(shafts().length, 0);
});

test("Focus given back runs from where it was earned to the hero", () => {
  const { world, foe, draw, step, cast } = stage("arcanist");
  foe.boss = true;
  world.zone.arenaLocked = true;
  const motes = () => draw().sprites.filter(({ color, width }) => color === STEEL && width === 0.05);
  let paid = 0;
  world.bus.on("vault:focus:returned", () => { paid++; });
  cast("skill1");
  while (!world.areas.length) step(1);
  step(40);
  for (let i = 0; i < 60 && !paid; i++) step(1, { attack: true, attackPressed: i === 0 });
  assert.equal(paid, 1);
  const gap = () => Math.min(...motes().map(({ x, z }) => Math.hypot(x - world.hero.x, z - world.hero.z)));
  step(8);
  const early = gap();
  step(10);
  assert.ok(Number.isFinite(early) && gap() < early);
  step(30);
  assert.equal(motes().length, 0);
});

test("each status is drawn on its enemy for every class, with effects off as well", () => {
  for (const classId of ["warden", "ranger", "arcanist"]) {
    const seen = ["burn", "slow", "mark", "root"].map((kind) => {
      const { world, foe, draw, step } = stage(classId, { enabled: false });
      step(1);
      const before = draw().sprites.length + draw().bands.length;
      world.statuses.apply("one", { kind, duration: 3, damage: 0, amount: 0.2, attackerId: "hero" });
      step(1);
      const { sprites, bands } = draw();
      assert.ok(sprites.length + bands.length > before, `${classId} ${kind}`);
      if (kind === "burn") assert.ok(sprites.every(({ y }) => y > 0.4 && foe), "flames stay off the ground, which belongs to warnings");
      return `${sprites.length} ${bands.length} ${sprites[0]?.color}`;
    });
    assert.equal(new Set(seen).size, 4);
  }
});

test("a blow throws up as much as it weighs", () => {
  const thrown = (blow, before) => {
    const { world, effects } = stage("ranger");
    before?.(world.bus);
    effects.reset();
    world.bus.emit("vault:impact", { attackerId: "hero", targetId: "one", amount: 30, x: 8, z: 12, direction: { x: 0, z: 1 }, killing: false, projectileKind: "ranger", attack: "ranger", ...blow });
    return effects.size;
  };
  const burst = (lit) => (bus) => bus.emit("vault:area:burst", { kind: "unstable-orb", team: "hero", lit, x: 8, z: 12, dx: 0, dz: 1, charged: {}, shape: { type: "circle", radius: 2.4 } });
  const sizes = [{}, { attack: "snare" }, { attack: "piercing-shot" }].map((blow) => thrown(blow)), kill = thrown({ killing: true }), counter = thrown({ counter: true });
  for (const [small, great] of [sizes, [sizes[1], kill], [kill, counter]]) assert.ok(small < great);
  assert.ok(sizes[1] < sizes[2]);
  const orb = { attack: "unstable-orb", projectileKind: undefined };
  assert.ok(thrown(orb, burst(false)) < thrown(orb, burst(true)));
});

test("losing its footing shows on an enemy and never on the hero", () => {
  const { world, effects, draw } = stage("warden");
  world.bus.emit("vault:stagger", { targetId: "hero", duration: 0.5 });
  assert.equal(effects.size, 0);
  world.bus.emit("vault:stagger", { targetId: "one", duration: 0.5 });
  assert.ok(effects.size > 0 && draw().sprites.length > effects.size);
});

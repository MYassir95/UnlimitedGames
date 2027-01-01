import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createCharacterMotion } from "../../template/src/graphics/character-motion.js";
import { createFigureActor } from "./render/figure-actor.mjs";
import { parseMotion } from "./render/motion.mjs";
import { FIGURES } from "./render/figures.mjs";
import { Vector3 } from "./vendor/three/three.module.js";

const file = readFileSync(new URL("./assets/models/motion.glb", import.meta.url));
const motion = parseMotion(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));
const wrap = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));

/** Plays a figure at 60 steps a second and records where its feet, hips and chest are in the world. */
function play(kind, { seconds, facing = () => 0, velocity = [0, 0], attackEvery = 0, dead = () => false }) {
  const actor = createFigureActor({ kind, hostile: !["warden", "ranger", "arcanist"].includes(kind), motion });
  const body = createCharacterMotion(), at = (name) => actor.bones[name].getWorldPosition(new Vector3());
  const across = (l, r) => Math.atan2(r.z - l.z, l.x - r.x), frames = [];
  let x = 0, z = 0;
  for (let i = -60; i < seconds * 60; i++) {
    const time = i / 60;
    x += velocity[0] / 60;
    z += velocity[1] / 60;
    if (attackEvery && i >= 0 && i % attackEvery === 0) body.trigger("attack");
    body.update({ x, z, yaw: facing(Math.max(0, time)), dead: dead(time) }, 1 / 60);
    const pose = body.sample(1);
    actor.update(pose, { time: time + 2 });
    actor.object.updateMatrixWorld(true);
    if (i >= 0) frames.push({ time, yaw: pose.yaw, attack: pose.attack, height: at("pelvis").y, left: at("foot_l"), right: at("foot_r"),
      hips: across(at("thigh_l"), at("thigh_r")), chest: across(at("clavicle_l"), at("clavicle_r")) });
  }
  return frames;
}
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const everyKind = Object.keys(FIGURES);

test("both feet stay where they are while the body turns a little", () => {
  for (const kind of everyKind) {
    const frames = play(kind, { seconds: 0.4, facing: (time) => time > 0 ? 0.6 : 0 }), first = frames[0], last = frames.at(-1);
    assert.ok(last.yaw > 0.55, "the body turns as fast as before");
    for (const side of ["left", "right"]) assert.ok(flat(first[side], last[side]) < 0.03, `${kind} ${side} ${flat(first[side], last[side])}`);
  }
});

test("a long turn on the spot is taken in steps, one foot down at a time", () => {
  for (const kind of everyKind) {
    const frames = play(kind, { seconds: 6, facing: (time) => Math.min(time, 4) });
    let planted = 0;
    for (let i = 1; i < frames.length; i++) if (Math.min(flat(frames[i].left, frames[i - 1].left), flat(frames[i].right, frames[i - 1].right)) < 0.002) planted++;
    assert.ok(planted / frames.length > 0.95, `${kind} has a foot planted ${planted} of ${frames.length} frames`);
    const start = frames[0], end = frames.at(-1), size = flat(start.left, start.right);
    const swung = Math.atan2(end.left.x - end.right.x, end.left.z - end.right.z) - Math.atan2(start.left.x - start.right.x, start.left.z - start.right.z);
    assert.ok(Math.abs(wrap(swung - 4)) < 0.4, `${kind} catches up with the body`);
    assert.ok(Math.abs(flat(end.left, end.right) - size) < 0.15 * size, `${kind} ends in its own stance`);
  }
});

test("hips swing over without snapping and legs never cross when turning on the move", () => {
  for (const kind of everyKind) {
    const frames = play(kind, { seconds: 5, facing: (time) => time * 3, velocity: [0, 3] });
    let before = null;
    for (let i = 1; i < frames.length; i++) {
      const { left, right, hips } = frames[i], speed = wrap(hips - frames[i - 1].hips) * 60;
      if (before !== null) assert.ok(Math.abs(speed - before) < 7, `${kind} hips jump by ${speed - before} rad/s at ${frames[i].time}`);
      before = speed;
      assert.ok((left.x - right.x) * Math.cos(hips) - (left.z - right.z) * Math.sin(hips) > 0.05, `${kind} crosses its legs at ${frames[i].time}`);
    }
  }
});

test("a planted foot holds about as well in every direction as it does walking forward", () => {
  for (const kind of ["husk", "gatekeeper"]) {
    const slide = (direction) => {
      const frames = play(kind, { seconds: 4, velocity: [Math.sin(direction) * 1.5, Math.cos(direction) * 1.5] });
      let total = 0;
      for (let i = 1; i < frames.length; i++) total += Math.min(flat(frames[i].left, frames[i - 1].left), flat(frames[i].right, frames[i - 1].right));
      return total / 4;
    };
    const forward = slide(0);
    for (let i = 1; i < 8; i++) assert.ok(slide(i * Math.PI / 4) < forward + 0.2, `${kind} slides ${slide(i * Math.PI / 4)} against ${forward} at ${i * 45} degrees`);
  }
});

test("a sideways step does not pull an attack off its aim", () => {
  for (const kind of ["warden", "ranger", "arcanist"]) {
    const aimed = (velocity) => play(kind, { seconds: 1.2, velocity, attackEvery: 36 }).filter(({ attack }) => Math.abs(attack - 0.5) < 0.03).map(({ chest }) => chest);
    const ahead = aimed([0, 4]);
    assert.ok(ahead.length);
    for (const sideways of [4, -4]) aimed([sideways, 0]).forEach((chest, i) => assert.ok(Math.abs(wrap(chest - ahead[i])) < 0.1, `${kind} faces ${chest} instead of ${ahead[i]}`));
  }
});

test("a fall is not held up by planted feet", () => {
  const turned = play("husk", { seconds: 0.5, facing: () => 0.7, dead: (time) => time > 0.15 }).at(-1);
  const straight = play("husk", { seconds: 0.5, dead: (time) => time > 0.15 }).at(-1);
  assert.ok(Math.abs(flat(turned.left, turned.right) - flat(straight.left, straight.right)) < 0.02);
});

test("running keeps the guard steady and each hero has a distinct vertical stride", () => {
  const span = values => Math.max(...values) - Math.min(...values);
  for (const [kind, speed, low, high] of [["warden", 4, 0.06, 0.09], ["ranger", 4.6, 0.1, 0.14], ["arcanist", 4, 0.03, 0.06]]) {
    const frames = play(kind, { seconds: 2, velocity: [0, speed] });
    const rise = span(frames.map(frame => frame.height));
    assert.ok(rise >= low && rise <= high, `${kind} pelvis travel: ${rise} m`);
    assert.ok(span(frames.map(frame => frame.chest)) < 0.65, `${kind} excessive torso swing`);
  }
});

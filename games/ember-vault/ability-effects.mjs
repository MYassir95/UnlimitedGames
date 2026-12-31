import { AMETHYST, arc, BURST, CHIP, fixed, hoop, PEARL, SHAFT, SILVER, SPLINTER, STEEL, TAU, tear, UP, VOID } from "./effect-shapes.mjs";
import { actorSize, projectileHeight } from "./visuals.mjs";

const SHARD = [0.5, 0.4, 0.74], SHADE = [0.05, 0.035, 0.09];
const IRON = [0.72, 0.76, 0.78], FLETCHING = [0.74, 0.86, 0.8], AIR = [0.72, 0.8, 0.77];
const ORB_HEIGHT = 1.15;
/** An orb that can be shot fills the ring a bolt has to hit. */
const ORB_REACH = 0.68;
/** The share of an orb's time in which it is seen to be running out. */
const FAILING = 0.3;

/**
 * Forming, the orb is a dim core that pulls its shards in. It opens two rings the moment a bolt can set it off, and
 * loses them again with its strength.
 */
export function drawOrb(batch, at, { radius, time, left, arm }) {
  const y = ORB_HEIGHT;
  if (time < arm) {
    const part = time / arm, core = 0.1 + 0.1 * part;
    arc(batch, at, radius, AMETHYST, { opacity: 0.32, width: 0.09 });
    batch.sprite(at.x, y, at.z, core * 2, core * 2, AMETHYST, 0.3);
    for (let i = 0; i < 9; i++) {
      const angle = i * TAU / 9 + part * 2.6, far = 0.24 + (1 - part) ** 2 * (0.9 + 0.5 * fixed(i));
      batch.sprite(at.x + Math.sin(angle) * far, y + (fixed(i + 20) - 0.5) * (1.4 - part), at.z + Math.cos(angle) * far, 0.05, 0.13, SHARD, 1, 1,
        { x: Math.cos(angle), y: 0.4, z: -Math.sin(angle) }, SPLINTER, fixed(i));
    }
    return;
  }
  const since = time - arm, failing = Math.max(0, 1 - left / FAILING);
  // It gutters like a flame. The rings stay, for as long as it can still be shot.
  const glow = (1 - 0.55 * failing) * (failing && Math.sin(time * 47) + Math.sin(time * 31) < -0.5 ? 0.45 : 1);
  arc(batch, at, radius, AMETHYST, { left, width: 0.12, opacity: 0.75 });
  const beat = 1 + 0.06 * Math.sin(time * 7), core = 0.3 * beat * (1 - 0.35 * failing);
  // Dark behind the rings, so they stand out from a guardian's own circles and from pale stone.
  batch.sprite(at.x, y, at.z, 1.25, 1.25, VOID, 0.85, 1);
  batch.sprite(at.x, y, at.z, 0.6 * beat, 0.6 * beat, AMETHYST, 0.36 * glow);
  batch.sprite(at.x, y, at.z, core, core, PEARL, 0.85 * glow);
  const open = 1 - (1 - Math.min(1, since / 0.16)) ** 3, reach = ORB_REACH * open;
  // One ring always stands open to the camera, which never turns. The other tumbles through it.
  hoop(batch, { ...at, y }, reach, PEARL, { lean: 0.6 + 0.25 * Math.sin(time * 1.7), turn: 0.5 * Math.sin(time * 2.2), width: 0.14, opacity: 0.55 + 0.45 * glow });
  hoop(batch, { ...at, y }, reach * 0.86, AMETHYST, { lean: 0.9, turn: -time * 1.6, width: 0.1, opacity: 0.5 + 0.45 * glow });
  for (let i = 0; i < 6; i++) {
    const angle = i * TAU / 6 - time * 1.1, drop = Math.max(0, failing * 1.6 - i * 0.16);
    batch.sprite(at.x + Math.sin(angle) * 0.46, Math.max(0.08, y + 0.2 * Math.sin(i * 2.1 + time * 2) - drop * drop), at.z + Math.cos(angle) * 0.46, 0.05, 0.1, SHARD, 1, 1, null, CHIP, fixed(i), time % 1);
  }
  const pop = 1 - since / 0.3;
  if (pop <= 0) return;
  hoop(batch, { ...at, y }, 0.5 + 1.1 * (1 - pop ** 2), PEARL, { width: 0.16 * pop + 0.04, opacity: pop, steps: 26 });
  batch.sprite(at.x, y, at.z, 0.9, 0.9, PEARL, 0.4 * pop * pop);
}

/** Set off, the orb breaks into a shell of shards. Left alone, it only goes out. */
export function drawOrbBurst(batch, area) {
  const left = area.life / BURST, part = 1 - left;
  if (!area.lit) {
    arc(batch, area, area.shape.radius * (1 - left ** 3), AMETHYST, { opacity: left * 0.3, width: 0.12 });
    batch.sprite(area.x, ORB_HEIGHT - 0.7 * part * part, area.z, 0.34 * left, 0.34 * left, AMETHYST, 0.5 * left);
    return;
  }
  const reach = 1 - left ** 3, radius = area.shape.radius;
  arc(batch, area, radius * reach, PEARL, { opacity: left, width: 0.12 + 0.3 * left });
  batch.sprite(area.x, ORB_HEIGHT, area.z, 0.6 + 1.5 * reach, 0.6 + 1.5 * reach, AMETHYST, 0.75 * left * left);
  if (part < 0.4) batch.sprite(area.x, ORB_HEIGHT, area.z, 0.75, 0.75, PEARL, 1 - part / 0.4);
  for (let i = 0; i < 20; i++) {
    const angle = i * 2.4, lift = fixed(i) * 1.15 - 0.2, far = radius * reach * (0.55 + 0.4 * fixed(i + 40));
    const axis = { x: Math.sin(angle), y: lift, z: Math.cos(angle) };
    batch.sprite(area.x + axis.x * far, Math.max(0.1, ORB_HEIGHT + lift * far), area.z + axis.z * far, 0.075, 0.42 * left + 0.12, i % 3 ? SHARD : PEARL, Math.min(1, left * 2.5), 1, axis, SPLINTER, fixed(i));
  }
}

/** A soft upright gap of light behind the hero, who stays dark and whole in front of it. */
function slit(batch, { x, z }, open) {
  batch.sprite(x, 1.3, z + 0.45, 0.14 + 0.4 * open, 1.7, AMETHYST, 0.6 * open, 0, UP);
  batch.sprite(x, 1.3, z + 0.45, 0.03 + 0.06 * open, 1.5, PEARL, 0.5 * open, 0, UP);
}

/** The way out: a tear where the hero stood, dark shapes along the path and a slit that closes behind whoever arrives. */
export function drawRiftCast(batch, pose, age) {
  slit(batch, pose, 0.3 + 0.7 * age);
}

export function drawRiftTravel(batch, from, pose, left) {
  slit(batch, pose, left);
  for (let i = 1; i <= 4; i++) {
    const u = i / 5, fade = Math.max(0, Math.min(1, left * 1.7 - 0.7 * (1 - u))) * 0.75;
    const x = from.x + (pose.x - from.x) * u, z = from.z + (pose.z - from.z) * u;
    batch.sprite(x, 0.8, z, 0.3, 0.85, SHADE, fade, 1, UP);
    batch.sprite(x, 1.62, z, 0.16, 0.19, SHADE, fade, 1, UP);
  }
}

export function drawRift(batch, area) {
  const left = area.remaining / area.duration, part = 1 - left;
  arc(batch, area, area.shape.radius, AMETHYST, { left });
  // It strains wider and shakes harder until it gives.
  const strain = part * part, shake = Math.floor(part * 14);
  batch.sprite(area.x, 1.15, area.z, 0.5 + 0.5 * part, 1.7, AMETHYST, 0.3 + 0.25 * strain, 0, UP);
  tear(batch, { x: area.x + (fixed(shake) - 0.5) * 0.14 * strain, z: area.z }, { width: 0.13 + 0.34 * strain, height: 2.3 + 0.3 * strain, seed: shake % 3 });
}

export function drawRiftBurst(batch, area) {
  const left = area.life / BURST, reach = 1 - left ** 3, radius = area.shape.radius;
  arc(batch, area, radius * reach, PEARL, { opacity: left, width: 0.1 + 0.24 * left });
  tear(batch, area, { width: 0.62 * left ** 3, height: 2.6 + 1.2 * reach, opacity: Math.min(1, left * 1.8), seed: 1 });
  batch.sprite(area.x, 1.2, area.z, 0.45 + 0.6 * left, 2.5, AMETHYST, 0.55 * left * left, 0, UP);
  for (let i = 0; i < 14; i++) {
    const angle = i * TAU / 14 + 0.2, far = radius * reach * (0.6 + 0.35 * fixed(i)), x = Math.sin(angle), z = Math.cos(angle);
    batch.sprite(area.x + x * far, 0.35 + 0.75 * fixed(i + 9) * left, area.z + z * far, 0.075, (0.3 + 0.4 * fixed(i + 3)) * left + 0.1, i % 3 ? SHARD : PEARL, Math.min(1, left * 2.5), 1,
      { x: x * 0.5, y: 1, z: z * 0.5 }, SPLINTER, fixed(i));
  }
}

/** A dart as long as an arm, with an iron head: `x`, `y` and `z` are the middle of its shaft. */
function dart(batch, { x, y, z }, axis, { size = 1, opacity = 1 } = {}) {
  const far = Math.hypot(axis.x, axis.y, axis.z), along = (d) => [x + axis.x / far * d * size, y + axis.y / far * d * size, z + axis.z / far * d * size];
  batch.sprite(...along(0), 0.075 * size, 0.85 * size, SHAFT, opacity, 1, axis, SPLINTER, 0.2);
  batch.sprite(...along(0.78), 0.13 * size, 0.27 * size, IRON, opacity, 1, axis, SPLINTER, 0.6);
  batch.sprite(...along(-0.62), 0.15 * size, 0.24 * size, FLETCHING, opacity, 1, axis, SPLINTER, 0.4);
}

export function drawPinCast(batch, pose, aim, age) {
  const { x, z } = aim, back = 1.05 - 0.35 * age, at = { x: pose.x + x * back, y: 1.3, z: pose.z + z * back };
  dart(batch, at, { x, y: 0, z }, { opacity: Math.min(1, age * 3) });
}

/** The air folds back from the head of the heavy shot. */
export function drawPinFlight(batch, shot) {
  const { x, z, dx, dz } = shot, y = projectileHeight(shot);
  dart(batch, { x: x - dx * 0.4, y, z: z - dz * 0.4 }, { x: dx, y: 0, z: dz });
  for (let i = 0; i < 3; i++) for (const side of [-1, 1]) {
    const tip = 0.28 - i * 0.62, wide = 0.3 + i * 0.09, opacity = 0.8 - i * 0.24;
    const at = (along, across) => ({ x: x + dx * along - dz * across * side, y, z: z + dz * along + dx * across * side });
    batch.band(at(tip, 0.02), at(tip - 0.16, 0.02), opacity, at(tip - 0.5, wide), at(tip - 0.58, wide), 0, AIR, 1, true);
  }
}

/** The furrows of whoever a heavy shot drove back, from where it was struck. */
export function drawSkid(batch, { from, to, size, part }) {
  const x = to.x - from.x, z = to.z - from.z, far = Math.hypot(x, z);
  if (far < 0.3) return;
  const opacity = 0.7 * (1 - part);
  for (const side of [-1, 1]) {
    const at = ({ x: px, z: pz }, out) => ({ x: px - z / far * side * out * size, y: 0.07, z: pz + x / far * side * out * size });
    batch.band(at(from, 0.14), at(from, 0.24), 0, at(to, 0.1), at(to, 0.28), opacity, VOID, 1);
  }
}

/** Stone breaks out of the wall round the head of the shot. */
export function drawPinned(batch, { x, z, dx, dz, part }) {
  const left = 1 - part, reach = 1 - left ** 3;
  for (let i = 0; i < 12; i++) {
    const angle = i * TAU / 12 + 0.2, side = Math.sin(angle), up = Math.cos(angle), far = 0.25 + reach * (0.7 + 0.5 * fixed(i));
    const axis = { x: -dz * side - dx * 0.5, y: up, z: dx * side - dz * 0.5 };
    batch.sprite(x + dx * 0.45 + axis.x * far, Math.max(0.1, 1.15 + axis.y * far), z + dz * 0.45 + axis.z * far, 0.09, 0.34 * left + 0.08, [0.62, 0.58, 0.52], Math.min(1, left * 2.5), 1, axis, SPLINTER, fixed(i));
  }
}

const BONE = [0.62, 0.58, 0.5], COLD = [0.5, 0.6, 0.72], FROST = [0.68, 0.84, 1], FIRE = [[1, 0.36, 0.09], [1, 0.72, 0.36]];

function burning(batch, { x, z }, size, time, strength) {
  for (let i = 0; i < 5; i++) {
    const beat = (time * 1.5 + fixed(i)) % 1, angle = i * 2.4 + Math.floor(time * 1.5 + fixed(i)) * 1.7, live = Math.sin(Math.PI * beat) * strength;
    const px = x + Math.sin(angle) * 0.24 * size, pz = z + Math.cos(angle) * 0.24 * size + 0.12, y = (0.6 + 0.26 * (i % 4) + 0.5 * beat) * size;
    const axis = { x: 0.25 * Math.sin(time * 9 + i), y: 1, z: 0 };
    batch.sprite(px, y, pz, 0.13 * size, 0.36 * size, FIRE[0], 0.62 * live, 0, axis);
    batch.sprite(px, y - 0.08 * size, pz, 0.06 * size, 0.19 * size, FIRE[1], 0.8 * live, 0, axis);
  }
}

function slowed(batch, { x, z }, size, time, strength) {
  for (let i = 0; i < 6; i++) {
    const angle = i * TAU / 6 + time * 0.5, far = 0.42 * size;
    batch.sprite(x + Math.sin(angle) * far, 0.3 * size, z + Math.cos(angle) * far, 0.36 * size, 0.3 * size, COLD, 0.5 * strength, 1, null, 1, fixed(i), 0.2 + 0.1 * Math.sin(time + i));
    batch.sprite(x + Math.sin(angle + 0.5) * far * 0.8, 0.22 * size, z + Math.cos(angle + 0.5) * far * 0.8, 0.045 * size, (0.18 + 0.1 * fixed(i)) * size, FROST, strength, 1,
      { x: Math.sin(angle + 0.5) * 0.4, y: 1, z: Math.cos(angle + 0.5) * 0.4 }, SPLINTER, fixed(i + 5));
  }
}

/** Stakes that lean in on their victim, and sink as the hold runs out. */
function rooted(batch, { x, z }, size, left) {
  for (let i = 0; i < 6; i++) {
    const angle = i * TAU / 6 + 0.4, sin = Math.sin(angle), cos = Math.cos(angle), high = (0.38 + 0.3 * left) * size, far = (0.62 - 0.12 * left) * size;
    const axis = { x: -sin * 0.55, y: 1, z: -cos * 0.55 };
    batch.sprite(x + sin * far, high * 0.75, z + cos * far, 0.08 * size, high, SHAFT, 1, 1, axis, SPLINTER, fixed(i));
    batch.sprite(x + sin * (far - high * 0.32), high * 1.35, z + cos * (far - high * 0.32), 0.05 * size, high * 0.32, SILVER, 1, 1, axis, SPLINTER, fixed(i));
  }
}

/** Drawn from the fight itself and never from particles, so every status shows on Low and with effects off as well. */
export function drawStatuses(batch, world, { poseOf, alpha, pins, seen }) {
  const { hero, time = 0 } = world;
  for (const foe of world.enemies) {
    if (!(foe.hp > 0) || foe.asleep || Math.hypot(foe.x - hero.x, foe.z - hero.z) > seen) continue;
    const [burn, slow, mark, root] = ["burn", "slow", "mark", "root"].map((kind) => world.statuses.get(foe.id, kind));
    if (!burn && !slow && !mark && !root) continue;
    const at = poseOf(foe.id, alpha) ?? foe, size = actorSize(foe), fading = ({ remaining }) => Math.min(1, remaining * 3);
    if (slow) slowed(batch, at, size, time, fading(slow));
    if (root) {
      const left = root.remaining / root.duration, pin = pins.get(foe.id);
      arc(batch, at, 0.78 * size, BONE, { left, width: 0.09, opacity: 0.8 });
      if (pin) {
        // The shot stands in the wall behind, and shivers for a moment.
        const shiver = Math.max(0, 1 - (root.duration - root.remaining) / 0.35) * 0.12 * Math.sin(time * 70);
        dart(batch, { x: at.x - pin.dx * 0.42, y: 1.2 * size, z: at.z - pin.dz * 0.42 }, { x: pin.dx, y: -0.22 + shiver, z: pin.dz }, { size: 1.25, opacity: fading(root) });
      } else rooted(batch, at, size, left);
    }
    if (mark) for (let i = 0; i < 4; i++) arc(batch, at, (foe.boss ? 0.86 : 0.95) * size + 0.08 * Math.sin(time * 5), SILVER,
      { y: root ? 0.38 : 0.16, yaw: i * TAU / 4 + TAU / 8, span: 0.62, width: 0.17, opacity: 0.95 * fading(mark) });
    if (burn) burning(batch, at, size, time, fading(burn));
  }
}

/** Whoever loses its footing: a ring of splinters breaks off it at the height of its chest. */
/** Seconds that returned Focus takes to reach the hero. */
export const RETURN = 0.45;

/** Focus that a well-placed skill gives back: a few motes that swing out and run into the hero. */
export function drawFocusReturn(batch, from, hero, part) {
  for (let i = 0; i < 6; i++) {
    const along = Math.min(1, part * 1.35 - fixed(i) * 0.35);
    if (along <= 0 || along >= 1) continue;
    const gone = along * along, bow = Math.sin(along * Math.PI) * (fixed(i + 5) - 0.5) * 2.4;
    const x = hero.x - from.x, z = hero.z - from.z, far = Math.hypot(x, z) || 1;
    batch.sprite(from.x + x * gone - z / far * bow, 1.1 + Math.abs(bow) * 0.5, from.z + z * gone + x / far * bow, 0.05, 0.05 + 0.3 * along,
      STEEL, 0.75, 0, { x, y: 0, z });
  }
}

export function drawStagger(batch, { x, z, size, part }) {
  const left = 1 - part, far = (0.45 + 0.85 * (1 - left ** 3)) * size;
  for (let i = 0; i < 10; i++) {
    const angle = i * TAU / 10, sin = Math.sin(angle), cos = Math.cos(angle), wild = fixed(i) - 0.5;
    batch.sprite(x + sin * far, (1.25 + wild * 0.5 * part) * size, z + cos * far, 0.05 * size, 0.24 * size * (0.4 + 0.6 * left), [0.95, 0.9, 0.8], Math.min(1, left * 2.5), 1,
      { x: cos + sin * part, y: wild * part * 2, z: -sin + cos * part }, SPLINTER, fixed(i + 3));
  }
}

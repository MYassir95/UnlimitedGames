/** Builds the sounds of the bow and orb skills, the fight signals and the menus. See README.md: node build.mjs <folder with the recordings> [name ...] */
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { air, band, bell, boom, decay, decode, encode, fade, findFile, high, iron, layers, loudness, low, master, noise, peakOf, pitch, RATE, reversed, room, samples, tone, trim } from "./kit.mjs";

const [recordings = "", ...wanted] = process.argv.slice(2);
const OUT = fileURLToPath(new URL("../../assets/audio/", import.meta.url));

const take = (pack, name, rate = 1, length) => pitch(trim(decode(findFile(join(recordings, pack), name)), length), rate);
const metal = (name, rate, length) => take("100-cc0-metal-and-wood-sfx", name, rate, length);
const rpg = (name, rate, length) => take("80-cc0-rpg-sfx", name, rate, length);
const gear = (name, rate, length) => take("fantasy-weapons-and-apparel-sfx-library", name, rate, length);
const swish = (number, rate) => take("swishes-sound-pack", `swish-${number}`, rate);
/** A clip the game already has. */
const own = (name, rate = 1, length) => pitch(trim(decode(join(OUT, `${name}.mp3`)), length), rate);

/** A bow's string and the wood behind it. */
const string = (rate) => layers(0.24, [0, metal("wood_hit_09", rate, 0.14), 0.6], [0, tone(225 * rate, 150 * rate, 0.22, 0.05), 0.55], [0, tone(390 * rate, 303 * rate, 0.2, 0.03), 0.2]);
const breath = (length, seed, from, to) => air(length, seed, length * 0.92, from, to);
/** Small cracks, closer together at the start. */
const crackle = (length, seed, count) => layers(length, ...Array.from({ length: count }, (_, i) => {
  const share = (i + 0.5 * ((seed * (i + 3)) % 7) / 7) / count;
  return [length * share ** 1.6 * 0.9, decay(band(noise(0.03, seed + i), 1400 + 260 * (i % 5), 5200), 0.005), 1 - share * 0.8];
}));

// --- The Arcanist's orb ---

/** Drawn together out of the air and left hanging: it ends open, on a hum. */
const orb = (i) => room(layers(0.75,
  [0, breath(0.24, 11 + i, 380, 2600), 0.4],
  [0.16, tone(98 + 5 * i, 147 + 6 * i, 0.55, 0.22, 0.09, 0.02), 0.8],
  [0.18, tone(196 + 10 * i, 296 + 12 * i, 0.5, 0.16, 0.09, 0.03), 0.3],
  [0.2, low(rpg("item_gem_02", 0.42 + 0.04 * i, 0.3), 2400), 0.28]), { wet: 0.35, tail: 0.5, size: 0.8 });
/** It holds, and can be shot: one clear drop, higher than anything around it. */
const orbArm = () => room(layers(0.4, [0, bell(740, 0.38, 0.1, 0.003), 0.7], [0.055, bell(988, 0.3, 0.09, 0.003), 0.45], [0, tone(147, 147, 0.3, 0.1), 0.35]), { wet: 0.4, tail: 0.4, size: 0.8 });
/** Shot at the right moment. The charge goes off at once, and splinters fall. */
const orbBurst = (i) => room(layers(1.05,
  [0, own("shatter", 0.62 + 0.07 * i, 0.5), 0.55],
  [0, boom(54 + 5 * i, 0.13, 0.8), 1],
  [0, decay(band(noise(0.3, 31 + i), 350, 3800), 0.045), 0.7],
  [0.012, metal("metal_slam_01", 0.52 + 0.05 * i, 0.4), 0.4],
  [0.03, tone(740, 185, 0.6, 0.12, 0.07), 0.28],
  [0.12, crackle(0.7, 41 + 9 * i, 13), 0.16]), { wet: 0.28, tail: 0.6, size: 0.8 });
/** Nobody shot it: the hum sinks and goes out. Small, because nothing happened. */
const orbFizzle = () => room(layers(0.7,
  [0, tone(294, 82, 0.6, 0.18, 0.2, 0.01), 0.7],
  [0, reversed(breath(0.5, 51, 500, 2400)), 0.35],
  [0.06, crackle(0.5, 57, 8), 0.2]), { wet: 0.25, tail: 0.35 });

// --- The Ranger's pinning shot ---

/** A heavy shaft: more iron and a lower string than the full draw. */
const pin = (i) => room(layers(0.6,
  [0, string(0.6 + 0.04 * i), 1],
  [0, boom(72 + 4 * i, 0.07, 0.35), 0.6],
  [0, metal("metal_spring_02", 0.8 + 0.06 * i, 0.16), 0.16],
  [0.02, high(low(swish(9 + i, 0.55), 3200), 250), 0.55]), { wet: 0.2, tail: 0.4 });
/** Iron driven through armour into stone. */
const pinWall = (i) => room(layers(0.8,
  [0, metal(i === 1 ? "hammer_02" : "hammer_04", 0.7, 0.35), 0.75],
  [0, boom(82 - 6 * i, 0.08, 0.5), 0.9],
  [0, decay(band(noise(0.12, 61 + i), 500, 4200), 0.018), 0.55],
  [0.004, metal("wood_slam_04", 0.72 + 0.06 * i, 0.3), 0.5],
  [0.07, rpg(`stones_0${i + 1}`, 0.75, 0.4), 0.2]), { wet: 0.24, tail: 0.5 });
/** And it holds: wood under strain, then cloth and iron pulling at it. */
const pinned = (i) => room(layers(0.65,
  [0, low(metal(i === 1 ? "wood_squeak_01" : "wood_squeak_02", 0.62, 0.45), 2600), 0.7],
  [0.05, low(gear(`quiver-leather-squeeze-0${4 + i}`, 0.8, 0.3), 2400), 0.4],
  [0.22, rpg(`chain_0${i + 1}`, 0.8, 0.3), 0.22]), { wet: 0.16, tail: 0.3 });

// --- More takes of the skills that are used all the time ---

const rift = (i) => room(layers(0.8,
  [0, reversed(own("shatter", 0.88 + 0.12 * i, 0.17)), 0.42],
  [0, breath(0.17, 71 + i, i === 2 ? 700 : 420, i === 2 ? 4200 : 3000), 0.4],
  [0.17, boom(i === 2 ? 80 : 94, 0.06, 0.35), 0.9],
  [0.17, bell(i === 2 ? 440 : 523, 0.6, 0.11), 0.36],
  [0.18, tone(i === 2 ? 540 : 700, 95, 0.4, 0.07, 0.16), 0.28]), { wet: 0.32, tail: 0.5, size: 0.8 });
const riftBurst = (i) => room(layers(0.9,
  [0, own("shatter", i === 2 ? 0.8 : 0.96, 0.4), 0.5],
  [0, boom(i === 2 ? 64 : 76, 0.09, 0.6), 1],
  [0, decay(band(noise(0.3, 75 + i), 600, 4800), 0.05), 0.4],
  [0.03, bell(i === 2 ? 370 : 440, 0.7, 0.13), 0.22]), { wet: 0.26, tail: 0.5, size: 0.8 });
/** Five strings in one breath, never spaced the same. */
const fan = (i) => room(layers(0.6,
  ...[0, 1, 2, 3, 4].map((shot) => [(i === 2 ? [0, 0.018, 0.045, 0.062, 0.088] : [0, 0.028, 0.044, 0.072, 0.09])[shot], string((i === 2 ? 1.08 : 0.88) + (i === 2 ? -0.045 : 0.06) * shot), 0.8]),
  [0.02, low(swish(i === 2 ? 11 : 12, 0.8), 4500), 0.45]), { wet: 0.16, tail: 0.35 });

// --- What the player has to know ---

/** Now: two dry taps, iron on wood, too short to be a note. */
const dodgeNow = () => layers(0.1,
  [0, decay(high(metal("wood_hit_05", 1.7, 0.05), 900), 0.012), 0.8],
  [0, decay(iron(1960, 0.09, 0.03), 0.02), 0.5],
  [0.034, decay(high(metal("wood_hit_05", 2, 0.05), 900), 0.012), 0.6],
  [0.034, decay(iron(2330, 0.06, 0.025), 0.018), 0.4]);
/** Something starts where the player cannot see: a low double knock with enough grit to tell its side. */
const flank = () => room(layers(0.42,
  [0, boom(118, 0.06, 0.2), 0.8], [0, band(metal("wood_slam_01", 0.6, 0.2), 180, 1500), 0.8],
  [0.13, boom(140, 0.07, 0.25), 0.9], [0.13, band(metal("wood_slam_01", 0.7, 0.2), 200, 1900), 1],
  [0, decay(band(noise(0.35, 81), 300, 1300), 0.1), 0.25]), { wet: 0.12, tail: 0.2 });
/** A skill can be used again: a buckle closing. */
const primed = () => layers(0.26, [0, low(gear("belt-buckle-02", 0.95, 0.09), 4200), 0.6], [0.012, bell(440, 0.24, 0.06), 0.45], [0, boom(165, 0.025, 0.1), 0.3]);
/** Not enough Focus: a breath that finds nothing. */
const drained = () => room(layers(0.5,
  [0, tone(247, 104, 0.42, 0.13, 0.11, 0.012), 0.8], [0, tone(370, 156, 0.4, 0.09, 0.11, 0.012), 0.3],
  [0, reversed(breath(0.36, 91, 900, 3600)), 0.95]), { wet: 0.18, tail: 0.25 });
/** Health is low: the breath goes out of the hero over two heavy heartbeats. */
const faint = () => room(layers(1.15,
  [0, boom(56, 0.1, 0.5), 1], [0.02, low(metal("wood_hit_09", 0.5, 0.3), 700), 0.5],
  [0.3, boom(49, 0.11, 0.6), 0.85], [0.32, low(metal("wood_hit_09", 0.45, 0.3), 600), 0.35],
  [0.05, low(take("80-cc0-creture-sfx-2", "human_03", 0.7, 0.5), 1700), 0.45]), { wet: 0.2, tail: 0.4 });

/** The guardian draws up: everything is sucked toward the blow, which has its own sound. */
const dread = () => {
  const length = 1.55, rising = (x, power) => x.map((value, i) => value * Math.min(1, i / RATE / length) ** power);
  return fade(layers(length,
    [0, rising(band(noise(length, 101), 90, 700), 2.2), 0.8],
    [0, rising(tone(110, 41, length, 9, 1.1, 0.05), 1.2), 0.9],
    [0, rising(high(reversed(own("guardbreak", 0.4, 1.5 * 0.4)), 200), 2), 0.4],
    [0, rising(low(reversed(metal("metal_sheet_02", 0.4, 0.6)), 1500), 1.6), 0.5]), 0.05, 0.05);
};

// --- The guardian's second half: drums over his music, each in step with it ---

/** Three rounds are made and the second is kept, so it runs on smoothly from its end to its start. */
function round(length, wet, strokes) {
  const thrice = [0, 1, 2].flatMap((turn) => strokes.map(([at, signal, gain]) => [at + turn * length, signal, gain])), lead = samples(0.1);
  const made = room(layers(length * 3 + 0.8, ...thrice), { wet, tail: 0.5, size: 0.8 }), start = samples(length);
  return made.slice(start - lead, start + samples(length) + lead);
}
const drum = (frequency, rate) => layers(0.7, [0, boom(frequency, 0.13, 0.65), 1], [0, low(metal("wood_slam_02", rate, 0.4), 1600), 0.7]);
/** The gate: a march. Three uneven strokes to the bar, iron between them, and a roll into every fourth. */
const turnedGate = () => {
  const beat = 0.75, big = drum(58, 0.5), small = drum(82, 0.7), iron = low(rpg("chain_02", 0.7, 0.3), 3500);
  return round(12, 0.25, [0, 1, 2, 3].flatMap((bar) => {
    const at = (eighth) => bar * 3 + eighth * beat / 2;
    return [[at(0), big, 1], [at(3), small, 0.55], [at(6), big, 0.8], [at(2), iron, 0.12], [at(5), iron, 0.16], ...bar === 3 ? [6.5, 7, 7.33, 7.67].map((eighth, i) => [at(eighth), small, 0.3 + 0.12 * i]) : []];
  }));
};
/** The court: a slow, heavy tread with a blade drawn over stone behind it. */
const turnedCourt = () => {
  const beat = 0.75, start = 1.003, step = drum(50, 0.42), answer = drum(74, 0.62), blade = low(metal("metal_slam_01", 0.45, 0.6), 2600);
  return round(12, 0.4, Array.from({ length: 8 }, (_, i) => i).flatMap((i) => {
    const at = start + i * 2 * beat;
    return [[at, step, i % 2 ? 0.8 : 1], [at + beat, answer, 0.35], [at + beat * 1.5, answer, 0.5], ...i % 4 === 3 ? [[at + beat, blade, 0.3]] : []];
  }));
};
/** The vault: a heart that beats without a bar, swelling and sinking. */
const turnedVault = () => {
  const length = 5443201 / 44100 / 9, pulse = length / 40, beat = drum(46, 0.38), after = drum(62, 0.5);
  return round(length, 0.35, Array.from({ length: 20 }, (_, i) => i).flatMap((i) => {
    const swell = 0.75 + 0.25 * Math.sin(2 * Math.PI * (i - 3) / 10), at = 0.144 + i * 2 * pulse;
    return [[at, beat, swell], [at + pulse, after, swell * 0.5]];
  }));
};

// --- What the fights add ---

/** The Gatekeeper's charge ends at a wall: iron and stone at once, then he staggers and fights for breath. */
const reel = () => room(layers(1.7,
  [0, metal("metal_slam_01", 0.55, 0.6), 0.9],
  [0, boom(58, 0.14, 0.8), 1],
  [0, decay(band(noise(0.4, 111), 400, 3600), 0.05), 0.5],
  [0.05, rpg("stones_02", 0.6, 0.7), 0.4],
  [0.42, low(take("80-cc0-creature-sfx", "grunt_03", 0.5, 0.5), 2200), 0.6],
  [0.62, boom(66, 0.07, 0.4), 0.55], [0.62, rpg("chain_02", 0.7, 0.4), 0.35],
  [1.02, boom(60, 0.07, 0.4), 0.4], [1.04, rpg("chain_01", 0.65, 0.4), 0.25]), { wet: 0.22, tail: 0.5 });
/** The King's blow comes back. A toll says so at once, then the blow runs backwards into its repeat, 0.75 s later. */
const echo = () => {
  const length = 0.75, swell = reversed(own("slam-1", 0.8, 0.55 * 0.8));
  return fade(layers(length,
    [0, bell(311, 0.7, 0.2, 0.002), 0.9], [0, iron(622, 0.4, 0.09), 0.4], [0.17, bell(233, 0.55, 0.2, 0.002), 0.8],
    [length - swell.length / RATE, swell, 0.55]), 0.001, 0.02);
};
/** The fallen gets up: its last breath drawn back in, earth and iron moving under it. */
const regrave = (i) => room(layers(1.15,
  [0, reversed(low(take("80-cc0-creature-sfx", i === 1 ? "monster_02" : "monster_05", 0.62, 0.45), 2400)), 0.75],
  [0, tone(62 + 6 * i, 104 + 8 * i, 1, 0.5, 0.4, 0.1), 0.5],
  [0.12, low(rpg(`stones_0${2 + i}`, 0.6, 0.5), 3000), 0.55],
  [0.5, rpg(`stones_0${i}`, 0.7, 0.4), 0.4], [0.66, rpg(`chain_0${1 + i}`, 0.75, 0.35), 0.3]), { wet: 0.24, tail: 0.4 });
/** Focus comes back: `drained` turned upwards, in a third of the time. */
const refund = (i) => layers(0.24,
  [0, tone(233 + 14 * i, 415 + 25 * i, 0.22, 0.09, 0.05, 0.008), 0.7],
  [0, tone(349 + 21 * i, 622 + 37 * i, 0.2, 0.06, 0.05, 0.008), 0.25],
  [0, breath(0.12, 121 + i, 1200, 4200), 0.35]);

// --- Menus ---

/** Coins counted out onto the counter. */
const buy = () => room(layers(0.75, [0, rpg("item_coins_01", 0.82, 0.35), 0.8], [0.2, rpg("item_coins_03", 0.74, 0.4), 0.6],
  [0.02, metal("wood_hit_08", 0.8, 0.12), 0.5], [0.24, metal("wood_hit_08", 0.7, 0.12), 0.4]), { wet: 0.14, tail: 0.3 });
/** A point goes into the tree: one stroke of the chisel. */
const spend = (i) => room(layers(0.6, [0, metal(`hammer_0${2 * i - 1}`, 0.86, 0.3), 0.55], [0, boom(98, 0.05, 0.3), 0.8],
  [0.02, bell(i === 1 ? 294 : 330, 0.55, 0.2), 0.45], [0.05, rpg(`stones_0${i}`, 1, 0.2), 0.12]), { wet: 0.24, tail: 0.4 });

/** Name -> [loudest 50 ms in dB, kbit/s, sound] */
const each = (name, takes, loud, kbps, recipe) => takes.map((i) => [`${name}-${i}`, [loud, kbps, () => recipe(i)]]);
const SOUNDS = Object.fromEntries([
  ...each("orb", [1, 2], -14, 48, orb), ["orbarm", [-17, 48, orbArm]], ...each("orbburst", [1, 2], -9, 64, orbBurst), ["orbfizzle", [-17, 48, orbFizzle]],
  ...each("pin", [1, 2], -11, 64, pin), ...each("pinwall", [1, 2], -10, 64, pinWall), ...each("pinned", [1, 2], -15, 48, pinned),
  ...each("rift", [2, 3], -13, 48, rift), ...each("riftburst", [2, 3], -10, 56, riftBurst), ...each("fan", [2, 3], -12, 64, fan),
  ["dodgenow", [-15, 64, dodgeNow]], ["flank", [-13, 48, flank]], ["primed", [-17, 48, primed]], ["drained", [-16, 48, drained]], ["faint", [-12, 48, faint]],
  ["turned-gate", [-13, 40, turnedGate]], ["turned-court", [-13, 40, turnedCourt]], ["turned-vault", [-13, 40, turnedVault]],
  ["reel", [-9, 56, reel]], ["echo", [-11, 56, echo]], ...each("regrave", [1, 2], -12, 48, regrave), ...each("refund", [1, 2], -18, 48, refund),
  ["dread", [-11, 48, dread]], ["buy", [-16, 64, buy]], ...each("spend", [1, 2], -15, 56, spend),
]);

for (const [name, [loud, kbps, recipe]] of Object.entries(SOUNDS)) {
  if (wanted.length && !wanted.includes(name)) continue;
  const made = master(recipe(), loud);
  encode(join(OUT, `${name}.mp3`), made, kbps);
  console.log(name.padEnd(12), `${(made.length / RATE).toFixed(2)} s`, `${loudness(made).toFixed(1)} dB`, `peak ${(20 * Math.log10(peakOf(made))).toFixed(1)} dB`);
}

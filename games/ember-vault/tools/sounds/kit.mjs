/** The building blocks of `build.mjs`: mono signals as Float32Array at 44.1 kHz. */
import { execFileSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { join, parse } from "node:path";

export const RATE = 44100;
export const samples = (seconds) => Math.round(seconds * RATE);
const silence = (seconds) => new Float32Array(samples(seconds));

export function decode(file, channels = 1) {
  const bytes = execFileSync("ffmpeg", ["-v", "error", "-i", file, "-ac", String(channels), "-ar", String(RATE), "-f", "f32le", "-"], { maxBuffer: 2 ** 30 });
  return new Float32Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length));
}

/** Files are written once, with noise from a fixed seed, so a recipe always gives the same sound. */
export function encode(file, signal, kbps) {
  execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "f32le", "-ar", String(RATE), "-ac", "1", "-i", "-", "-map_metadata", "-1",
    "-c:a", "libmp3lame", "-b:a", `${kbps}k`, file], { input: Buffer.from(signal.buffer, signal.byteOffset, signal.byteLength) });
}

export function findFile(folder, name) {
  for (const entry of readdirSync(folder, { recursive: true })) if (parse(entry).name === name) return join(folder, entry);
  throw new Error(`No recording called ${name} in ${folder}`);
}

export const peakOf = (x) => x.reduce((most, value) => Math.max(most, Math.abs(value)), 0);
export const fade = (x, start = 0.001, end = 0.03) => x.map((value, i) => value * Math.min(1, start ? i / samples(start) : 1, (x.length - 1 - i) / samples(end)));
export const decay = (x, time) => x.map((value, i) => value * Math.exp(-i / RATE / time));
export const reversed = (x) => x.slice().reverse();

/** From just before the sound begins, for `length` seconds. */
export function trim(x, length = Infinity, threshold = 0.08) {
  const limit = peakOf(x) * threshold, start = Math.max(0, x.findIndex((value) => Math.abs(value) > limit) - samples(0.002));
  return fade(x.slice(start, start + (length < Infinity ? samples(length) : x.length)), 0.0005, 0.02);
}

/** Faster and higher above 1, slower and lower below. */
export function pitch(x, rate) {
  return Float32Array.from({ length: Math.floor((x.length - 1) / rate) }, (_, i) => {
    const at = i * rate, index = Math.floor(at);
    return x[index] + (x[index + 1] - x[index]) * (at - index);
  });
}

function filter(x, frequency, q, shape) {
  const w = 2 * Math.PI * frequency / RATE, c = Math.cos(w), a = Math.sin(w) / 2 / q, b = shape(c, a), out = new Float32Array(x.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const y = (b[0] * x[i] + b[1] * x1 + b[2] * x2 + 2 * c * y1 - (1 - a) * y2) / (1 + a);
    x2 = x1; x1 = x[i]; y2 = y1; y1 = y;
    out[i] = y;
  }
  return out;
}
export const low = (x, frequency) => filter(x, frequency, 0.707, (c) => [(1 - c) / 2, 1 - c, (1 - c) / 2]);
export const high = (x, frequency) => filter(x, frequency, 0.707, (c) => [(1 + c) / 2, -1 - c, (1 + c) / 2]);
export const band = (x, from, to) => low(high(x, from), to);

export function noise(length, seed) {
  let state = seed >>> 0;
  return silence(length).map(() => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 31 - 1;
  });
}
/** Air that swells to its loudest at `peak` seconds and is gone at the end. */
export const air = (length, seed, peak, from, to) => band(noise(length, seed), from, to).map((value, i) => {
  const at = i / RATE;
  return value * (at < peak ? (at / peak) ** 2 : ((length - at) / (length - peak)) ** 2);
});
/** A tone whose pitch glides from one frequency to another, with a sharp start and a long end. */
export function tone(from, to, length, time, glide = 0.03, attack = 0.002) {
  let phase = 0;
  return silence(length).map((_, i) => {
    const at = i / RATE;
    phase += 2 * Math.PI * (to + (from - to) * Math.exp(-at / glide)) / RATE;
    return Math.sin(phase) * Math.exp(-at / time) * Math.min(1, at / attack);
  });
}
export const boom = (frequency, time, length) => tone(frequency * 1.9, frequency, length, time);
function partials(list, frequency, length, time, attack, beat) {
  const out = silence(length);
  for (const [ratio, gain, share] of list) {
    const w = 2 * Math.PI * frequency * ratio / RATE;
    for (let i = 0; i < out.length; i++) {
      const at = i / RATE;
      out[i] += gain * (Math.sin(w * i) + 0.5 * Math.sin(w * beat * i)) * Math.exp(-at / (time * share)) * Math.min(1, at / attack);
    }
  }
  return out;
}
export const bell = (frequency, length, time, attack = 0.004) => partials([[0.5, 0.6, 1.6], [1, 1, 1], [1.19, 0.5, 0.8], [1.5, 0.35, 0.7], [2, 0.4, 0.5], [2.74, 0.15, 0.35]], frequency, length, time, attack, 1.0016);
export const iron = (frequency, length, time) => partials([[1, 1, 1], [1.58, 0.7, 0.8], [2.31, 0.5, 0.6], [3.17, 0.34, 0.42], [4.4, 0.2, 0.3]], frequency, length, time, 0.001, 1.0043);

/** Each layer is [seconds from the start, signal, loudest sample from 0 to 1]. */
export function layers(length, ...list) {
  const out = silence(length);
  for (const [at, signal, gain] of list) {
    const scale = gain / (peakOf(signal) || 1), start = samples(at);
    for (let i = 0; i < signal.length && start + i < out.length; i++) out[start + i] += signal[i] * scale;
  }
  return fade(out, 0, 0.02);
}

/** A stone room: eight combs and four all-passes, `wet` against the dry sound. */
export function room(x, { wet = 0.2, tail = 0.5, size = 0.75 } = {}) {
  const length = x.length + samples(tail), dry = new Float32Array(length), echo = new Float32Array(length);
  dry.set(x);
  for (const delay of [2102, 2183, 2013, 1920, 1724, 1831, 1604, 1507]) {
    const line = new Float32Array(delay);
    let damped = 0;
    for (let i = 0; i < length; i++) {
      const value = line[i % delay];
      damped = value * 0.55 + damped * 0.45;
      line[i % delay] = (dry[i - samples(0.012)] ?? 0) + damped * size;
      echo[i] += value;
    }
  }
  for (const delay of [225, 556, 441, 341]) {
    const line = new Float32Array(delay);
    for (let i = 0; i < length; i++) {
      const value = line[i % delay], input = echo[i];
      line[i % delay] = input + value * 0.5;
      echo[i] = value - input * 0.5;
    }
  }
  const scale = wet * peakOf(dry) / (peakOf(echo) || 1);
  return fade(dry.map((value, i) => value + echo[i] * scale), 0, tail * 0.7);
}

/** The loudest 50 ms in dB. Below 110 Hz hardly counts: small speakers do not play it. */
export function loudness(x) {
  const heard = high(x, 110), size = samples(0.05);
  let most = 0;
  for (let start = 0; start === 0 || start + size <= heard.length; start += samples(0.01)) {
    let sum = 0;
    for (let i = start; i < start + size; i++) sum += (heard[i] ?? 0) ** 2;
    most = Math.max(most, sum / size);
  }
  return 10 * Math.log10(most || 1e-12);
}
/** Brings a sound to a loudness. What would pass the ceiling is rounded off. */
export function master(x, target, ceiling = 0.84) {
  const scale = 10 ** ((target - loudness(x)) / 20), knee = ceiling * 0.7;
  return x.map((value) => {
    const size = Math.abs(value * scale);
    return Math.sign(value) * (size < knee ? size : knee + (ceiling - knee) * Math.tanh((size - knee) / (ceiling - knee)));
  });
}

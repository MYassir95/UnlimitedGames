import path from 'node:path';
import { parseArgs } from 'node:util';
import { classes } from './ember.mjs';
import { homeMoments, runMoments } from './interface.mjs';

export const skillSlots = ['skill1', 'skill2', 'ultimate'];
const before = ['title', ...homeMoments, 'preparation'];
export const moments = [...before, 'start', 'tree', 'combat', 'guardian', ...runMoments,
  ...skillSlots.flatMap((slot) => [slot + '-cast', slot, slot + '-end'])];

export function options([command, ...args]) {
  const shot = command === 'shot';
  const string = { type: 'string' };
  const { values, positionals } = parseArgs({
    args, allowPositionals: shot,
    options: {
      software: { type: 'boolean' },
      ...shot && {
        campaign: { type: 'boolean' }, game: string, class: string, seed: string, floor: string, quality: string, size: string,
        camera: string, frames: string, out: string, moment: { type: 'string', multiple: true },
      },
    },
  });
  const software = Boolean(values.software);
  if (!shot) return { software, size: { width: 512, height: 320 } };
  const game = values.game ?? 'ember-vault';
  const requested = [...positionals, ...values.moment || []].flatMap((value) => value.split(','));
  if (!requested.length) requested.push('start');
  const unknown = requested.find((moment) => !moments.includes(moment));
  if (unknown !== undefined) throw new Error(`Unknown moment "${unknown}". Choose ${moments.join(', ')}.`);
  const selected = moments.filter((moment) => requested.includes(moment));
  const classId = values.class ?? 'warden';
  if (!classes.includes(classId)) throw new Error(`--class must be ${classes.join(', ')}`);
  const floor = Number(values.floor ?? 1);
  if (![1, 2, 3].includes(floor)) throw new Error('--floor must be 1, 2 or 3');
  const quality = (values.quality ?? 'high').toLowerCase();
  if (!['low', 'high'].includes(quality)) throw new Error('--quality must be high or low');
  const seed = values.seed, campaign = Boolean(values.campaign);
  if (seed !== undefined && !seed.trim()) throw new Error('--seed cannot be empty');
  if ((campaign || seed || floor > 1 || values.camera) && selected.every((m) => before.includes(m))) {
    throw new Error(`Campaign, seed, floor and camera require a run moment (${moments.filter((m) => !before.includes(m)).join(', ')}).`);
  }
  if (game !== 'ember-vault' && (selected.some((m) => m !== 'start') ||
      values.class || values.quality || values.floor || values.camera || seed || campaign)) {
    throw new Error('Other games support start, --size, --frames, --software and --out.');
  }
  const [width, height] = /^(\d+)x(\d+)$/i.exec(values.size ?? '1280x720')?.slice(1).map(Number) || [];
  if (!(width > 0 && height > 0 && width <= 4096 && height <= 4096)) throw new Error('--size expects WIDTHxHEIGHT up to 4096x4096');
  const camera = values.camera?.split(',').map(Number);
  if (camera && (camera.length !== 3 || !camera.every(Number.isFinite) || Math.abs(camera[0]) > 180 ||
      Math.abs(camera[1]) > 25 || !Number.isInteger(camera[2]) || Math.abs(camera[2]) > 6)) {
    throw new Error('--camera expects yaw,tilt,zoom (±180 degrees, ±25 degrees, ±6 wheel steps)');
  }
  const frames = Number(values.frames ?? 0);
  if (!Number.isInteger(frames) || frames < 0 || frames > 600) throw new Error('--frames expects a count from 0 to 600');
  const out = path.resolve(values.out ?? `_browser/shots/${Date.now()}`);
  if (selected.length > 1 && /\.png$/i.test(out)) throw new Error('Give --out a directory for multiple moments.');
  return { software, size: { width, height }, game, classId, seed, campaign, floor, quality, camera, frames, out, moments: selected };
}

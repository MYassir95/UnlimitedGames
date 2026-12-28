import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { checkpoint, continueRun, prepare, quality, startRun, title, tree } from './ember.mjs';
import { skillSlots } from './options.mjs';
import { installFixtures } from './fixtures.mjs';
import { homeMoments, shootHome, shootRun } from './interface.mjs';

// Screens with nothing happening in them are taken at rest: no entrance half done, no camera on its way.
const atRest = ['title', ...homeMoments, 'preparation', 'tree', 'lesson', 'pause', 'shrine', 'offer', 'trader', 'death', 'victory'];

function frameTimes(count) {
  return new Promise((resolve) => {
    const intervals = [];
    let last;
    function frame(time) {
      if (last !== undefined) intervals.push(Number((time - last).toFixed(2)));
      last = time;
      if (intervals.length === count) resolve(intervals);
      else requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  });
}

export async function capture(page, config, moment) {
  await page.canvas();
  const motion = (value) => page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value }] });
  if (atRest.includes(moment)) {
    await motion('reduce');
    await page.evaluate(async () => {
      const entrances = document.getAnimations().filter((a) => Number.isFinite(a.effect.getTiming().iterations));
      await Promise.allSettled(entrances.map((a) => a.finished));
      for (let n = 0; n < 3; n++) await new Promise(requestAnimationFrame);
    });
  }
  const { out, game, classId, quality, frames } = config;
  const stem = game === 'ember-vault' ? `${classId}-${quality}-${moment}` : game;
  const file = /\.png$/i.test(out) ? out : path.join(out, `${stem}.png`);
  await page.screenshot(file);
  if (frames) {
    const intervals = await page.evaluate(frameTimes, frames);
    const timings = file.replace(/\.png$/i, '.frames.json');
    await writeFile(timings, JSON.stringify({ moment, frameTimesMs: intervals }, null, 2) + '\n');
    console.log(timings);
  }
  await motion('');
}

// Match the game's right drag (0.008 radians/pixel) and wheel, at any viewport size.
async function camera(page, { camera, size }) {
  if (!camera) return;
  const [yaw, tilt, zoom] = camera;
  const x = Math.round(size.width / 2), y = Math.round(size.height / 2);
  const pixels = (degrees) => Math.round(degrees * Math.PI / (180 * 0.008));
  await page.mouse('mouseMoved', 'none', 0, x, y);
  await page.mouse('mousePressed', 'right', 2, x, y);
  await page.mouse('mouseMoved', 'right', 2, x + pixels(yaw), y - pixels(tilt));
  await page.mouse('mouseReleased', 'right', 0, x + pixels(yaw), y - pixels(tilt));
  for (let n = 0; n < Math.abs(zoom); n++) {
    await page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY: -100 * Math.sign(zoom) });
  }
}

// vaultTest has no teleport. Stage only the temporary profile's player position, then
// use the game's usual restore, combat and renderer. Smoke never writes a checkpoint.
export function stageEncounter(saved, moment) {
  const run = structuredClone(saved);
  const { player, zone } = run.data;
  const distance = (e) => Math.hypot(e.x - player.x, e.z - player.z);
  const target = moment === 'guardian' ? zone.boss
    : zone.enemies.filter((e) => e.hp > 0).sort((a, b) => distance(a) - distance(b))[0];
  if (!target) throw new Error(`No ${moment} target in the starting checkpoint`);
  player.x = target.x;
  player.z = target.z - (moment === 'guardian' ? 5 : 1.6);
  return run;
}

/** The game tells a new player things once. Pictures leave them out, except the one of a lesson. */
async function restore(page, url, staged, config, { hints = false } = {}) {
  await page.open(new URL(url).origin);
  await page.evaluate((run, told) => {
    const key = 'unlimitedgames:ember-vault';
    const save = JSON.parse(localStorage.getItem(key));
    save.slots['roguelike:run'] = run;
    save.slots.preferences = { ...save.slots.preferences, hints: told };
    localStorage.setItem(key, JSON.stringify(save));
  }, staged, hints);
  await page.open(url);
  await continueRun(page);
  await camera(page, config);
}

async function encounter(page, url, saved, moment, config) {
  await restore(page, url, stageEncounter(saved, moment), config);
  if (moment === 'combat') await page.mouse('mousePressed', 'left', 1);
  await page.wait(moment === 'guardian' ? 'guardian arena to seal' : 'first combat damage', async () => {
    const { data } = await page.evaluate(checkpoint);
    return moment === 'guardian' ? data.zone.arenaLocked
      : data.player.hp < saved.data.player.hp || data.zone.enemies.some((e) => e.hp < e.maxHp);
  });
  await capture(page, config, moment);
  if (moment === 'combat') await page.mouse('mouseReleased', 'left', 0);
}

// Seconds after release. Include the impact, even for effects that leave the ground immediately.
const phases = {
  warden: [[0.08, 0.18], [0.03, 0.24], [1.32, 5.85]],
  arcanist: [[0.2, 0.62], [0.85, 1.86], [1.4, 3.08]],
  ranger: [[0.11, 0.3], [0.25, 0.6], [1.9, 4.08]],
};

async function skillShots(page, url, saved, config) {
  if (!config.moments.some((m) => skillSlots.includes(m.split('-')[0]))) return;
  // Keep the normal draw loop but freeze its timestamp. Only vaultTest.advance moves the fight,
  // so even a slow software renderer catches the same step. Limited to this temporary profile.
  await page.send('Page.addScriptToEvaluateOnNewDocument', { source: `
    const frame = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (draw) => frame(() => draw(0));
  ` });
  for (const [index, slot] of skillSlots.entries()) {
    const moments = config.moments.filter((m) => m.split('-')[0] === slot);
    if (!moments.length) continue;
    const staged = stageEncounter(saved, 'guardian');
    const { player, zone } = staged.data;
    player.focus = 100;
    zone.arenaLocked = true;
    zone.boss.timer = 0.45;
    player.z = zone.boss.z - (config.classId === 'warden' ? 3 : 4.5);
    for (const [i, enemy] of zone.enemies.slice(0, 2).entries()) {
      Object.assign(enemy, { x: player.x + (i ? 1 : -1), z: player.z + 1.5 + i, timer: 0.5 });
    }
    await restore(page, url, staged, config);
    const cast = await page.evaluate((skill, cursor) => {
      window.vaultTest.advance(1 / 60, { skill, cursor });
      return window.vaultTest.snapshot().hero.casting;
    }, slot, { x: zone.boss.x, z: zone.boss.z });
    if (!cast) throw new Error(`Could not cast ${slot}`);
    const [middle, end] = phases[config.classId][index];
    for (const moment of moments) {
      const offset = moment.endsWith('-cast') ? -cast.duration * 0.36 : moment.endsWith('-end') ? end : middle;
      await page.evaluate((time) => {
        const test = window.vaultTest;
        for (let i = 0; i < 600 && test.snapshot().time < time - 0.001; i++) test.advance(1 / 60);
      }, 1 / 60 + cast.duration + offset);
      await capture(page, config, moment);
    }
  }
}

/** Skills and offers the game lacks are stood in for, in its own shapes. See fixtures.mjs. */
export function standIns(page) {
  return page.send('Page.addScriptToEvaluateOnNewDocument', { source: `if (location.pathname.endsWith('/ember-vault/')) (${installFixtures})();` });
}

export async function shootVault(page, url, config) {
  const { moments, classId, seed, floor } = config, before = ['title', ...homeMoments, 'preparation'];
  const hook = await title(page);
  if (!hook && (seed || floor > 1)) {
    throw new Error('Choosing --seed or a higher --floor requires window.vaultTest, unavailable here even with ?test.');
  }
  await quality(page, config.quality);
  if (moments.includes('title')) await capture(page, config, 'title');
  await shootHome(page, config, capture);
  if (moments.every((m) => m === 'title' || homeMoments.includes(m))) return;
  if (!hook || moments.includes('preparation')) await prepare(page, classId);
  if (moments.includes('preparation')) await capture(page, config, 'preparation');
  if (moments.every((m) => before.includes(m))) return;
  await startRun(page, hook, { classId, seed: seed ?? 'shot', floor });
  const saved = await page.evaluate(checkpoint);
  if (saved?.data.classId !== classId || saved.floor !== floor || seed && saved.seed !== seed) {
    throw new Error(`Unexpected starting checkpoint for ${classId} on floor ${floor}`);
  }
  console.log(`${classId}, seed ${saved.seed}, floor ${saved.floor}`);
  if (moments.includes('start') || moments.includes('tree')) await camera(page, config);
  if (moments.includes('start')) await capture(page, config, 'start');
  if (moments.includes('tree')) {
    await tree(page);
    await capture(page, config, 'tree');
  }
  for (const moment of ['combat', 'guardian']) {
    if (moments.includes(moment)) await encounter(page, url, saved, moment, config);
  }
  await shootRun(page, saved, config, { capture, restore: (staged, options) => restore(page, url, staged, config, options) });
  await skillShots(page, url, saved, config);
}

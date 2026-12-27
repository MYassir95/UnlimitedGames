import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { checkpoint, continueRun, prepare, quality, startRun, title, tree } from './ember.mjs';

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
  if (['title', 'preparation', 'tree'].includes(moment)) {
    await page.evaluate(async () => {
      const entrances = document.getAnimations().filter((a) => Number.isFinite(a.effect.getTiming().iterations));
      await Promise.allSettled(entrances.map((a) => a.finished));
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

async function encounter(page, url, saved, moment, config) {
  const staged = stageEncounter(saved, moment);
  await page.open(new URL(url).origin);
  await page.evaluate((run) => {
    const key = 'unlimitedgames:ember-vault';
    const save = JSON.parse(localStorage.getItem(key));
    save.slots['roguelike:run'] = run;
    localStorage.setItem(key, JSON.stringify(save));
  }, staged);
  await page.open(url);
  await continueRun(page);
  await camera(page, config);
  if (moment === 'combat') await page.mouse('mousePressed', 'left', 1);
  await page.wait(moment === 'guardian' ? 'guardian arena to seal' : 'first combat damage', async () => {
    const { data } = await page.evaluate(checkpoint);
    return moment === 'guardian' ? data.zone.arenaLocked
      : data.player.hp < saved.data.player.hp || data.zone.enemies.some((e) => e.hp < e.maxHp);
  });
  await capture(page, config, moment);
  if (moment === 'combat') await page.mouse('mouseReleased', 'left', 0);
}

export async function shootVault(page, url, config) {
  const { moments, classId, seed, floor } = config;
  const hook = await title(page);
  if (!hook && (seed || floor > 1)) {
    throw new Error('Choosing --seed or a higher --floor requires window.vaultTest, unavailable here even with ?test.');
  }
  await quality(page, config.quality);
  if (moments.includes('title')) await capture(page, config, 'title');
  if (moments.every((m) => m === 'title')) return;
  if (!hook || moments.includes('preparation')) await prepare(page, classId);
  if (moments.includes('preparation')) await capture(page, config, 'preparation');
  if (moments.every((m) => ['title', 'preparation'].includes(m))) return;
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
}

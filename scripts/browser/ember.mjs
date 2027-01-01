export const classes = ['warden', 'arcanist', 'ranger'];

// Keep the interface-dependent steps here. Match the names Chrome exposes to assistive technology.
const enter = /\b(enter|new (game|run)|play)\b/i;
const resume = /\b(continue|resume)\b/i;
const start = /\b(start|begin|descend)\b/i;
const passives = /\b(passives?|skill tree)\b/i;
const settings = /\bsettings\b/i;
const close = /\b(close|back|return)\b/i;
const selected = (button) => button?.properties.some(({ name, value }) =>
  ['pressed', 'checked', 'selected', 'disabled'].includes(name) && String(value.value) === 'true');

export async function title(page, continuing = false) {
  await page.button(continuing ? resume : enter);
  await page.wait('the title and vaultTest.ready', () => page.evaluate(() => !window.vaultTest || window.vaultTest.ready));
  return page.evaluate(() => Boolean(window.vaultTest));
}

/** Quality lives in the settings, which the title and the pause menu both open and which lead back to either. */
export async function quality(page, value) {
  const name = new RegExp(`\\b${value} quality\\b`, 'i');
  await page.click(settings);
  if (!selected(await page.button(name))) await page.click(name);
  await page.wait(`${value} quality to be selected`, async () => selected(await page.control(name)));
  await page.click(close);
  await page.button(settings);
}

export async function prepare(page, classId) {
  await page.click(enter);
  await page.click(/prepare the next descent/i);
  const name = new RegExp(`\\b${classId}\\b`, 'i');
  if (!selected(await page.button(name))) await page.click(name);
  await page.button(start);
}

export async function startRun(page, hook, options) {
  if (hook) await page.evaluate((config) => window.vaultTest.start(config), options);
  else await page.click(start);
  await page.button(passives);
  if (await page.control(/got it|dismiss hint/i)) await page.click(/got it|dismiss hint/i);
}

export async function continueRun(page) {
  await title(page, true);
  await page.click(resume);
  await page.button(passives);
}

export async function tree(page) {
  await page.click(passives);
  await page.button(close);
}

async function checkReturn(page) {
  const before = await page.evaluate(() => {
    window.dispatchEvent(new Event('blur'));
    window.dispatchEvent(new Event('blur'));
    window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }));
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    return window.vaultTest.snapshot().time;
  });
  await page.button(resume);
  if (await page.evaluate(() => window.vaultTest.snapshot().time) !== before) throw new Error('Fight advanced while paused');
  await page.click(resume);
  await page.wait('simulation after cached return', () => page.evaluate((time) => window.vaultTest.snapshot().time > time, before));
}

async function menus(page, high) {
  await page.press('Escape');
  await page.button(resume);
  if (high) await quality(page, 'high');
  await page.click(resume);
  await page.wait('menu to close', async () => !await page.control(resume));
  await tree(page);
  await page.click(close);
  await page.wait('passive tree to close', async () => !await page.control(close));
}

/** Gives the run up from the title, which asks twice, and goes on to the next one. */
async function abandon(page) {
  await page.open();
  await title(page, true);
  await page.click(/^abandon descent/i);
  if ((await page.evaluate(checkpoint)).status !== 'active') throw new Error('One press must not abandon a run');
  await page.click(/abandon it for good/i);
  await page.click(/return to sanctuary/i);
  await page.click(/prepare the next descent/i);
  await page.button(start);
  if ((await page.evaluate(checkpoint)).status === 'active') throw new Error('The abandoned run is still active');
}

export function checkpoint() {
  const save = JSON.parse(localStorage.getItem('unlimitedgames:ember-vault'));
  return save?.slots['roguelike:run'];
}

/** The game tells a new player things once. Pictures leave them out, except the one of a lesson. */
export async function restoreCheckpoint(page, url, staged, { hints = false } = {}) {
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
}

async function inspect(page, hook, classId) {
  const saved = await page.evaluate(checkpoint);
  if (saved?.status !== 'active' || saved.data.classId !== classId) {
    throw new Error(`Expected an active ${classId} checkpoint, got ${saved?.status} ${saved?.data?.classId}`);
  }
  if (hook) {
    const snapshot = await page.evaluate(() => window.vaultTest.snapshot());
    if (!snapshot.hero || snapshot.hero.hp <= 0 || (snapshot.hero.classId && snapshot.hero.classId !== classId)) {
      throw new Error(`Expected a live ${classId} on ${snapshot.screen}: ${JSON.stringify(snapshot.hero)}`);
    }
    return { ...saved, hero: snapshot.hero };
  }
  return { ...saved, hero: saved.data.player };
}

async function exercise(page, hook, classId) {
  const initial = await inspect(page, hook, classId);
  const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  await page.key('KeyW', true);
  await page.mouse('mousePressed', 'left', 1);
  if (hook) await page.wait('basic attack', () => page.evaluate(() => window.vaultTest.snapshot().hero.attack.cooldown > 0));
  // Two distinct moving checkpoints exercise a few seconds of actual simulation, even on a slow GPU.
  const moved = (previous) => page.wait(`${classId} movement to be saved`, async () => {
    const { data } = await page.evaluate(checkpoint);
    return distance(data.player, previous) > 0.1 && data.player;
  });
  const first = await moved(initial.data.player);
  if (hook && !(distance(initial.hero, (await inspect(page, hook, classId)).hero) > 0.1)) {
    throw new Error(`${classId} did not move`);
  }
  await page.key('KeyW', false);
  // Roll back along the ground we just covered, regardless of the generated room shape.
  await page.key('KeyS', true);
  await page.press('Space');
  await page.wait('dodge cooldown', () => page.evaluate(() => window.vaultTest
    ? window.vaultTest.snapshot().hero.dodge.cooldown > 0
    : Boolean(document.querySelector('#dodge.waiting'))));
  await moved(first);
  await page.mouse('mouseReleased', 'left', 0);
  await page.key('KeyS', false);
  const after = await inspect(page, hook, classId);
  await page.canvas();
  return after;
}

const expedition = /^expedition$/i;
const disabled = (button) => button.properties.some(({ name, value }) => name === 'disabled' && value.value === true);

// Stage the cleared final arena and one earned relic in the temporary profile. The portal, unlock and next run use real controls.
async function checkExpedition(page, url, classId) {
  const { floorSpots } = await import('./interface.mjs');
  await startRun(page, true, { classId, floor: 3 });
  const saved = await page.evaluate(checkpoint);
  if (saved.floor !== 3 || saved.maxFloors !== 3 || saved.data.mode !== 'campaign') throw new Error('Expected the final campaign floor');
  const spots = await page.evaluate(floorSpots, saved);
  await page.open(new URL(url).origin);
  await page.evaluate(() => {
    const key = 'unlimitedgames:ember-vault';
    const save = JSON.parse(localStorage.getItem(key));
    const { unlocks } = save.slots['roguelike:meta'];
    if (!unlocks.includes('relic:purse')) unlocks.push('relic:purse');
    localStorage.setItem(key, JSON.stringify(save));
  });
  await finishArena(page, url, saved, spots);
  await page.click(/return to sanctuary/i);
  await page.click(/^grave purse/i);
  if (!selected(await page.button(/^grave purse/i))) throw new Error('Grave Purse was not equipped');
  await page.click(/prepare the next descent/i);
  if (disabled(await page.button(expedition))) throw new Error('Campaign victory did not unlock Expedition');
  await page.click(expedition);
  await page.wait('Expedition selection', async () => selected(await page.control(expedition)));
  if (!disabled(await page.button(/^depth 2 /i))) throw new Error('Depth 2 should start locked');
  await startRun(page, false);
  const run = await page.evaluate(checkpoint);
  if (run.data.depth !== 1) throw new Error('Expected depth 1');
  if (run.data.relic !== 'relic:purse') throw new Error('Sanctuary relic did not carry into the expedition');
  if (run.status !== 'active' || run.floor !== 1 || run.data.mode !== 'expedition') throw new Error('Expected a new Expedition checkpoint');
  await startRun(page, true, { classId, floor: 3 });
  const final = await page.evaluate(checkpoint);
  await finishArena(page, url, final, await page.evaluate(floorSpots, final));
  if (!await page.evaluate(() => document.querySelector('#overlay').textContent.includes('Depth 2 unlocked'))) {
    throw new Error('Missing first-clear notice');
  }
  await page.click(/return to sanctuary/i);
  await page.click(/prepare the next descent/i);
  await page.click(/^depth 2 /i);
  await startRun(page, false);
  if ((await page.evaluate(checkpoint)).data.depth !== 2) throw new Error('Depth choice was not saved');
}

async function finishArena(page, url, saved, spots) {
  const { stageInterface } = await import('./interface.mjs');
  await restoreCheckpoint(page, url, stageInterface(saved, 'victory', spots));
  await page.button(/leave the vault/i);
  await page.wait('guardian victory', async () => {
    if (await page.evaluate(() => document.querySelector('#overlay').dataset.screen === 'victory')) return true;
    await page.press('KeyG');
    return false;
  });
  // The outcome appears before the portal transition accepts a new descent.
  await page.wait('final portal to reopen', () => page.evaluate(() => !document.querySelector('.cinema-veil.shut')));
}

export async function smokeVault(page, url) {
  for (const [index, classId] of classes.entries()) {
    if (index) {
      // Let pagehide finish its checkpoint before clearing this temporary profile's progress.
      await page.open(new URL(url).origin);
      await page.evaluate(() => localStorage.clear());
      await page.open(url);
    }
    const hook = await title(page);
    const report = (step) => console.log(`  ${classId} ${step} (${(performance.now() / 1000).toFixed(1)}s)`);
    report(`via ${hook ? 'vaultTest' : 'controls'}`);
    await quality(page, 'low');
    await prepare(page, classId);
    if (!index) {
      report('returning to Sanctuary and visiting the permanent tree');
      await page.click(/^sanctuary$/i);
      await page.click(/permanent tree/i);
      await page.click(/^close$/i);
      await page.click(/prepare the next descent/i);
    }
    if (!index && !disabled(await page.button(expedition))) throw new Error('Expedition should start locked');
    await startRun(page, hook, { classId, seed: 'smoke', floor: 1 });
    report('moving, attacking and dodging');
    const run = await exercise(page, hook, classId);
    if (run.maxFloors !== 3 || run.data.mode !== 'campaign') throw new Error('A fresh campaign must span three floors');
    if (hook && !index) await checkReturn(page);
    report('menu and passive tree');
    await menus(page, index === classes.length - 1);
    if (index === classes.length - 1) await page.canvas();
    report('reloading and continuing');
    await page.open();
    await continueRun(page);
    const restored = await inspect(page, hook, classId);
    if (restored.seed !== run.seed || restored.floor !== run.floor) throw new Error(`Wrong ${classId} run after reload`);
    if (Math.hypot(restored.hero.x - run.hero.x, restored.hero.z - run.hero.z) > 1.5) {
      throw new Error(`Wrong ${classId} position after reload`);
    }
    await page.canvas();
    // Exercise the extra floor loads on Low. The last class still checks High through reload.
    if (!index) {
      if (hook) {
        report('falling and retrying the campaign checkpoint');
        const { stageInterface } = await import('./interface.mjs');
        const fallen = stageInterface(restored, 'death');
        const pack = fallen.data.recovery.player;
        pack.items = ['cinder', 'gallows'];
        pack.equipment = { weapon: 'cinder' };
        await restoreCheckpoint(page, url, fallen);
        await page.evaluate(() => window.vaultTest.advance(12));
        await page.click(/^retry checkpoint$/i);
        await page.button(passives);
        const retry = await inspect(page, hook, classId);
        if (retry.seed !== run.seed || retry.data.awaitingRetry || retry.hero.hp !== retry.hero.maxHp) {
          throw new Error('Campaign retry did not restore the hero');
        }
        report('equipping a spare weapon and saving the swap');
        await page.press('Escape');
        await page.click(/^equipment$/i);
        await page.click(/^equip gallows knife$/i);
        await page.button(/^equip cinder blade$/i);
        const equipped = await page.evaluate(checkpoint);
        if (equipped.data.player.equipment.weapon !== 'gallows') throw new Error('Equipment swap was not saved');
      }
      report('abandoning the run');
      await abandon(page);
      if (hook) {
        report('winning the campaign and starting an expedition');
        await checkExpedition(page, url, classId);
      }
    }
  }
}

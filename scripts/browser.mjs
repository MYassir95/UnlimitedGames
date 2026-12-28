import { once } from 'node:events';
import { mkdir, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findChrome, withChrome } from './browser/chrome.mjs';
import { smokeVault } from './browser/ember.mjs';
import { acquireGameLock, gameLock } from './browser/lock.mjs';
import { options } from './browser/options.mjs';
import { createPage } from './browser/page.mjs';
import { capture, shootVault, standIns } from './browser/shot.mjs';
import { createServer } from './play.mjs';
import { listGames } from './site.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const failures = path.join(root, '_browser', 'failures');

async function visit(page, name, url, config) {
  if (name === 'ember-vault' && config.game) await standIns(page);
  await page.open(url);
  if (name === 'ember-vault') return config.game ? shootVault(page, url, config) : smokeVault(page, url);
  // These examples only start drawing once the player starts the game.
  if (name === 'rhythm-example') await page.click(/\bstart game\b/i);
  if (name === 'roguelike-example') await page.click(/\bnew seeded run\b/i);
  if (config.game) await capture(page, config, 'start');
  else await page.canvas();
}

async function run(signal) {
  if (Number(process.versions.node.split('.')[0]) < 22 || typeof WebSocket === 'undefined') {
    throw new Error('Browser checks need Node.js 22 or newer for built-in WebSocket.');
  }
  const config = options(process.argv.slice(2));
  const games = await listGames(root);
  const folders = await readdir(path.join(root, 'games'), { withFileTypes: true });
  for (const dir of folders) {
    if (dir.isDirectory() && !dir.name.startsWith('.') && !games.some(({ name }) => name === dir.name)) {
      throw new Error(`Missing games/${dir.name}/index.html`);
    }
  }
  if (!games.length) throw new Error('No playable games in games/');
  if (config.game !== undefined && !games.some(({ name }) => name === config.game)) {
    throw new Error(`Unknown game. Choose ${games.map(({ name }) => name).join(', ')}.`);
  }
  const executable = await findChrome();
  const release = await acquireGameLock(gameLock(root), signal);
  const server = createServer(root, games);
  try {
    // Keep local connections alive across the actions between successive reloads.
    server.keepAliveTimeout = 60_000;
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const base = `http://127.0.0.1:${server.address().port}`;
    await withChrome(executable, config.software, signal, async (client, session) => {
      const page = await createPage(client, session, config.size, signal);
      for (const { name } of games) {
        if (config.game && config.game !== name) continue;
        const url = `${base}/games/${encodeURIComponent(name)}/${name === 'ember-vault' ? '?test' : ''}`;
        const before = performance.now();
        console.log(`Checking ${url}`);
        try {
          await visit(page, name, url, config);
          page.check();
          console.log(`PASS ${name} (${((performance.now() - before) / 1000).toFixed(1)}s)`);
        } catch (error) {
          signal.throwIfAborted();
          const report = `FAIL ${name}: ${error.message}`;
          await mkdir(failures, { recursive: true });
          await writeFile(path.join(failures, `${name}.txt`), `${report}\n${error.stack}\n`);
          await page.screenshot(path.join(failures, `${name}.png`)).catch((e) => console.error(e.message));
          throw new Error(report);
        }
      }
    });
  } finally {
    server.close();
    server.closeAllConnections();
    await release();
  }
}

const controller = new AbortController();
for (const name of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(name, () => controller.abort(new Error(`Interrupted by ${name}`)));
}
run(controller.signal).catch((error) => {
  console.error(controller.signal.reason?.message ?? error.message);
  process.exitCode = controller.signal.aborted ? 130 : 1;
});

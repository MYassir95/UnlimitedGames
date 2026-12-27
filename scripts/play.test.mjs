import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { access, cp, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createServer } from './play.mjs';
import { listGames, renderIndex } from './site.mjs';

async function fixture(t) {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'unlimitedgames-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const root = path.join(directory, 'repo');
  await mkdir(path.join(root, 'games'), { recursive: true });
  execFileSync('git', ['init', '--quiet', root]);
  execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', 'commit', '--allow-empty', '--quiet', '-m', 'initial'], { cwd: root });
  return { root, directory };
}

async function addGame(root, name) {
  await mkdir(path.join(root, 'games', name), { recursive: true });
  await writeFile(path.join(root, 'games', name, 'index.html'), '<script type="module" src="../../template/src/demo.js"></script>');
}

test('discovers only playable games and orders by Git recency, with new-game fallback', async (t) => {
  const { root } = await fixture(t);
  assert.deepEqual(await listGames(root), []);
  await addGame(root, 'old-game');
  await mkdir(path.join(root, 'games', 'not-playable'));
  await writeFile(path.join(root, 'games', 'README.md'), 'Guide');
  const commit = (date) => {
    execFileSync('git', ['add', '.'], { cwd: root });
    execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', 'commit', '--quiet', '-m', 'fixture'], {
      cwd: root,
      env: { ...process.env, GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date },
    });
  };
  commit('2020-01-01T00:00:00Z');
  await addGame(root, 'recent-game');
  commit('2021-01-01T00:00:00Z');
  assert.deepEqual((await listGames(root)).map(({ name }) => name), ['recent-game', 'old-game']);
  await addGame(root, 'new-game');
  assert.deepEqual((await listGames(root)).map(({ name }) => name), ['new-game', 'recent-game', 'old-game']);
});

test('index uses escaped names and relative links under a Pages repository prefix', () => {
  const html = renderIndex([{ name: 'a & <b>' }, { name: 'second' }]);
  assert.match(html, /a &amp; &lt;b&gt;/);
  assert.match(html, /href="\.\/games\/a%20%26%20%3Cb%3E\/"/);
  assert.equal(new URL('./games/second/', 'https://example.com/UnlimitedGames/').pathname, '/UnlimitedGames/games/second/');
  assert.match(renderIndex([{ name: 'second' }], './'), /href="\.\/second\/"/);
  assert.match(renderIndex([]), /No games available yet/);
});

test('Pages build includes games and shared sources, generates relative indexes and clears stale output', async (t) => {
  const { root } = await fixture(t);
  await addGame(root, 'demo');
  await mkdir(path.join(root, 'template', 'src'), { recursive: true });
  await writeFile(path.join(root, 'template', 'src', 'demo.js'), 'export const demo = true;');
  await mkdir(path.join(root, 'scripts'));
  for (const script of ['build-pages.mjs', 'site.mjs']) {
    await cp(new URL(script, import.meta.url), path.join(root, 'scripts', script));
  }
  await mkdir(path.join(root, '_site'));
  await writeFile(path.join(root, '_site', 'stale.html'), 'old output');
  execFileSync(process.execPath, [path.join(root, 'scripts', 'build-pages.mjs')], { cwd: root });
  assert.match(await readFile(path.join(root, '_site', 'index.html'), 'utf8'), /href="\.\/games\/demo\/"/);
  assert.match(await readFile(path.join(root, '_site', 'games', 'index.html'), 'utf8'), /href="\.\/demo\/"/);
  await access(path.join(root, '_site', 'games', 'demo', 'index.html'));
  await access(path.join(root, '_site', 'template', 'src', 'demo.js'));
  await assert.rejects(access(path.join(root, '_site', 'stale.html')), { code: 'ENOENT' });

  const page = path.join('games', 'demo', 'index.html');
  await writeFile(path.join(root, page), '<meta name="game-version" content="dev">');
  const build = (env) => execFileSync(process.execPath, [path.join(root, 'scripts', 'build-pages.mjs')], { cwd: root, env: { ...process.env, ...env } });
  build({ GAME_VERSIONS: '{"demo":"v0.2.0"}' });
  assert.equal(await readFile(path.join(root, '_site', page), 'utf8'), '<meta name="game-version" content="v0.2.0">');
  build({ GAME_VERSIONS: '' });
  assert.equal(await readFile(path.join(root, '_site', page), 'utf8'), '<meta name="game-version" content="dev">');
});

test('serves games, shared ES modules and JSON; rejects private and invalid paths', async (t) => {
  const { root, directory } = await fixture(t);
  await addGame(root, 'demo');
  await mkdir(path.join(root, 'template', 'src'), { recursive: true });
  await writeFile(path.join(root, 'template', 'src', 'demo.js'), 'export const demo = true;');
  await writeFile(path.join(root, 'games', 'demo', 'chart.json'), '{"notes":[]}');
  await mkdir(path.join(directory, 'private'));
  await writeFile(path.join(directory, 'private', 'secret.txt'), 'private');
  // Directory links: on Windows these are junctions, which need no administrator rights.
  await symlink(path.join(directory, 'private'), path.join(root, 'outside'), 'junction');
  await symlink(path.join(root, '.git'), path.join(root, 'hidden'), 'junction');
  const server = createServer(root, [{ name: 'demo' }]);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
    server.closeAllConnections();
  }));
  const base = `http://127.0.0.1:${server.address().port}`;
  const index = await fetch(base);
  assert.equal(index.status, 200);
  assert.match(await index.text(), /href="\.\/games\/demo\/"/);
  assert.match(await (await fetch(`${base}/games/`)).text(), /href="\.\/demo\/"/);
  const game = await fetch(`${base}/games/demo/`);
  assert.equal(game.status, 200);
  assert.match(game.headers.get('content-type'), /text\/html/);
  assert.match(await game.text(), /type="module"/);
  const module = await fetch(`${base}/template/src/demo.js`);
  assert.match(module.headers.get('content-type'), /text\/javascript/);
  assert.equal(await module.text(), 'export const demo = true;');
  assert.match((await fetch(`${base}/games/demo/chart.json`)).headers.get('content-type'), /application\/json/);
  const head = await fetch(`${base}/template/src/demo.js`, { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(await head.text(), '');
  assert.equal((await fetch(`${base}/games/demo`, { redirect: 'manual' })).headers.get('location'), '/games/demo/');
  for (const url of ['/.git/config', '/%2e%2e%2fprivate/secret.txt', '/outside/secret.txt', '/hidden/config']) {
    assert.equal((await fetch(`${base}${url}`)).status, 403, url);
  }
  assert.equal((await fetch(`${base}/missing.js`)).status, 404);
  assert.equal((await fetch(`${base}/%zz`)).status, 400);
  assert.equal((await fetch(base, { method: 'POST' })).status, 405);
});

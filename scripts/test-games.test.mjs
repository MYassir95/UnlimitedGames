import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { testGames } from './test-games.mjs';

test('runs the tests of every game at any depth, and fails when one fails or none exist', async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'unlimitedgames-tests-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  t.mock.method(console, 'log', () => {});
  const { mock: errors } = t.mock.method(console, 'error', () => {});
  // Without this, Node treats the inner run as part of this one and skips its files.
  const { NODE_TEST_CONTEXT, ...env } = process.env;
  const run = () => testGames(root, { stdio: 'ignore', env });
  const add = async (file, passes) => {
    await mkdir(path.dirname(path.join(root, file)), { recursive: true });
    await writeFile(path.join(root, file), `import test from 'node:test'; test('x', () => { if (!${passes}) throw new Error(); });`);
  };

  await mkdir(path.join(root, 'games', 'untested'), { recursive: true });
  assert.equal(run(), 1);
  assert.match(errors.calls[0].arguments[0], /No game test files found/);

  await add('games/first/rules.test.mjs', true);
  assert.equal(run(), 0);
  // A game copied from template/ keeps its tests here, with this extension.
  await writeFile(path.join(root, 'package.json'), '{"type":"module"}');
  await add('games/copied/test/core.test.js', false);
  assert.equal(run(), 1);
});

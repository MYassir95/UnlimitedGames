import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { access, mkdir, mkdtemp, readdir, rm, rmdir, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { acquireGameLock, gameLock } from './browser/lock.mjs';

async function fixture(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'unlimitedgames-lock-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  execFileSync('git', ['init', '--quiet', root]);
  const dir = gameLock(root);
  assert.equal(dir, path.join(root, '.git', 'ember-vault-running'));
  return dir;
}

test('waits for a manual or live lock and leaves it alone when interrupted', async (t) => {
  const dir = await fixture(t);
  const controller = new AbortController();
  const waiting = async () => {
    const cancel = new AbortController();
    const log = t.mock.method(console, 'log', () => cancel.abort());
    await assert.rejects(acquireGameLock(dir, cancel.signal), { name: 'AbortError' });
    assert.match(log.mock.calls[0].arguments[0], /Waiting/);
    log.mock.restore();
  };
  await mkdir(dir);
  await waiting();
  assert.deepEqual(await readdir(dir), []);
  await rmdir(dir);
  const release = await acquireGameLock(dir, controller.signal);
  await waiting();
  await release();
  await assert.rejects(access(dir), { code: 'ENOENT' });
});

test('reclaims a dead process marker and never releases a replacement lock', async (t) => {
  const dir = await fixture(t);
  const dead = execFileSync(process.execPath, ['-p', 'process.pid'], { encoding: 'utf8' }).trim();
  await mkdir(dir);
  await writeFile(path.join(dir, `owner-${dead}-${randomUUID()}`), '');
  const { signal } = new AbortController();
  const release = await acquireGameLock(dir, signal);
  assert.match((await readdir(dir))[0], new RegExp(`^owner-${process.pid}-`));
  await release();
  const next = await acquireGameLock(dir, signal);
  const owners = await readdir(dir);
  await release();
  assert.deepEqual(await readdir(dir), owners);
  await next();
});

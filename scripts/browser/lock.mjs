import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdir, readdir, rmdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

export function gameLock(root) {
  const common = execFileSync('git', ['rev-parse', '--git-common-dir'], { cwd: root, encoding: 'utf8' });
  return path.resolve(root, common.trim(), 'ember-vault-running');
}

// Only the process that unlinks this particular owner's marker can remove the directory.
// In particular, two waiters can't both clear a stale lock, even if a new game starts.
async function release(directory, marker) {
  try {
    await unlink(path.join(directory, marker));
    await rmdir(directory);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}

async function clearDeadOwner(directory) {
  let entries;
  try {
    entries = await readdir(directory);
  } catch (error) {
    if (error.code === 'ENOENT') return true;
    throw error;
  }
  // An empty directory may be a hand-taken lock or a writer between mkdir and writeFile.
  const owner = entries.length === 1 && /^owner-([1-9]\d*)-[a-f0-9-]{36}$/.exec(entries[0]);
  if (!owner) return false;
  try {
    process.kill(Number(owner[1]), 0);
  } catch (error) {
    if (error.code === 'ESRCH') {
      await release(directory, entries[0]);
      return true;
    }
  }
  return false;
}

export async function acquireGameLock(directory, signal) {
  const marker = `owner-${process.pid}-${randomUUID()}`;
  let waiting = false;
  for (;;) {
    signal.throwIfAborted();
    try {
      await mkdir(directory);
      break;
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
    }
    if (await clearDeadOwner(directory)) continue;
    if (!waiting) console.log(`Waiting for the other game session to finish (${directory})…`);
    waiting = true;
    await delay(500, undefined, { signal });
  }
  try {
    await writeFile(path.join(directory, marker), '', { flag: 'wx' });
  } catch (error) {
    await rmdir(directory);
    throw error;
  }
  return () => release(directory, marker);
}

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmod, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { planVersions, publishReleases } from './version.mjs';

// Stands in for GitHub: records each release and tags the remote, as `gh release create --target` does.
const fakeGh = `#!/usr/bin/env node
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const [, action, tag, ...rest] = process.argv.slice(2);
const file = process.env.FAKE_RELEASES;
const releases = JSON.parse(fs.readFileSync(file, 'utf8'));
if (action === 'view') process.exit(releases.some((release) => release.tag === tag) ? 0 : 1);
if (process.env.FAKE_FAIL || releases.some((release) => release.tag === tag)) process.exit(1);
const commit = rest[rest.indexOf('--target') + 1];
execFileSync('git', ['push', '--quiet', 'origin', commit + ':refs/tags/' + tag]);
fs.writeFileSync(file, JSON.stringify([...releases, { tag, commit, args: rest }]));
`;

async function fixture(t) {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'unlimitedgames-version-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const root = path.join(directory, 'repo');
  const git = (...args) => execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args], {
    cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
  }).trim();
  await mkdir(root);
  git('init', '--quiet', '-b', 'main');
  git('init', '--quiet', '--bare', '../remote.git');
  git('remote', 'add', 'origin', '../remote.git');
  const bin = path.join(directory, 'bin');
  await mkdir(bin);
  await writeFile(path.join(bin, 'gh'), fakeGh);
  await chmod(path.join(bin, 'gh'), 0o755);
  const log = path.join(directory, 'releases.json');
  await writeFile(log, '[]');
  const env = { ...process.env, PATH: `${bin}${path.delimiter}${process.env.PATH}`, FAKE_RELEASES: log };

  const repo = {
    git,
    async commit(files) {
      for (const [name, content] of Object.entries(files)) {
        await mkdir(path.dirname(path.join(root, name)), { recursive: true });
        await writeFile(path.join(root, name), content);
      }
      git('add', '.');
      git('commit', '--quiet', '-m', 'change');
      return git('rev-parse', 'HEAD');
    },
    plan: () => planVersions(root),
    publish(releases, options) {
      publishReleases(root, releases, git('rev-parse', 'HEAD'), { ...env, ...options });
      git('fetch', '--quiet', '--tags', 'origin');
    },
    release() {
      const plan = repo.plan();
      repo.publish(plan.releases);
      return plan.releases.map(({ tag }) => tag);
    },
    releases: async () => JSON.parse(await readFile(log, 'utf8')),
    setTags: (...tags) => tags.forEach((tag) => { git('tag', tag); git('push', '--quiet', 'origin', tag); }),
  };
  await repo.commit({
    'games/vault/version.json': '{ "major": 0 }',
    'games/vault/game.mjs': 'import { a } from "../../template/src/a/index.js";',
    'games/other/game.mjs': 'import "../../template/src/unused.js";',
    'template/src/a/index.js': 'export { a } from "./deep.js";',
    'template/src/a/deep.js': 'export const a = 1;',
    'template/src/unused.js': '',
  });
  return repo;
}

test('first release is v0.1.0, on the deployed commit, for opted-in games only', async (t) => {
  const repo = await fixture(t);
  assert.deepEqual(repo.plan().versions, { vault: 'v0.1.0' });
  assert.deepEqual(repo.release(), ['vault-v0.1.0']);
  const [release] = await repo.releases();
  assert.equal(release.commit, repo.git('rev-parse', 'HEAD'));
  assert.equal(repo.git('rev-parse', 'vault-v0.1.0^{commit}'), release.commit);
});

test('game changes and changes to template files it loads bump the minor number', async (t) => {
  const repo = await fixture(t);
  repo.release();
  await repo.commit({ 'games/vault/game.mjs': 'import "../../template/src/a/index.js"; // update' });
  assert.deepEqual(repo.release(), ['vault-v0.2.0']);
  await repo.commit({ 'template/src/a/deep.js': 'export const a = 2;' });
  assert.deepEqual(repo.release(), ['vault-v0.3.0']);
  assert.deepEqual((await repo.releases())[2].args.slice(-3), ['--generate-notes', '--notes-start-tag', 'vault-v0.2.0']);
});

test('no relevant change keeps the current version', async (t) => {
  const repo = await fixture(t);
  repo.release();
  const current = { versions: { vault: 'v0.1.0' }, releases: [] };
  assert.deepEqual(repo.plan(), current);
  await repo.commit({ 'README.md': 'docs' });
  assert.deepEqual(repo.plan(), current);
  await repo.commit({ 'template/src/unused.js': '// not loaded by vault' });
  assert.deepEqual(repo.plan(), current);
  await repo.commit({ 'games/other/game.mjs': '// other game' });
  assert.deepEqual(repo.plan(), current);
});

test('raising the main number jumps to vN.0.0, and lowering it is refused', async (t) => {
  const repo = await fixture(t);
  repo.setTags('vault-v0.7.0');
  await repo.commit({ 'games/vault/version.json': '{ "major": 1 }' });
  assert.deepEqual(repo.release(), ['vault-v1.0.0']);
  await repo.commit({ 'games/vault/new.mjs': '' });
  assert.deepEqual(repo.release(), ['vault-v1.1.0']);
  await repo.commit({ 'games/vault/version.json': '{ "major": 0 }' });
  assert.throws(() => repo.plan(), /vault-v1\.1\.0 is already released/);
});

test('versions compare numerically: v0.10.0 follows v0.9.0', async (t) => {
  const repo = await fixture(t);
  repo.setTags('vault-v0.2.0', 'vault-v0.9.0');
  await repo.commit({ 'games/vault/new.mjs': '1' });
  assert.deepEqual(repo.release(), ['vault-v0.10.0']);
  await repo.commit({ 'games/vault/new.mjs': '2' });
  assert.deepEqual(repo.release(), ['vault-v0.11.0']);
});

test('repeating a run or its release step creates nothing new', async (t) => {
  const repo = await fixture(t);
  const { releases } = repo.plan();
  repo.publish(releases);
  repo.publish(releases);
  assert.deepEqual(repo.plan(), { versions: { vault: 'v0.1.0' }, releases: [] });
  assert.equal((await repo.releases()).length, 1);
});

test('a failed release step can be retried, or picked up by the next run, without skipping a version', async (t) => {
  const repo = await fixture(t);
  const first = repo.plan().releases;
  assert.throws(() => repo.publish(first, { FAKE_FAIL: '1' }));
  await repo.commit({ 'README.md': 'unrelated' });
  assert.deepEqual(repo.release(), ['vault-v0.1.0']);

  // Retrying the first run now finds its version released from the later commit.
  repo.git('checkout', '--quiet', 'HEAD^');
  repo.publish(first);
  assert.deepEqual(repo.plan(), { versions: { vault: 'v0.1.0' }, releases: [] });
  assert.equal((await repo.releases()).length, 1);
});

test('a tag left without a release gets one, and a tag on unrelated history is an error', async (t) => {
  const repo = await fixture(t);
  const { releases } = repo.plan();
  repo.setTags('vault-v0.1.0');
  repo.publish(releases);
  assert.deepEqual((await repo.releases()).map(({ tag }) => tag), ['vault-v0.1.0']);
  repo.git('checkout', '--quiet', '--orphan', 'unrelated');
  await repo.commit({ 'games/vault/new.mjs': '' });
  assert.throws(() => repo.publish(releases), /already points at/);
});

test("release notes never start from another game's tag", async (t) => {
  const repo = await fixture(t);
  repo.release();
  await repo.commit({ 'games/other/version.json': '{ "major": 0 }' });
  assert.deepEqual(repo.release(), ['other-v0.1.0']);
  await repo.commit({ 'games/vault/new.mjs': '' });
  assert.deepEqual(repo.release(), ['vault-v0.2.0']);
  const notes = (await repo.releases()).map(({ args }) => args.slice(4));
  assert.deepEqual(notes, [
    ['--generate-notes'],
    ['--notes', 'First versioned release of other.'],
    ['--generate-notes', '--notes-start-tag', 'vault-v0.1.0'],
  ]);
});

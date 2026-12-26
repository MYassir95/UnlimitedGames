import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** Runs every *.test.js or *.test.mjs file at any depth in games/, and returns the exit code. */
export function testGames(root, { stdio = 'inherit', env = process.env } = {}) {
  const games = readdirSync(path.join(root, 'games'), { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
    .map(({ name }) => ({
      name,
      tests: readdirSync(path.join(root, 'games', name), { recursive: true })
        .filter((file) => /\.test\.m?js$/.test(file) && !file.split(path.sep).includes('node_modules'))
        .map((file) => path.join('games', name, file)).sort(),
    }));
  for (const { name, tests } of games) console.log(`${name}: ${tests.length || 'no'} test file${tests.length === 1 ? '' : 's'}`);
  const files = games.flatMap(({ tests }) => tests);
  if (!files.length) {
    console.error('No game test files found in games/. Expected files ending in .test.js or .test.mjs.');
    return 1;
  }
  const { status, error } = spawnSync(process.execPath, ['--test', ...files], { cwd: root, stdio, env });
  if (error) throw error;
  return status ?? 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = testGames(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'));
}

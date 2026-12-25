import { execFileSync } from 'node:child_process';
import { readdir, stat } from 'node:fs/promises';
import path from 'node:path';

export async function listGames(root) {
  const entries = await readdir(path.join(root, 'games'), { withFileTypes: true });
  const games = [];
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
    const directory = path.join(root, 'games', entry.name);
    let index;
    try {
      index = await stat(path.join(directory, 'index.html'));
    } catch (error) {
      if (error.code === 'ENOENT') continue;
      throw error;
    }
    if (!index.isFile()) continue;
    const timestamp = execFileSync('git', [
      'log', '-1', '--format=%ct', '--', `games/${entry.name}/`,
    ], { cwd: root, encoding: 'utf8' }).trim();
    games.push({
      name: entry.name,
      updated: timestamp ? Number(timestamp) * 1000 : index.mtimeMs,
    });
  }
  return games.sort((a, b) => b.updated - a.updated || a.name.localeCompare(b.name));
}

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);
}

export function renderIndex(games, prefix = './games/') {
  const links = games.map(({ name }, index) =>
    `<li><a href="${prefix}${encodeURIComponent(name)}/">${escapeHtml(name)}</a>${index === 0 ? ' (latest)' : ''}</li>`
  ).join('\n');
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>UnlimitedGames - Play</title>
  <style>
    body { font: 18px system-ui, sans-serif; max-width: 48rem; margin: 4rem auto; padding: 0 1rem; background: #101827; color: #eef2ff; }
    a { color: #a5b4fc; } li { margin: 1rem 0; }
  </style>
</head>
<body>
  <h1>UnlimitedGames</h1>
  <p>Choose a demo to play. The most recently changed game is listed first.</p>
  ${games.length ? `<ul>\n${links}\n</ul>` : '<p>No games available yet.</p>'}
</body>
</html>
`;
}

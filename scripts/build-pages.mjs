import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { listGames, renderIndex } from './site.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const output = new URL('../_site/', import.meta.url);
const games = await listGames(root);
await rm(output, { recursive: true, force: true });
await mkdir(new URL('template/', output), { recursive: true });
await cp(new URL('../games/', import.meta.url), new URL('games/', output), { recursive: true });
await cp(new URL('../template/src/', import.meta.url), new URL('template/src/', output), { recursive: true });
for (const [game, version] of Object.entries(JSON.parse(process.env.GAME_VERSIONS || '{}'))) {
  const page = new URL(`games/${encodeURIComponent(game)}/index.html`, output);
  const html = await readFile(page, 'utf8');
  const versioned = html.replace(/(<meta name="game-version" content=")[^"]*/, `$1${version}`);
  if (versioned === html) console.warn(`${game} has no game-version meta tag, so ${version} will not be shown.`);
  await writeFile(page, versioned);
}
await writeFile(new URL('index.html', output), renderIndex(games));
await writeFile(new URL('games/index.html', output), renderIndex(games, './'));
await writeFile(new URL('.nojekyll', output), '');
console.log(`Built Pages site with ${games.length} games in _site/.`);

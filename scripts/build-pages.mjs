import { cp, mkdir, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { listGames, renderIndex } from './site.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const output = new URL('../_site/', import.meta.url);
const games = await listGames(root);
await rm(output, { recursive: true, force: true });
await mkdir(new URL('template/', output), { recursive: true });
await cp(new URL('../games/', import.meta.url), new URL('games/', output), { recursive: true });
await cp(new URL('../template/src/', import.meta.url), new URL('template/src/', output), { recursive: true });
await writeFile(new URL('index.html', output), renderIndex(games));
await writeFile(new URL('games/index.html', output), renderIndex(games, './'));
await writeFile(new URL('.nojekyll', output), '');
console.log(`Built Pages site with ${games.length} games in _site/.`);

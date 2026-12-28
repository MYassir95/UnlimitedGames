import { spawn } from 'node:child_process';
import { createReadStream } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { listGames, renderIndex } from './site.mjs';

const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.mp4': 'video/mp4',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
};

export function createServer(root, games) {
  const isPublicPath = (base, filename) =>
    filename.startsWith(`${base}${path.sep}`) &&
    !path.relative(base, filename).split(path.sep).some((segment) => segment.startsWith('.'));
  return http.createServer(async (request, response) => {
    const send = (status, body, type = 'text/plain; charset=utf-8') => {
      response.writeHead(status, { 'Content-Type': type });
      response.end(request.method === 'HEAD' ? undefined : body);
    };
    if (!['GET', 'HEAD'].includes(request.method)) {
      response.setHeader('Allow', 'GET, HEAD');
      send(405, 'Method not allowed');
      return;
    }
    try {
      const pathname = decodeURIComponent(request.url.split('?')[0]);
      const segments = pathname.split(/[\\/]/);
      if (!pathname.startsWith('/') || pathname.includes('\0')) {
        send(400, 'Invalid path');
        return;
      }
      if (segments.some((segment) => segment.startsWith('.'))) {
        send(403, 'Forbidden');
        return;
      }
      if (pathname === '/' || pathname === '/games/') {
        send(200, renderIndex(games, pathname === '/' ? './games/' : './'), mimeTypes['.html']);
        return;
      }
      const base = await realpath(root);
      let filename = await realpath(path.join(base, pathname));
      if (!isPublicPath(base, filename)) {
        send(403, 'Forbidden');
        return;
      }
      let info = await stat(filename);
      if (info.isDirectory()) {
        if (!pathname.endsWith('/')) {
          response.writeHead(302, { Location: `${encodeURI(pathname)}/` });
          response.end();
          return;
        }
        filename = await realpath(path.join(filename, 'index.html'));
        if (!isPublicPath(base, filename)) {
          send(403, 'Forbidden');
          return;
        }
        info = await stat(filename);
      }
      if (!info.isFile()) {
        send(404, 'Not found');
        return;
      }
      response.writeHead(200, {
        'Content-Type': mimeTypes[path.extname(filename).toLowerCase()] || 'application/octet-stream',
        'Content-Length': info.size,
      });
      if (request.method === 'HEAD') {
        response.end();
      } else {
        await pipeline(createReadStream(filename), response);
      }
    } catch (error) {
      if (response.headersSent) {
        console.error('Failed to stream file:', error);
        response.destroy();
      } else if (error instanceof URIError) {
        send(400, 'Invalid path');
      } else if (['ENOENT', 'ENOTDIR'].includes(error.code)) {
        send(404, 'Not found');
      } else {
        console.error('Failed to serve request:', error);
        send(500, 'Internal server error');
      }
    }
  });
}

function openBrowser(url) {
  const [command, args] = process.platform === 'darwin'
    ? ['open', [url]]
    : process.platform === 'win32'
      ? ['rundll32', ['url.dll,FileProtocolHandler', url]]
      : ['xdg-open', [url]];
  const browser = spawn(command, args, { stdio: 'ignore' });
  browser.on('error', (error) => console.error(`Could not open browser: ${error.message}. Open ${url} manually.`));
  browser.on('exit', (code) => {
    if (code !== 0 && code !== null) console.error(`Browser opener exited with ${code}. Open ${url} manually.`);
  });
}

async function main() {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const games = await listGames(root);
  const args = process.argv.slice(2);
  if (args.length > 1 || (args[0] && !games.some(({ name }) => name === args[0]))) {
    throw new Error(`Usage: npm run play -- [game-name]\nAvailable games: ${games.map(({ name }) => name).join(', ') || '(none)'}`);
  }
  const selected = args[0] || games[0]?.name;
  const port = Number(process.env.PORT || 8000);
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('PORT must be an integer from 0 to 65535.');
  const noOpen = process.env.NO_OPEN === '1';
  const server = createServer(root, games);
  server.on('error', (error) => {
    console.error(`Could not start launcher: ${error.message}. Try PORT=8001 npm run play.`);
    process.exitCode = 1;
  });
  server.listen(port, '127.0.0.1', () => {
    const base = `http://127.0.0.1:${server.address().port}`;
    const url = selected ? `${base}/games/${encodeURIComponent(selected)}/` : `${base}/`;
    console.log(`Available games:\n${games.map(({ name }) => `  ${name}: ${base}/games/${encodeURIComponent(name)}/`).join('\n') || '  (none)'}`);
    console.log(`Game index: ${base}/\n${noOpen ? 'Not opening a browser' : 'Opening'}: ${url}\nPress Ctrl+C to stop.`);
    if (!noOpen) openBrowser(url);
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

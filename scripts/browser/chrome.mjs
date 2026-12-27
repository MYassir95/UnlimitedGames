import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { constants } from 'node:fs';
import { access, mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

export async function findChrome() {
  const { CHROME_PATH, PATH, LOCALAPPDATA, ProgramFiles } = process.env;
  const windows = process.platform === 'win32';
  const names = windows ? ['chrome.exe', 'msedge.exe', 'chromium.exe']
    : ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge'];
  const candidates = (PATH || '').split(path.delimiter).filter(Boolean)
    .flatMap((dir) => names.map((name) => path.join(dir, name)));
  if (windows) {
    for (const dir of [ProgramFiles, process.env['ProgramFiles(x86)'], LOCALAPPDATA].filter(Boolean)) {
      for (const file of ['Google/Chrome/Application/chrome.exe', 'Chromium/Application/chrome.exe', 'Microsoft/Edge/Application/msedge.exe']) {
        candidates.push(path.join(dir, file));
      }
    }
  } else if (process.platform === 'darwin') {
    for (const name of ['Google Chrome', 'Chromium', 'Microsoft Edge']) {
      const file = `Applications/${name}.app/Contents/MacOS/${name}`;
      candidates.push(path.join('/', file), path.join(os.homedir(), file));
    }
  }
  for (const file of CHROME_PATH ? [CHROME_PATH] : candidates) {
    try {
      await access(file, constants.X_OK);
      return file;
    } catch (error) {
      if (CHROME_PATH) throw error;
    }
  }
  throw new Error('Chrome, Chromium or Edge required. Set CHROME_PATH to the browser executable.');
}

export async function waitFor(description, check, signal, timeout = 20_000) {
  const end = performance.now() + timeout;
  do {
    signal.throwIfAborted();
    const value = await check();
    if (value) return value;
    await delay(80, undefined, { signal });
  } while (performance.now() < end);
  throw new Error(`Timed out after ${timeout / 1000}s waiting for ${description}`);
}

function connect(socket, signal) {
  let nextId = 0;
  const pending = new Map();
  const client = {
    onEvent() {},
    send(method, params = {}, sessionId) {
      signal.throwIfAborted();
      if (socket.readyState !== WebSocket.OPEN) throw new Error('Browser disconnected');
      const id = ++nextId;
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          pending.delete(id);
          reject(new Error(`Timed out after 30s calling ${method}`));
        }, 30_000);
        pending.set(id, { method, resolve, reject, timer });
        socket.send(JSON.stringify({ id, method, params, sessionId }));
      });
    },
  };
  socket.onmessage = ({ data }) => {
    const { id, result, error, method, params, sessionId } = JSON.parse(data);
    if (!id) return client.onEvent(method, params, sessionId);
    const call = pending.get(id);
    if (!call) return;
    pending.delete(id);
    clearTimeout(call.timer);
    if (error) call.reject(new Error(`${call.method}: ${error.message}`));
    else call.resolve(result);
  };
  function disconnect() {
    for (const call of pending.values()) {
      clearTimeout(call.timer);
      call.reject(signal.reason || new Error(`Browser disconnected during ${call.method}`));
    }
    pending.clear();
  }
  signal.addEventListener('abort', disconnect, { once: true });
  socket.onclose = socket.onerror = disconnect;
  return client;
}

// Chrome writes the chosen port and the browser endpoint into its private profile.
async function endpoint(profile) {
  try {
    const [port, route] = (await readFile(path.join(profile, 'DevToolsActivePort'), 'utf8')).split(/\r?\n/);
    if (port && route) return `ws://127.0.0.1:${port}${route}`;
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}

export async function withChrome(executable, software, signal, task) {
  const profile = await mkdtemp(path.join(os.tmpdir(), 'unlimitedgames-chrome-'));
  let browser, socket, exited;
  try {
    browser = spawn(executable, [
      '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
      '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--mute-audio',
      '--disable-background-networking', '--disable-dev-shm-usage',
      ...(software ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : []),
      'about:blank',
    ], { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
    let log = '', launchError;
    browser.stderr.on('data', (data) => { log = (log + data).slice(-2000); });
    browser.on('error', (error) => { launchError = error; });
    exited = once(browser, 'exit').catch(() => {});
    const url = await waitFor('Chrome DevTools', () => {
      if (launchError) throw launchError;
      if (browser.exitCode !== null) throw new Error(`Browser exited (${browser.exitCode}): ${log}`);
      return endpoint(profile);
    }, signal);
    socket = new WebSocket(url);
    await once(socket, 'open', { signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]) });
    const client = connect(socket, signal);
    const { targetId } = await client.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await client.send('Target.attachToTarget', { targetId, flatten: true });
    const { product } = await client.send('Browser.getVersion');
    console.log(`${product} (${software ? 'SwiftShader' : 'default renderer'})`);
    await task(client, sessionId);
  } finally {
    try {
      if (socket?.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({ id: -1, method: 'Browser.close' }));
        await Promise.race([exited, delay(4000, undefined, { ref: false })]);
      }
      socket?.close();
      if (browser?.pid && browser.exitCode === null && browser.signalCode === null) {
        browser.kill('SIGKILL');
        await exited;
      }
    } finally {
      await rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    }
  }
}

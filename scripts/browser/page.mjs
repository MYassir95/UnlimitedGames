import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { waitFor } from './chrome.mjs';

function exception(details) {
  const location = details.url || details.stackTrace?.callFrames[0]?.url;
  const message = details.exception?.description || details.exception?.value || details.text;
  return `${message}${location ? ` (${location}:${details.lineNumber + 1})` : ''}`;
}

export function browserError(method, params, requests) {
  switch (method) {
    case 'Runtime.exceptionThrown':
      return exception(params.exceptionDetails);
    case 'Runtime.consoleAPICalled':
      if (['error', 'assert'].includes(params.type)) {
        const args = params.args.map((arg) => arg.value ?? arg.description);
        return `console.${params.type}: ${args.join(' ')}`;
      }
      break;
    case 'Log.entryAdded':
      if (params.entry.level === 'error' && params.entry.source !== 'network') {
        return `${params.entry.text} ${params.entry.url || ''}`;
      }
      break;
    case 'Network.requestWillBeSent':
      requests.set(params.requestId, params.request.url);
      break;
    case 'Network.responseReceived':
      if (params.response.status >= 400) return `HTTP ${params.response.status} ${params.response.url}`;
      break;
    case 'Network.loadingFailed': {
      const url = requests.get(params.requestId);
      requests.delete(params.requestId);
      return `${params.errorText} ${url || params.type}`;
    }
    case 'Network.loadingFinished':
      requests.delete(params.requestId);
      break;
    case 'Inspector.targetCrashed':
      return 'Renderer crashed';
  }
}

// Sample the game buffer inside a frame. WebGL can discard pixels after compositing,
// and a screenshot of a blank game can still have a perfectly good HTML overlay.
function drawnCanvas() {
  return new Promise((resolve) => requestAnimationFrame(() => {
    const main = document.querySelector('canvas#game');
    const canvases = (main ? [main] : [...document.querySelectorAll('canvas')]).filter((c) =>
      c.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && c.clientWidth && c.clientHeight);
    const area = (c) => c.clientWidth * c.clientHeight;
    const canvas = canvases.sort((a, b) => area(b) - area(a))[0];
    if (!canvas?.width || !canvas.height) return resolve(false);
    const ctx = new OffscreenCanvas(48, 32).getContext('2d');
    ctx.drawImage(canvas, 0, 0, 48, 32);
    const { data } = ctx.getImageData(0, 0, 48, 32);
    resolve(data.some((value, i) => Math.abs(value - data[i % 4]) > 8));
  }));
}

export async function createPage(client, sessionId, size, signal) {
  let loaded = false;
  const requests = new Map(), errors = new Set();
  client.onEvent = (method, params, session) => {
    if (session !== sessionId) return;
    if (method === 'Page.loadEventFired') loaded = true;
    const error = browserError(method, params, requests);
    if (error && errors.size < 8) errors.add(error);
  };

  function check() {
    if (errors.size) throw new Error([...errors].join('\n'));
  }

  const raw = (method, params) => client.send(method, params, sessionId);
  async function send(method, params) {
    check();
    const result = await raw(method, params);
    check();
    return result;
  }

  async function evaluate(fn, ...args) {
    const expression = `(${fn})(...${JSON.stringify(args)})`;
    const { result, exceptionDetails } = await send('Runtime.evaluate', {
      expression, returnByValue: true, awaitPromise: true, userGesture: true,
    });
    if (exceptionDetails) throw new Error(exception(exceptionDetails));
    return result.value;
  }

  const wait = (name, test, timeout) => waitFor(name, () => { check(); return test(); }, signal, timeout);
  async function open(url) {
    // A new page must not wait on the previous game's outstanding assets.
    requests.clear();
    loaded = false;
    const result = url ? await send('Page.navigate', { url }) : await send('Page.reload');
    if (result.errorText) throw new Error(`${url}: ${result.errorText}`);
    await wait(`${url || 'reload'} to load`, () => loaded);
  }

  async function idle() {
    await wait('page requests to finish', () => !requests.size);
  }

  async function canvas({ retryIdle = false } = {}) {
    await wait('a visible, non-blank game canvas', () => evaluate(drawnCanvas));
    try { await idle(); } catch (error) {
      if (!retryIdle || !/^Timed out after .* waiting for page requests to finish$/.test(error.message)) throw error;
      console.warn('Still waiting for example assets:', ...requests.values());
      await idle();
    }
  }

  async function screenshot(file) {
    const { data } = await raw('Page.captureScreenshot', { format: 'png' });
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, Buffer.from(data, 'base64'));
    console.log(path.resolve(file));
  }

  async function control(name) {
    const { nodes } = await send('Accessibility.getFullAXTree');
    return nodes.find((node) => !node.ignored && ['button', 'menuitem', 'radio', 'tab'].includes(node.role.value)
      && name.test(node.name?.value));
  }

  const button = (name) => wait(`a control matching ${name}`, () => control(name));
  async function click(name) {
    const { backendDOMNodeId } = await button(name);
    const { object } = await send('DOM.resolveNode', { backendNodeId: backendDOMNodeId });
    const result = await send('Runtime.callFunctionOn', {
      objectId: object.objectId, functionDeclaration: 'function () { this.click(); }', userGesture: true,
    });
    if (result.exceptionDetails) throw new Error(exception(result.exceptionDetails));
    await send('Runtime.releaseObject', { objectId: object.objectId });
  }

  function key(code, down) {
    const key = code === 'Space' ? ' ' : code.startsWith('Key') ? code.slice(3).toLowerCase() : code;
    return send('Input.dispatchKeyEvent', { type: down ? 'keyDown' : 'keyUp', code, key });
  }

  async function press(code) {
    await key(code, true);
    await key(code, false);
  }

  function mouse(type, button, buttons, x = size.width / 2, y = size.height * 0.35) {
    return send('Input.dispatchMouseEvent', { type, button, buttons, x, y, clickCount: 1 });
  }

  for (const domain of ['Page', 'Runtime', 'Network', 'Log']) await send(`${domain}.enable`);
  await send('Emulation.setDeviceMetricsOverride', { ...size, deviceScaleFactor: 1, mobile: false });
  // Stop Chrome inventing a /favicon.ico request for pages with no icon of their own.
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `
    document.addEventListener('DOMContentLoaded', () => {
      if (!document.querySelector('link[rel~="icon"]')) {
        const icon = document.createElement('link');
        icon.rel = 'icon';
        icon.href = 'data:,';
        document.head.append(icon);
      }
    });
  ` });
  return { send, evaluate, open, check, wait, idle, canvas, screenshot, control, button, click, key, press, mouse };
}

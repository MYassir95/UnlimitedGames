import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { options } from './browser/options.mjs';
import { browserError } from './browser/page.mjs';
import { stageEncounter } from './browser/shot.mjs';

test('parses deterministic shot requests and keeps output paths absolute', () => {
  const config = options(['shot', 'guardian', '--moment', 'title,start', '--class', 'ranger', '--floor', '3',
    '--seed', 'rock 1', '--size', '800x600', '--camera=-30,5,2', '--quality', 'Low', '--frames', '20', '--software']);
  assert.deepEqual(config.moments, ['title', 'start', 'guardian']);
  assert.deepEqual(config.size, { width: 800, height: 600 });
  assert.deepEqual(config.camera, [-30, 5, 2]);
  assert.equal(config.classId, 'ranger');
  assert.equal(config.floor, 3);
  assert.equal(config.quality, 'low');
  assert.equal(config.seed, 'rock 1');
  assert.equal(config.software, true);
  assert.equal(config.frames, 20);
  assert.ok(path.isAbsolute(config.out));
  assert.equal(options(['shot', '--out', 'my shot.png']).out, path.resolve('my shot.png'));
});

test('rejects invalid moments, invalid settings and ambiguous paths before launching', () => {
  for (const args of [['bogus'], ['--camera', '180'], ['--floor', '0'], ['--class', 'bard'], ['--frames', '-1'],
    ['--size', '0x100'], ['--quality', 'medium'], ['start', 'tree', '--out', 'one.png'], ['title', '--seed', 'x']]) {
    assert.throws(() => options(['shot', ...args]), args.join(' '));
  }
  assert.throws(() => options(['smoke', '--game', 'one']));
});

test('stages encounters next to a live actor without changing the saved run', () => {
  const player = { hp: 100, x: 1, z: 2 };
  const zone = { boss: { x: 42, z: 52 }, enemies: [
    { hp: 0, x: 1, z: 4 }, { hp: 10, x: 10, z: 20 }, { hp: 20, x: 3, z: 6 },
  ] };
  const saved = { data: { player, zone } };
  assert.deepEqual(stageEncounter(saved, 'combat').data.player, { hp: 100, x: 3, z: 4.4 });
  assert.deepEqual(stageEncounter(saved, 'guardian').data.player, { hp: 100, x: 42, z: 47 });
  assert.deepEqual(saved.data.player, { hp: 100, x: 1, z: 2 });
  assert.deepEqual(saved.data.zone, zone);
});

test('reports JS errors, promise failures and console errors without failing on warnings', () => {
  const details = { text: 'Uncaught (in promise)', url: 'game.mjs', lineNumber: 7 };
  assert.match(browserError('Runtime.exceptionThrown', { exceptionDetails: details }), /in promise.*game.mjs:8/);
  details.exception = { description: 'SyntaxError: Unexpected identifier' };
  assert.match(browserError('Runtime.exceptionThrown', { exceptionDetails: details }), /SyntaxError.*game.mjs:8/);
  const args = [{ value: 'Could not load' }, { description: 'Error: missing' }];
  assert.equal(browserError('Runtime.consoleAPICalled', { type: 'error', args }), 'console.error: Could not load Error: missing');
  assert.equal(browserError('Runtime.consoleAPICalled', { type: 'warning', args }), undefined);
});

test('distinguishes HTTP errors and failed transfers and tracks outstanding requests', () => {
  const requests = new Map();
  const url = 'http://localhost/model.glb';
  const event = (method, params) => browserError(`Network.${method}`, { requestId: 'A', ...params }, requests);
  event('requestWillBeSent', { request: { url } });
  assert.equal(event('responseReceived', { response: { url, status: 200 } }), undefined);
  assert.equal(requests.size, 1);
  assert.equal(event('loadingFailed', { errorText: 'net::ERR_FAILED' }), `net::ERR_FAILED ${url}`);
  assert.equal(requests.size, 0);
  event('requestWillBeSent', { request: { url } });
  assert.equal(event('responseReceived', { response: { url, status: 404 } }), `HTTP 404 ${url}`);
  event('loadingFinished');
  assert.equal(requests.size, 0);
});

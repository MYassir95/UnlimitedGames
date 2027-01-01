import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { options } from './browser/options.mjs';
import { stageInterface } from './browser/interface.mjs';
import { browserError, createPage } from './browser/page.mjs';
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
    ['--size', '0x100'], ['--quality', 'medium'], ['start', 'tree', '--out', 'one.png'], ['title', '--seed', 'x'], ['settings', 'permanent-tree', '--floor', '2']]) {
    assert.throws(() => options(['shot', ...args]), args.join(' '));
  }
  assert.throws(() => options(['smoke', '--game', 'one']));
  assert.deepEqual(options(['shot', 'death', 'pause', 'settings']).moments, ['settings', 'pause', 'death']);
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

test('stages interface states on a copy of the run, at the points of its own floor', () => {
  const player = { hp: 100, x: 1, z: 2, gold: 0, focus: 0 };
  const zone = { boss: { hp: 900 }, bossDefeated: false, enemies: [{ hp: 10, x: 9, z: 9 }, { hp: 10, x: 2, z: 4 }],
    offers: [{ id: 'treasure', kind: 'treasure', choices: [{ id: 'cinder' }] }] };
  const saved = { floor: 1, maxFloors: 3, data: { mode: 'campaign', player, zone } }, untouched = structuredClone(saved);
  const spots = { treasure: { x: 5, z: 6 }, shop: { x: 7, z: 8 }, arena: { x: 20, z: 30 } };
  const at = (moment) => stageInterface(saved, moment, spots).data.player;
  // Beside what stands there, since nobody can stand in it, and near enough to use it.
  const beside = ({ x, z }, spot) => { const away = Math.hypot(x - spot.x, z - spot.z); return away > 1.6 && away < 3; };
  assert.ok(beside(at('offer'), spots.treasure));
  assert.equal(stageInterface(saved, 'offer', spots).data.zone.offers[0].choices.length, 3);
  assert.ok(beside(at('trader'), spots.shop) && at('trader').gold === 60);
  assert.deepEqual([at('silenced').x, at('silenced').items.includes('gallows')], [2, true]);
  assert.equal(at('ready').focus, 100);
  assert.equal(at('low-health').hp, 20);
  assert.deepEqual([at('death').hp, at('death').x], [1, 2]);
  const won = stageInterface(saved, 'victory', spots);
  assert.ok(won.data.zone.bossDefeated && won.maxFloors === won.floor && won.data.player.x === 20);
  assert.deepEqual(saved, untouched);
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

test('navigation drops outstanding requests from the previous game but preserves errors', async () => {
  const client = { async send(method) {
    if (method === 'Page.navigate') client.onEvent('Page.loadEventFired', {}, 'session');
    return {};
  } };
  const page = await createPage(client, 'session', { width: 512, height: 320 }, new AbortController().signal);
  client.onEvent('Network.requestWillBeSent', { requestId: 'old', request: { url: 'old.glb' } }, 'session');
  await page.open('http://localhost/rhythm-example/');
  await page.idle();
  client.onEvent('Network.loadingFailed', { requestId: 'new', errorText: 'failed' }, 'session');
  await assert.rejects(page.open('http://localhost/'), /failed/);
});

test('campaign screenshots require an Ember Vault run', () => {
  assert.equal(options(['shot', '--campaign', '--floor', '2']).campaign, true);
  assert.throws(() => options(['shot', 'title', '--campaign']));
  assert.throws(() => options(['shot', '--game', 'arpg-example', '--campaign']));
});

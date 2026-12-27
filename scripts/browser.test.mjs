import assert from 'node:assert/strict';
import test from 'node:test';
import { browserError } from './browser/page.mjs';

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

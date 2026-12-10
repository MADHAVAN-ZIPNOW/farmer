import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { findNonCamelKey } from '../src/camel-case.js';
import { createRevocationStore } from '../src/tokens.js';

test('findNonCamelKey accepts camelCase and flags other styles at any depth', () => {
  assert.equal(findNonCamelKey({ refreshToken: 'x', a: [{ userId: 1 }], n: null }), null);
  assert.equal(findNonCamelKey('text'), null);
  assert.equal(findNonCamelKey({ refresh_token: 'x' }), 'refresh_token');
  assert.equal(findNonCamelKey({ RefreshToken: 'x' }), 'RefreshToken');
  assert.equal(findNonCamelKey({ 'refresh-token': 'x' }), 'refresh-token');
  assert.equal(findNonCamelKey({ ok: [{ nested: { user_id: 1 } }] }), 'user_id');
});

let server;
let base;
before(async () => {
  const jwt = { accessSecret: 'a'.repeat(32), refreshSecret: 'r'.repeat(32), accessTtlSeconds: 900, refreshTtlSeconds: 3600 };
  server = createApp({ auth: { jwt, revocations: createRevocationStore() } }).listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

test('requests under /api/v1 with snake_case fields get a 400 naming the field', async () => {
  const res = await fetch(`${base}/api/v1/auth/refresh`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ refresh_token: 'x' }),
  });
  assert.equal(res.status, 400);
  assert.deepEqual((await res.json()).error, { code: 'validation_error', message: 'Field "refresh_token" must be camelCase' });
});

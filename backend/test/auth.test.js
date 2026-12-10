import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { createRevocationStore, signToken, verifyToken, TokenError } from '../src/tokens.js';
const jwt = {
  accessSecret: 'a'.repeat(32),
  refreshSecret: 'r'.repeat(32),
  accessTtlSeconds: 900,
  refreshTtlSeconds: 2_592_000,
};
const now = () => Math.floor(Date.now() / 1000);
const refreshToken = (overrides = {}, secret = jwt.refreshSecret) =>
  signToken({ sub: 'user-1', typ: 'refresh', jti: 'jti-1', iat: now(), exp: now() + 3600, ...overrides }, secret);

const revocations = createRevocationStore();
let server;
let base;

before(async () => {
  server = createApp({ auth: { jwt, revocations } }).listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

const refresh = (body, raw = false) => fetch(`${base}/api/v1/auth/refresh`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: raw ? body : JSON.stringify(body),
});

test('refresh issues an access token for a valid refresh token', async () => {
  const res = await refresh({ refreshToken: refreshToken() });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  const body = await res.json();
  assert.equal(body.tokenType, 'Bearer');
  assert.equal(body.expiresIn, 900);
  const claims = verifyToken(body.accessToken, jwt.accessSecret, 'access');
  assert.equal(claims.sub, 'user-1');
  assert.equal(claims.exp - claims.iat, 900);
});

test('refresh rejects an expired refresh token', async () => {
  const res = await refresh({ refreshToken: refreshToken({ iat: now() - 100, exp: now() - 10 }) });
  assert.equal(res.status, 401);
  assert.match((await res.json()).error.message, /expired/);
});

test('refresh rejects a revoked refresh token', async () => {
  await revocations.revoke('jti-revoked', now() + 3600);
  const res = await refresh({ refreshToken: refreshToken({ jti: 'jti-revoked' }) });
  assert.equal(res.status, 401);
  assert.match((await res.json()).error.message, /revoked/);
});

test('refresh rejects tampered, wrong-secret, access-type and jti-less tokens', async () => {
  const valid = refreshToken();
  const tampered = `${valid.slice(0, -2)}${valid.endsWith('AA') ? 'BB' : 'AA'}`;
  const cases = [
    tampered,
    refreshToken({}, jwt.accessSecret),
    refreshToken({ typ: 'access' }),
    refreshToken({ jti: undefined }),
    'not-a-token',
  ];
  const statuses = await Promise.all(cases.map(async (token) => (await refresh({ refreshToken: token })).status));
  assert.deepEqual(statuses, cases.map(() => 401));
});

test('refresh validates the request body', async () => {
  const bodies = [{}, { refreshToken: '' }, { refreshToken: 42 }];
  const statuses = await Promise.all(bodies.map(async (body) => (await refresh(body)).status));
  assert.deepEqual(statuses, [400, 400, 400]);
  assert.equal((await refresh('{oops', true)).status, 400);
});

const logout = (body) => fetch(`${base}/api/v1/auth/logout`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body),
});

test('logout revokes the refresh token so refresh rejects it, and is idempotent', async () => {
  const token = refreshToken({ jti: 'jti-logout' });
  assert.equal((await refresh({ refreshToken: token })).status, 200);
  assert.equal((await logout({ refreshToken: token })).status, 204);
  const res = await refresh({ refreshToken: token });
  assert.equal(res.status, 401);
  assert.match((await res.json()).error.message, /revoked/);
  assert.equal((await logout({ refreshToken: token })).status, 204);
});

test('logout leaves other refresh tokens valid and accepts expired ones', async () => {
  await logout({ refreshToken: refreshToken({ jti: 'jti-a' }) });
  assert.equal((await refresh({ refreshToken: refreshToken({ jti: 'jti-b' }) })).status, 200);
  assert.equal((await logout({ refreshToken: refreshToken({ iat: now() - 100, exp: now() - 10 }) })).status, 204);
});

test('logout rejects invalid tokens and bad bodies', async () => {
  const bad = [refreshToken({}, jwt.accessSecret), refreshToken({ typ: 'access' }), refreshToken({ jti: undefined }), 'nope'];
  const statuses = await Promise.all(bad.map(async (t) => (await logout({ refreshToken: t })).status));
  assert.deepEqual(statuses, [401, 401, 401, 401]);
  assert.equal((await logout({})).status, 400);
  assert.equal((await logout({ refreshToken: 7 })).status, 400);
});

test('revocation store forgets ids once they have expired', async () => {
  const store = createRevocationStore();
  await store.revoke('old', now() - 1);
  await store.revoke('new', now() + 60);
  assert.equal(await store.isRevoked('old'), false);
  assert.equal(await store.isRevoked('new'), true);
});

test('verifyToken reports why a token failed', () => {
  assert.throws(() => verifyToken(undefined, jwt.refreshSecret, 'refresh'), TokenError);
  assert.throws(() => verifyToken(refreshToken({ exp: 'soon' }), jwt.refreshSecret, 'refresh'), { reason: 'expired' });
  assert.throws(() => verifyToken(refreshToken({ sub: '' }), jwt.refreshSecret, 'refresh'), { reason: 'malformed' });
});

test('refresh can be repeated and never returns a new refresh token', async () => {
  const token = refreshToken({ jti: 'jti-repeat' });
  const responses = await Promise.all([refresh({ refreshToken: token }), refresh({ refreshToken: token })]);
  assert.deepEqual(responses.map((res) => res.status), [200, 200]);
  const bodies = await Promise.all(responses.map((res) => res.json()));
  for (const body of bodies) assert.deepEqual(Object.keys(body).sort(), ['accessToken', 'expiresIn', 'tokenType']);
});

test('refresh rejects a request without a body or with an oversized body', async () => {
  const empty = await fetch(`${base}/api/v1/auth/refresh`, { method: 'POST' });
  assert.equal(empty.status, 400);
  assert.equal((await refresh({ refreshToken: 'x'.repeat(20_000) })).status, 413);
});

test('refresh answers 500 without leaking details when the revocation store fails', async () => {
  const failingStore = { isRevoked: () => Promise.reject(new Error('database unreachable')) };
  const failing = createApp({ auth: { jwt, revocations: failingStore } }).listen(0);
  await new Promise((resolve) => failing.once('listening', resolve));
  try {
    const res = await fetch(`http://127.0.0.1:${failing.address().port}/api/v1/auth/refresh`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ refreshToken: refreshToken() }),
    });
    assert.equal(res.status, 500);
    assert.deepEqual(await res.json(), { error: { code: 'internal_error', message: 'Internal server error' } });
  } finally {
    failing.close();
  }
});

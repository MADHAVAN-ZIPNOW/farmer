import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { createRevocationStore, verifyToken } from '../src/tokens.js';
import { createUserStore, hashPassword, verifyPassword } from '../src/users.js';

const jwt = {
  accessSecret: 'a'.repeat(32),
  refreshSecret: 'r'.repeat(32),
  accessTtlSeconds: 900,
  refreshTtlSeconds: 604_800,
};

let server;
let base;

before(async () => {
  server = createApp({ auth: { jwt, revocations: createRevocationStore(), users: createUserStore() } }).listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

const post = (path, body) => fetch(`${base}/api/v1/auth/${path}`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body),
});

test('register and login issue a 15 minute access token and a 7 day refresh token', async () => {
  const registered = await post('register', { email: ' Farmer@Example.com ', password: 'correct horse' });
  assert.equal(registered.status, 201);
  assert.equal(registered.headers.get('cache-control'), 'no-store');
  const created = await registered.json();
  assert.equal(created.user.email, 'farmer@example.com');
  assert.equal(JSON.stringify(created).includes('passwordHash'), false);

  const loggedIn = await post('login', { email: 'FARMER@example.com', password: 'correct horse' });
  assert.equal(loggedIn.status, 200);
  for (const body of [created, await loggedIn.json()]) {
    const access = verifyToken(body.accessToken, jwt.accessSecret, 'access');
    const refresh = verifyToken(body.refreshToken, jwt.refreshSecret, 'refresh');
    assert.equal(access.exp - access.iat, 900);
    assert.equal(refresh.exp - refresh.iat, 604_800);
    assert.equal(access.sub, created.user.id);
    assert.equal(body.expiresIn, 900);
    assert.equal(body.refreshExpiresIn, 604_800);
  }
});

test('register rejects a duplicate email and login rejects bad credentials', async () => {
  await post('register', { email: 'dup@example.com', password: 'correct horse' });
  assert.equal((await post('register', { email: 'DUP@example.com', password: 'another one' })).status, 409);
  assert.equal((await post('login', { email: 'dup@example.com', password: 'wrong password' })).status, 401);
  const unknown = await post('login', { email: 'nobody@example.com', password: 'correct horse' });
  assert.equal(unknown.status, 401);
  assert.deepEqual(await unknown.json(), { error: { code: 'invalid_credentials', message: 'Invalid email or password' } });
});

test('register and login validate email and password', async () => {
  const invalid = [
    {},
    { email: 'bad', password: 'correct horse' },
    { email: 'a@b.co', password: 'short' },
    { email: 'a@b.co', password: 42 },
  ];
  const requests = invalid.flatMap((body) => [post('register', body), post('login', body)]);
  const statuses = (await Promise.all(requests)).map((res) => res.status);
  assert.deepEqual(statuses, requests.map(() => 400));
});

test('password hashes are salted and verify only the right password', async () => {
  const [a, b] = await Promise.all([hashPassword('secret-pass'), hashPassword('secret-pass')]);
  assert.notEqual(a, b);
  assert.equal(await verifyPassword('secret-pass', a), true);
  assert.equal(await verifyPassword('other-pass', a), false);
});

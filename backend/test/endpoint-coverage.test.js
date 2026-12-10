import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { createRevocationStore } from '../src/tokens.js';
import { createUserStore } from '../src/users.js';

const jwt = {
  accessSecret: 'a'.repeat(32),
  refreshSecret: 'r'.repeat(32),
  accessTtlSeconds: 900,
  refreshTtlSeconds: 604_800,
};

let server;
let base;
let bearer;
let recordId;

before(async () => {
  server = createApp({ auth: { jwt, revocations: createRevocationStore(), users: createUserStore() } }).listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

const call = (method, path, { body, headers } = {}) => fetch(`${base}${path}`, {
  method,
  headers: { 'content-type': 'application/json', ...headers },
  body: body === undefined ? undefined : JSON.stringify(body),
});
const authed = () => ({ authorization: `Bearer ${bearer}` });

const record = {
  crop: 'Rice', region: 'Kuttanad', productionQuantity: 10, productionUnit: 'quintal', landSize: 1, landUnit: 'hectare',
  income: 20000, fertilizers: ['urea'], problems: ['stem borer'],
};
const post = { title: 'Neem spray', problem: 'aphids', replaces: 'pesticide', description: 'Neem oil spray every week.' };
const entry = { type: 'lesson', title: 'Mulching', description: 'Mulch kept the soil moist in the dry year.' };

/** Each endpoint: one request that succeeds and one that fails. Later cases may rely on earlier ones (records, tokens). */
const endpoints = [
  { name: 'GET /health', ok: ['GET', '/health', {}, 200], fail: ['POST', '/health', {}, 404] },
  {
    name: 'POST /api/irrigation/advice',
    ok: ['POST', '/api/irrigation/advice', { body: { crop: 'rice', areaHectares: 2, rainfallMm7d: 10, avgTempC: 30 } }, 200],
    fail: ['POST', '/api/irrigation/advice', { body: { crop: 'rice', areaHectares: -1, rainfallMm7d: 10, avgTempC: 30 } }, 400],
  },
  {
    name: 'POST /api/harvest/estimate',
    ok: ['POST', '/api/harvest/estimate', { body: { crop: 'wheat', plantingDate: '2026-01-01' } }, 200],
    fail: ['POST', '/api/harvest/estimate', { body: { crop: 'wheat', plantingDate: '2026-02-30' } }, 400],
  },
  {
    name: 'POST /api/v1/auth/register',
    ok: ['POST', '/api/v1/auth/register', { body: { email: 'ep@example.com', password: 'correct horse' } }, 201],
    fail: ['POST', '/api/v1/auth/register', { body: { email: 'ep@example.com', password: 'correct horse' } }, 409],
  },
  {
    name: 'POST /api/v1/auth/login',
    ok: ['POST', '/api/v1/auth/login', { body: { email: 'ep@example.com', password: 'correct horse' } }, 200],
    fail: ['POST', '/api/v1/auth/login', { body: { email: 'ep@example.com', password: 'wrong password' } }, 401],
  },
  { name: 'POST /api/v1/knowledge-posts', ok: ['POST', '/api/v1/knowledge-posts', { body: post }, 201], fail: ['POST', '/api/v1/knowledge-posts', { body: { title: 'x' } }, 400] },
  { name: 'GET /api/v1/knowledge-posts', ok: ['GET', '/api/v1/knowledge-posts', {}, 200], fail: ['GET', '/api/v1/knowledge-posts?limit=0', {}, 400] },
  { name: 'POST /api/v1/family-history', ok: ['POST', '/api/v1/family-history', { body: entry }, 201], fail: ['POST', '/api/v1/family-history', { body: { ...entry, type: 'gossip' } }, 400] },
  { name: 'GET /api/v1/family-history', ok: ['GET', '/api/v1/family-history', {}, 200], fail: ['GET', '/api/v1/family-history?type=gossip', {}, 400] },
  { name: 'POST /api/v1/farm-records', ok: ['POST', '/api/v1/farm-records', { body: record, headers: 'auth' }, 201], fail: ['POST', '/api/v1/farm-records', { body: record }, 401] },
  { name: 'GET /api/v1/farm-records', ok: ['GET', '/api/v1/farm-records', { headers: 'auth' }, 200], fail: ['GET', '/api/v1/farm-records', {}, 401] },
  { name: 'GET /api/v1/farm-records/:id', ok: ['GET', '/api/v1/farm-records/:id', { headers: 'auth' }, 200], fail: ['GET', '/api/v1/farm-records/not-a-record', { headers: 'auth' }, 404] },
  { name: 'PUT /api/v1/farm-records/:id', ok: ['PUT', '/api/v1/farm-records/:id', { body: { ...record, income: 25000 }, headers: 'auth' }, 200], fail: ['PUT', '/api/v1/farm-records/:id', { body: { ...record, landSize: 0 }, headers: 'auth' }, 400] },
  {
    name: 'GET /api/v1/research/aggregates',
    ok: ['GET', '/api/v1/research/aggregates?region=kuttanad', {}, 200],
    fail: ['GET', '/api/v1/research/aggregates?top=0', {}, 400],
  },
  {
    name: 'GET /api/v1/community/learning',
    ok: ['GET', '/api/v1/community/learning?region=kuttanad', {}, 200],
    fail: ['GET', '/api/v1/community/learning', {}, 400],
  },
  {
    name: 'GET /api/v1/weather-plans',
    ok: ['GET', '/api/v1/weather-plans?region=kuttanad&date=2026-06-15', {}, 200],
    fail: ['GET', '/api/v1/weather-plans?region=kuttanad', {}, 400],
  },
  { name: 'DELETE /api/v1/farm-records/:id', ok: ['DELETE', '/api/v1/farm-records/:id', { headers: 'auth' }, 204], fail: ['DELETE', '/api/v1/farm-records/:id', { headers: 'auth' }, 404] },
];

/** Runs one [method, path, options, expectedStatus] case and checks the error shape on failures. */
async function run([method, path, options, status]) {
  const headers = options.headers === 'auth' ? authed() : options.headers;
  const res = await call(method, path.replace(':id', recordId), { ...options, headers });
  assert.equal(res.status, status, `${method} ${path}`);
  if (method === 'POST' && path === '/api/v1/farm-records' && status === 201) recordId = (await res.clone().json()).id;
  if (status >= 400) {
    const { error } = await res.json();
    assert.equal(typeof error.code, 'string');
    assert.equal(typeof error.message, 'string');
  }
  return res;
}

test('sign in to get a token for the protected endpoints', async () => {
  const res = await call('POST', '/api/v1/auth/register', { body: { email: 'owner@example.com', password: 'correct horse' } });
  bearer = (await res.json()).accessToken;
  assert.ok(bearer);
});

for (const { name, ok, fail } of endpoints) {
  test(`${name} succeeds with valid input`, () => run(ok));
  test(`${name} fails with a clear error on bad input`, () => run(fail));
}

test('POST /api/v1/auth/refresh issues a new access token and rejects a bad token', async () => {
  const login = await (await call('POST', '/api/v1/auth/login', { body: { email: 'ep@example.com', password: 'correct horse' } })).json();
  const res = await run(['POST', '/api/v1/auth/refresh', { body: { refreshToken: login.refreshToken } }, 200]);
  assert.equal(typeof (await res.json()).accessToken, 'string');
  await run(['POST', '/api/v1/auth/refresh', { body: { refreshToken: login.accessToken } }, 401]);
});

test('POST /api/v1/auth/logout revokes the refresh token and rejects a missing one', async () => {
  const login = await (await call('POST', '/api/v1/auth/login', { body: { email: 'ep@example.com', password: 'correct horse' } })).json();
  await run(['POST', '/api/v1/auth/logout', { body: { refreshToken: login.refreshToken } }, 204]);
  await run(['POST', '/api/v1/auth/refresh', { body: { refreshToken: login.refreshToken } }, 401]);
  await run(['POST', '/api/v1/auth/logout', { body: {} }, 400]);
});

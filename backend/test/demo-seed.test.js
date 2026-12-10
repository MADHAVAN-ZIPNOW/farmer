import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { createApp } from '../src/app.js';
import { createRevocationStore } from '../src/tokens.js';
import { createUserStore } from '../src/users.js';
import { DEMO_FARMERS, DEMO_HISTORY, DEMO_LOGIN_PHRASE, DEMO_POSTS } from '../src/demo-data.js';

const run = promisify(execFile);
const script = fileURLToPath(new URL('../scripts/demo-seed.js', import.meta.url));
const jwt = { accessSecret: 'a'.repeat(32), refreshSecret: 'r'.repeat(32), accessTtlSeconds: 900, refreshTtlSeconds: 604_800 };
const recordCount = DEMO_FARMERS.reduce((sum, farmer) => sum + farmer.records.length, 0);

let server;
let base;

before(async () => {
  const auth = { jwt, revocations: createRevocationStore(), users: createUserStore() };
  server = createApp({ auth }).listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

const getJson = async (path, token) => {
  const res = await fetch(base + path, { headers: token ? { authorization: `Bearer ${token}` } : {} });
  return { status: res.status, body: await res.json() };
};

async function login(email) {
  const res = await fetch(`${base}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password: DEMO_LOGIN_PHRASE }),
  });
  assert.equal(res.status, 200);
  return (await res.json()).accessToken;
}

test('seed:demo fills a fresh API and each farmer sees only their own records', async () => {
  const { stdout } = await run(process.execPath, [script, base]);
  assert.ok(stdout.includes(`${DEMO_FARMERS.length} accounts, ${recordCount} new farm records`), stdout);
  await Promise.all(DEMO_FARMERS.map(async (farmer) => {
    const { status, body } = await getJson('/api/v1/farm-records', await login(farmer.email));
    assert.equal(status, 200);
    assert.equal(body.total, farmer.records.length);
  }));
  assert.equal((await getJson('/api/v1/knowledge-posts')).body.total, DEMO_POSTS.length);
  assert.equal((await getJson('/api/v1/family-history')).body.total, DEMO_HISTORY.length);
});

test('running seed:demo again does not duplicate records or posts', async () => {
  const { stdout } = await run(process.execPath, [script, base]);
  assert.ok(stdout.includes('0 new farm records'), stdout);
  const { body } = await getJson('/api/v1/farm-records', await login(DEMO_FARMERS[0].email));
  assert.equal(body.total, DEMO_FARMERS[0].records.length);
  assert.equal((await getJson('/api/v1/knowledge-posts')).body.total, DEMO_POSTS.length);
});

test('seed:demo exits with an error when no API answers', async () => {
  await assert.rejects(run(process.execPath, [script, 'http://127.0.0.1:1']), (error) => {
    assert.equal(error.code, 1);
    assert.match(error.stderr, /No FarmerApp API answering/);
    return true;
  });
});

const runner = fileURLToPath(new URL('../scripts/demo-run.js', import.meta.url));

test('demo:run walks the whole demo script with no errors and can be repeated', async () => {
  await run(process.execPath, [script, base]);
  const first = await run(process.execPath, [runner, base]);
  assert.match(first.stdout, /Demo script finished with no errors/);
  const second = await run(process.execPath, [runner, base]);
  assert.match(second.stdout, /Demo script finished with no errors/);
  const { body } = await getJson('/api/v1/farm-records', await login(DEMO_FARMERS[0].email));
  assert.equal(body.total, DEMO_FARMERS[0].records.length);
});

test('demo:run exits with an error when no API answers', async () => {
  await assert.rejects(run(process.execPath, [runner, 'http://127.0.0.1:1']), (error) => error.code === 1);
});

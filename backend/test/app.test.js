import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';

let server;
let base;

before(async () => {
  server = createApp().listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

const post = (path, body, raw = false) => fetch(base + path, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: raw ? body : JSON.stringify(body),
});

test('GET /health succeeds', async () => {
  const res = await fetch(`${base}/health`);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { status: 'ok' });
  assert.equal(res.headers.get('x-powered-by'), null);
});

test('GET unknown route returns 404', async () => {
  const res = await fetch(`${base}/nope`);
  assert.equal(res.status, 404);
  assert.equal((await res.json()).error.message, 'Not found');
});

test('POST /api/irrigation/advice succeeds', async () => {
  const res = await post('/api/irrigation/advice', { crop: 'wheat', areaHectares: 1, rainfallMm7d: 5, avgTempC: 25 });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { crop: 'wheat', demandMm: 25, deficitMm: 20, litres: 200_000, irrigate: true });
});

test('POST /api/irrigation/advice fails with 400 on invalid input', async () => {
  const res = await post('/api/irrigation/advice', { crop: 'wheat', areaHectares: -1, rainfallMm7d: 5, avgTempC: 25 });
  assert.equal(res.status, 400);
  assert.match((await res.json()).error.message, /areaHectares/);
  assert.equal((await post('/api/irrigation/advice', {})).status, 400);
});

test('POST /api/harvest/estimate succeeds', async () => {
  const res = await post('/api/harvest/estimate', { crop: 'potato', plantingDate: '2026-04-01' });
  assert.equal(res.status, 200);
  assert.equal((await res.json()).harvestDate, '2026-06-30');
});

test('POST /api/harvest/estimate fails with 400 on invalid input', async () => {
  const res = await post('/api/harvest/estimate', { crop: 'potato', plantingDate: 'tomorrow' });
  assert.equal(res.status, 400);
  assert.match((await res.json()).error.message, /plantingDate/);
});

test('malformed JSON and oversized bodies are rejected', async () => {
  const bad = await post('/api/harvest/estimate', '{oops', true);
  assert.equal(bad.status, 400);
  assert.match((await bad.json()).error.message, /valid JSON/);
  const big = await post('/api/harvest/estimate', JSON.stringify({ crop: 'x'.repeat(20_000) }), true);
  assert.equal(big.status, 413);
});

test('every error uses the {error:{code,message}} shape with a stable code', async () => {
  const cases = [
    [await fetch(`${base}/nope`), 404, 'not_found'],
    [await post('/api/irrigation/advice', {}), 400, 'validation_error'],
    [await post('/api/irrigation/advice', '{bad', true), 400, 'invalid_json'],
    [await post('/api/irrigation/advice', JSON.stringify({ pad: 'x'.repeat(20_000) }), true), 413, 'payload_too_large'],
  ];
  const bodies = await Promise.all(cases.map(([res]) => res.json()));
  for (const [i, [res, status, code]] of cases.entries()) {
    assert.equal(res.status, status);
    const body = bodies[i];
    assert.deepEqual(Object.keys(body), ['error']);
    assert.deepEqual(Object.keys(body.error).sort(), ['code', 'message']);
    assert.equal(body.error.code, code);
    assert.equal(typeof body.error.message, 'string');
  }
});

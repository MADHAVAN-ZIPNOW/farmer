import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { SECRET, asUser } from './auth-helper.js';

let server;
let base;

before(async () => {
  server = createApp({ jwtAccessSecret: SECRET }).listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

const send = (method, path, body) => fetch(`${base}${path}`, {
  method, headers: { 'content-type': 'application/json', ...asUser() }, body: body === undefined ? undefined : JSON.stringify(body),
});
const record = {
  crop: 'Rice', region: 'Kuttanad', productionQuantity: 10, productionUnit: 'quintal', landSize: 1, landUnit: 'hectare',
  income: 20000, fertilizers: ['urea'], problems: ['stem borer'],
};

test('a farm record flows into research aggregates and community learning, and leaves them when deleted', async () => {
  const created = await (await send('POST', '/api/v1/farm-records', record)).json();

  const aggregates = await (await send('GET', '/api/v1/research/aggregates?region=kuttanad')).json();
  assert.equal(aggregates.totalRecords, 1);
  assert.equal(aggregates.items[0].crop, 'rice');

  const learning = await (await send('GET', '/api/v1/community/learning?region=kuttanad&problem=stem%20borer')).json();
  assert.equal(learning.total, 1);
  assert.equal(learning.items[0].id, created.id);

  assert.equal((await send('DELETE', `/api/v1/farm-records/${created.id}`)).status, 204);
  assert.equal((await send('GET', `/api/v1/farm-records/${created.id}`)).status, 404);
  assert.equal((await (await send('GET', '/api/v1/research/aggregates')).json()).totalRecords, 0);
  assert.equal((await (await send('GET', '/api/v1/community/learning?region=kuttanad')).json()).total, 0);
});

test('every v1 collection starts empty and rejects an unknown id or an oversized body without leaking details', async () => {
  const paths = ['knowledge-posts', 'family-history', 'farm-records'];
  const totals = await Promise.all(paths.map(async (p) => (await (await send('GET', `/api/v1/${p}`)).json()).total));
  assert.deepEqual(totals, [0, 0, 0]);
  assert.equal((await send('PUT', '/api/v1/farm-records/9999', record)).status, 404);
  assert.equal((await send('DELETE', '/api/v1/farm-records/9999')).status, 404);
  const big = await send('POST', '/api/v1/farm-records', { ...record, notes: 'x'.repeat(20000) });
  assert.equal(big.status, 413);
  assert.deepEqual(await big.json(), { error: { code: 'payload_too_large', message: 'Request body too large' } });
});

test('unsupported methods on v1 routes return the JSON 404', async () => {
  const res = await send('PATCH', '/api/v1/farm-records/1', {});
  assert.equal(res.status, 404);
  assert.deepEqual(await res.json(), { error: { code: 'not_found', message: 'Not found' } });
});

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

const post = (body) => fetch(`${base}/api/v1/farm-records`, {
  method: 'POST', headers: { 'content-type': 'application/json', ...asUser() }, body: JSON.stringify(body),
});
const get = (query) => fetch(`${base}/api/v1/community/learning${query}`);
const record = {
  crop: 'Rice', region: 'Kuttanad', productionQuantity: 10, productionUnit: 'quintal', landSize: 1, landUnit: 'hectare',
  income: 20000, fertilizers: ['neem cake'], problems: ['stem borer'], notes: 'Neem spray worked',
};

test('GET requires a region', async () => {
  const res = await get('');
  assert.equal(res.status, 400);
  assert.deepEqual(await res.json(), { error: { code: 'validation_error', message: 'region is required' } });
});

test('GET returns an empty page when the region has no records', async () => {
  assert.deepEqual(await (await get('?region=nowhere')).json(), { total: 0, limit: 20, offset: 0, items: [] });
});

test('GET returns similar records from the same region, best match first, without income', async () => {
  await post({ ...record, crop: 'banana', problems: ['drought'] });
  await post({ ...record, problems: ['leaf blast'] });
  await post({ ...record, problems: ['Stem  borer'] });
  await post({ ...record, region: 'Punjab' });
  const body = await (await get('?region=KUTTANAD&crop=rice&problem=stem%20borer')).json();
  assert.equal(body.total, 2);
  assert.deepEqual(body.items.map((r) => r.matchedOn), [['crop', 'problem'], ['crop']]);
  assert.ok(body.items.every((r) => r.region === 'kuttanad' && !('income' in r)));
  assert.equal(body.items[0].notes, 'Neem spray worked');
});

test('GET matches on a weather problem alone and on region alone', async () => {
  const weather = await (await get('?region=kuttanad&problem=drought')).json();
  assert.deepEqual(weather.items.map((r) => [r.crop, r.matchedOn]), [['banana', ['problem']]]);
  assert.equal((await (await get('?region=kuttanad')).json()).total, 3);
});

test('GET pages results and rejects invalid query values', async () => {
  const page = await (await get('?region=kuttanad&limit=1&offset=1')).json();
  assert.equal(page.items.length, 1);
  assert.equal(page.total, 3);
  const queries = ['region=a&region=b', 'region=a&crop=b&crop=c', 'region=a&limit=0', 'region=a&limit=101',
    'region=a&offset=-1', `region=${'x'.repeat(81)}`, `region=a&problem=${'x'.repeat(81)}`];
  const statuses = await Promise.all(queries.map(async (q) => (await get(`?${q}`)).status));
  assert.deepEqual(statuses, queries.map(() => 400));
});

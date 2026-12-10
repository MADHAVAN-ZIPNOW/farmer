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

const get = (query) => fetch(`${base}/api/v1/weather-plans${query}`);
const record = {
  crop: 'rice', region: 'Kuttanad', productionQuantity: 10, productionUnit: 'quintal', landSize: 1, landUnit: 'hectare',
  income: 20000, fertilizers: [], problems: ['stem borer'], notes: '',
};

test('GET derives the season from the date and plans crops with harvest dates', async () => {
  const res = await get('?region=Kuttanad&date=2026-07-01');
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.season, 'kharif');
  assert.deepEqual(body.crops.map((c) => c.crop), ['rice', 'maize', 'soybean']);
  assert.equal(body.crops[0].harvestDate, '2026-10-29');
  assert.equal(body.crops[0].weeklyWaterMm, 50);
  assert.ok(body.actions.length > 0);
});

test('GET honours an explicit season and includes problems reported in the region', async () => {
  await Promise.all([record, record].map((r) => fetch(`${base}/api/v1/farm-records`, {
    method: 'POST', headers: { 'content-type': 'application/json', ...asUser() }, body: JSON.stringify(r),
  })));
  const body = await (await get('?region=kuttanad&date=2026-01-10&season=KHARIF')).json();
  assert.equal(body.season, 'kharif');
  assert.deepEqual(body.crops[0].reportedProblems, [{ problem: 'stem borer', reports: 2 }]);
  assert.deepEqual(body.crops[1].reportedProblems, []);
  assert.deepEqual((await (await get('?region=x&date=2026-12-01')).json()).crops.map((c) => c.crop), ['wheat', 'potato']);
});

test('GET rejects missing or invalid values', async () => {
  const queries = ['', 'region=a', 'date=2026-07-01', 'region=a&date=2026-02-30', 'region=a&date=07/01/2026',
    'region=a&date=2026-07-01&season=winter', 'region=a&region=b&date=2026-07-01', `region=${'x'.repeat(81)}&date=2026-07-01`];
  const statuses = await Promise.all(queries.map(async (q) => (await get(`?${q}`)).status));
  assert.deepEqual(statuses, queries.map(() => 400));
});

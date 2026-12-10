import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { SECRET, asUser } from './auth-helper.js';

let server;
let base;
const url = '/api/v1/research/aggregates';

before(async () => {
  server = createApp({ jwtAccessSecret: SECRET }).listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

const post = (body) => fetch(`${base}/api/v1/farm-records`, {
  method: 'POST', headers: { 'content-type': 'application/json', ...asUser() }, body: JSON.stringify(body),
});
const get = (query = '') => fetch(`${base}${url}${query}`);
const record = {
  crop: 'Rice', region: 'Punjab', productionQuantity: 10, productionUnit: 'quintal', landSize: 1, landUnit: 'hectare',
  income: 20000, fertilizers: ['urea'], problems: ['stem borer'],
};

test('GET returns an empty summary when there are no records', async () => {
  assert.deepEqual(await (await get()).json(), { totalRecords: 0, groups: 0, items: [] });
});

test('GET groups by region and crop with unit-normalised averages', async () => {
  await post(record);
  await post({ ...record, productionQuantity: 3, productionUnit: 'tonne', landSize: 2, income: 40000, fertilizers: ['urea', 'dap'], problems: [] });
  await post({ ...record, region: undefined, crop: 'wheat', productionQuantity: 400, productionUnit: 'kg', landUnit: 'acre', income: 0, fertilizers: [], problems: [] });
  const body = await (await get()).json();
  assert.equal(body.totalRecords, 3);
  assert.deepEqual(body.items.map((g) => [g.region, g.crop]), [['punjab', 'rice'], ['unspecified', 'wheat']]);
  const rice = body.items[0];
  assert.equal(rice.recordCount, 2);
  assert.equal(rice.totalLandHectares, 3);
  assert.equal(rice.productivityKgPerHectare, 1333.33);
  assert.equal(rice.incomePerHectare, 20000);
  assert.deepEqual(rice.fertilizers, [{ name: 'urea', records: 2, share: 1 }, { name: 'dap', records: 1, share: 0.5 }]);
  assert.deepEqual(rice.problems, [{ name: 'stem borer', records: 1, share: 0.5 }]);
  assert.equal(body.items[1].productivityKgPerHectare, 988.42);
});

test('GET filters by crop and region and limits the top lists', async () => {
  assert.equal((await (await get('?crop=WHEAT')).json()).groups, 1);
  assert.equal((await (await get('?region=punjab&crop=wheat')).json()).groups, 0);
  const limited = await (await get('?region=Punjab&top=1')).json();
  assert.equal(limited.items[0].fertilizers.length, 1);
});

test('GET rejects invalid query values with 400', async () => {
  const queries = ['top=0', 'top=21', 'top=abc', 'crop=a&crop=b', 'region=a&region=b'];
  const statuses = await Promise.all(queries.map(async (q) => (await get(`?${q}`)).status));
  assert.deepEqual(statuses, queries.map(() => 400));
});

test('POST farm-records rejects an over-long region', async () => {
  assert.equal((await post({ ...record, region: 'x'.repeat(81) })).status, 400);
});

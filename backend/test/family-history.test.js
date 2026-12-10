import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';

let server;
let base;
const url = '/api/v1/family-history';

before(async () => {
  server = createApp().listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

const post = (body, raw = false) => fetch(base + url, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: raw ? body : JSON.stringify(body),
});
const get = (query = '') => fetch(`${base}${url}${query}`);
const valid = {
  type: 'struggle', title: 'Drought of 1987', crop: 'Millet', year: 1987, rememberedBy: 'Grandfather',
  description: 'Rains failed for two seasons and half of the seed stock was lost before sowing.',
};

test('GET lists an empty collection', async () => {
  assert.deepEqual(await (await get()).json(), { total: 0, limit: 20, offset: 0, items: [] });
});

test('POST creates an entry and GET filters by type, crop, year and paging', async () => {
  const res = await post(valid);
  assert.equal(res.status, 201);
  const created = await res.json();
  assert.equal(created.crop, 'millet');
  assert.equal(created.year, 1987);
  assert.ok(created.id && created.createdAt);
  await post({ type: 'Lesson', title: 'Save seed early', description: 'Keep a third of the seed in reserve.' });

  const byType = await (await get('?type=STRUGGLE')).json();
  assert.deepEqual(byType.items.map((e) => e.id), [created.id]);
  assert.equal((await (await get('?crop=millet')).json()).total, 1);
  assert.equal((await (await get('?year=1987')).json()).total, 1);
  assert.equal((await (await get('?year=1990')).json()).total, 0);
  const lesson = (await (await get('?type=lesson')).json()).items[0];
  assert.equal(lesson.crop, null);
  assert.equal(lesson.year, null);
  const paged = await (await get('?limit=1&offset=1')).json();
  assert.equal(paged.total, 2);
  assert.equal(paged.items[0].id, created.id);
});

test('POST rejects invalid input with 400', async () => {
  const bad = [{}, { ...valid, title: '' }, { ...valid, type: 'story' }, { ...valid, description: 'x'.repeat(4001) },
    { ...valid, year: 1800 }, { ...valid, year: 3000 }, { ...valid, year: 'soon' }, { ...valid, crop: 5 }, [valid]];
  const statuses = await Promise.all(bad.map(async (body) => (await post(body)).status));
  assert.deepEqual(statuses, bad.map(() => 400));
  assert.equal((await post('{oops', true)).status, 400);
});

test('GET rejects invalid query values with 400', async () => {
  const queries = ['type=story', 'limit=0', 'limit=101', 'offset=-1', 'limit=abc', 'year=1800', 'year=1&year=2', 'crop=a&crop=b'];
  const statuses = await Promise.all(queries.map(async (q) => (await get(`?${q}`)).status));
  assert.deepEqual(statuses, queries.map(() => 400));
});

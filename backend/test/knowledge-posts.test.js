import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';

let server;
let base;
const url = '/api/v1/knowledge-posts';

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
  title: 'Neem oil spray', problem: 'Aphids', replaces: 'pesticide', crop: 'Tomato',
  description: 'Mix 5 ml neem oil and 1 ml soap in a litre of water and spray in the evening.',
};

test('GET lists an empty collection', async () => {
  assert.deepEqual(await (await get()).json(), { total: 0, limit: 20, offset: 0, items: [] });
});

test('POST creates a post and GET filters by problem, type, crop and paging', async () => {
  const res = await post(valid);
  assert.equal(res.status, 201);
  const created = await res.json();
  assert.equal(created.problem, 'aphids');
  assert.equal(created.crop, 'tomato');
  assert.ok(created.id && created.createdAt);
  await post({ ...valid, title: 'Compost tea', problem: 'Low  nitrogen', replaces: 'fertilizer', crop: undefined });

  const byProblem = await (await get('?problem=APHIDS')).json();
  assert.deepEqual(byProblem.items.map((p) => p.id), [created.id]);
  const byType = await (await get('?replaces=fertilizer')).json();
  assert.equal(byType.total, 1);
  assert.equal(byType.items[0].crop, null);
  assert.equal((await (await get('?crop=tomato')).json()).total, 1);
  const paged = await (await get('?limit=1&offset=1')).json();
  assert.equal(paged.total, 2);
  assert.equal(paged.items[0].id, created.id);
  assert.equal((await (await get('?problem=nothing')).json()).items.length, 0);
});

test('POST rejects invalid input with 400', async () => {
  const bad = [{}, { ...valid, title: '' }, { ...valid, replaces: 'seed' }, { ...valid, description: 'x'.repeat(4001) },
    { ...valid, problem: 5 }, [valid]];
  const statuses = await Promise.all(bad.map(async (body) => (await post(body)).status));
  assert.deepEqual(statuses, bad.map(() => 400));
  assert.equal((await post('{oops', true)).status, 400);
});

test('GET rejects invalid query values with 400', async () => {
  const queries = ['replaces=seed', 'limit=0', 'limit=101', 'offset=-1', 'limit=abc', 'problem=a&problem=b'];
  const statuses = await Promise.all(queries.map(async (q) => (await get(`?${q}`)).status));
  assert.deepEqual(statuses, queries.map(() => 400));
});

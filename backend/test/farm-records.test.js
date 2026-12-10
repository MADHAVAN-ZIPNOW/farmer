import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { SECRET, asUser } from './auth-helper.js';
import { signToken } from '../src/auth.js';

let server;
let base;
const url = '/api/v1/farm-records';

before(async () => {
  server = createApp({ jwtAccessSecret: SECRET }).listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

const send = (method, path, body, raw = false, headers = asUser()) => fetch(base + path, {
  method,
  headers: { 'content-type': 'application/json', ...headers },
  body: body === undefined ? undefined : (raw ? body : JSON.stringify(body)),
});
const valid = {
  crop: 'Rice', productionQuantity: 1200, productionUnit: 'kg', landSize: 2.5, landUnit: 'acre', income: 36000,
  fertilizers: ['Urea', 'urea', 'DAP'], problems: ['Stem borer'], notes: 'Late rains.',
};

test('GET lists an empty collection', async () => {
  assert.deepEqual(await (await send('GET', url)).json(), { total: 0, limit: 20, offset: 0, items: [] });
});

test('POST, GET, PUT and DELETE a record', async () => {
  const res = await send('POST', url, valid);
  assert.equal(res.status, 201);
  const created = await res.json();
  assert.equal(created.crop, 'rice');
  assert.deepEqual(created.fertilizers, ['urea', 'dap']);
  assert.equal(created.landSize, 2.5);

  assert.deepEqual(await (await send('GET', `${url}/${created.id}`)).json(), created);
  assert.equal((await (await send('GET', `${url}?crop=RICE`)).json()).total, 1);
  assert.equal((await (await send('GET', `${url}?crop=wheat`)).json()).total, 0);

  const put = await send('PUT', `${url}/${created.id}`, { ...valid, crop: 'Wheat', income: 0, problems: [], notes: '' });
  assert.equal(put.status, 200);
  const updated = await put.json();
  assert.equal(updated.id, created.id);
  assert.equal(updated.createdAt, created.createdAt);
  assert.equal(updated.crop, 'wheat');
  assert.equal(updated.notes, null);
  assert.deepEqual(updated.problems, []);

  assert.equal((await send('DELETE', `${url}/${created.id}`)).status, 204);
  assert.equal((await send('GET', `${url}/${created.id}`)).status, 404);
  assert.equal((await send('DELETE', `${url}/${created.id}`)).status, 404);
  assert.equal((await send('PUT', `${url}/${created.id}`, valid)).status, 404);
});

test('GET pages newest first and malformed ids give 404', async () => {
  const a = await (await send('POST', url, { ...valid, crop: 'maize' })).json();
  await send('POST', url, { ...valid, crop: 'maize' });
  const page = await (await send('GET', `${url}?crop=maize&limit=1&offset=1`)).json();
  assert.equal(page.total, 2);
  assert.equal(page.items[0].id, a.id);
  assert.equal((await send('GET', `${url}/not-an-id`)).status, 404);
});

test('POST and PUT reject invalid input with 400', async () => {
  const bad = [{}, [valid], { ...valid, crop: '' }, { ...valid, productionQuantity: -1 }, { ...valid, productionQuantity: '5' },
    { ...valid, landSize: 0 }, { ...valid, productionUnit: 'bag' }, { ...valid, landUnit: 'mile' },
    { ...valid, fertilizers: 'urea' }, { ...valid, problems: [''] }, { ...valid, problems: Array(21).fill('a') },
    { ...valid, notes: 'x'.repeat(2001) }];
  const created = await (await send('POST', url, valid)).json();
  const statuses = await Promise.all(bad.flatMap((body) => [
    send('POST', url, body).then((r) => r.status),
    send('PUT', `${url}/${created.id}`, body).then((r) => r.status),
  ]));
  assert.deepEqual(statuses, statuses.map(() => 400));
  assert.equal((await send('POST', url, '{oops', true)).status, 400);
});

test('land size must be a number above 0', async () => {
  const rejected = [-0.5, 0, -0, '2', null, true, [], 1e13];
  const missing = { ...valid };
  delete missing.landSize;
  const statuses = await Promise.all([...rejected.map((landSize) => ({ ...valid, landSize })), missing]
    .map((body) => send('POST', url, body).then((r) => r.status)));
  assert.deepEqual(statuses, statuses.map(() => 400));
  const res = await send('POST', url, { ...valid, landSize: 0.01 });
  assert.equal(res.status, 201);
  assert.equal((await res.json()).landSize, 0.01);
  const error = await (await send('POST', url, { ...valid, landSize: 0 })).json();
  assert.match(JSON.stringify(error), /landSize/);
});

test('GET rejects invalid query values with 400', async () => {
  const queries = ['limit=0', 'limit=101', 'offset=-1', 'limit=abc', 'crop=a&crop=b'];
  const statuses = await Promise.all(queries.map(async (q) => (await send('GET', `${url}?${q}`)).status));
  assert.deepEqual(statuses, queries.map(() => 400));
});

test('only the owner can edit or delete a record; others get 403 and the record is unchanged', async () => {
  const created = await (await send('POST', url, valid)).json();
  assert.equal(created.ownerId, 'farmer-1');
  const other = asUser('farmer-2');

  assert.equal((await send('PUT', `${url}/${created.id}`, { ...valid, crop: 'wheat' }, false, other)).status, 403);
  const denied = await send('DELETE', `${url}/${created.id}`, undefined, false, other);
  assert.equal(denied.status, 403);
  assert.deepEqual(await denied.json(), { error: { code: 'forbidden', message: 'You can only change your own farm records' } });
  assert.deepEqual(await (await send('GET', `${url}/${created.id}`)).json(), created);
  assert.equal((await send('GET', `${url}/${created.id}`, undefined, false, other)).status, 404);
  assert.equal((await (await send('GET', url, undefined, false, other)).json()).total, 0);

  const put = await send('PUT', `${url}/${created.id}`, { ...valid, crop: 'wheat', ownerId: 'farmer-2' });
  assert.equal(put.status, 200);
  assert.equal((await put.json()).ownerId, 'farmer-1');
  assert.equal((await send('DELETE', `${url}/${created.id}`)).status, 204);
});

test('writes need a valid, unexpired bearer token signed with the access secret', async () => {
  const created = await (await send('POST', url, valid)).json();
  const [header, payload, signature] = asUser().authorization.slice(7).split('.');
  const claims = Buffer.from(JSON.stringify({ sub: 'farmer-1', exp: 9999999999 })).toString('base64url');
  const bearer = (token) => ({ authorization: `Bearer ${token}` });
  const headers = [{}, { authorization: 'Basic abc' }, bearer('nonsense'), bearer(`${header}.${claims}.${signature}`),
    bearer(`${header}.${payload}.`), bearer(signToken('farmer-1', SECRET, -10)), bearer(signToken('farmer-1', 'another-secret'))];
  const calls = headers.flatMap((h) => [['POST', url], ['PUT', `${url}/${created.id}`], ['DELETE', `${url}/${created.id}`]]
    .map(([method, path]) => send(method, path, valid, false, h)));
  for (const res of await Promise.all(calls)) {
    assert.equal(res.status, 401);
    assert.equal(res.headers.get('www-authenticate'), 'Bearer');
  }
  assert.equal((await send('GET', url, undefined, false, {})).status, 401);
  assert.equal((await send('GET', `${url}/${created.id}`, undefined, false, {})).status, 401);
});

test('an app without an access secret rejects every write', async () => {
  const bare = createApp().listen(0);
  await new Promise((resolve) => bare.once('listening', resolve));
  try {
    const res = await fetch(`http://127.0.0.1:${bare.address().port}${url}`, {
      method: 'POST', headers: { 'content-type': 'application/json', ...asUser() }, body: JSON.stringify(valid),
    });
    assert.equal(res.status, 401);
  } finally {
    bare.close();
  }
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { VILLAGES, seedVillages } from '../src/seed.js';
import { loadMigrations, migrateUp } from '../src/migrate.js';

test('seed villages cover at least two regions and are unique and valid', () => {
  assert.ok(new Set(VILLAGES.map((v) => v.region)).size >= 2, 'two or more regions');
  assert.ok(VILLAGES.length >= 2);
  const keys = VILLAGES.map((v) => `${v.region}/${v.name}`);
  assert.equal(new Set(keys).size, keys.length, 'no duplicate region and name');
  for (const { name, region } of VILLAGES) {
    for (const value of [name, region]) assert.ok(value === value.trim() && value.length >= 1 && value.length <= 100);
  }
});

test('seedVillages sends every village as parallel arrays and reports new rows', async () => {
  const calls = [];
  const client = { query: (sql, params) => { calls.push({ sql, params }); return Promise.resolve({ rowCount: 2 }); } };
  assert.equal(await seedVillages(client, VILLAGES.slice(0, 2)), 2);
  assert.match(calls[0].sql, /ON CONFLICT \(region, name\) DO NOTHING/);
  assert.deepEqual(calls[0].params, [[VILLAGES[0].name, VILLAGES[1].name], [VILLAGES[0].region, VILLAGES[1].region]]);
});

// Needs an empty PostgreSQL database: TEST_DATABASE_URL is the URL of a database you can wipe
const url = process.env.TEST_DATABASE_URL;

test('seeding twice inserts villages once', { skip: !url && 'TEST_DATABASE_URL not set' }, async () => {
  const { default: pg } = await import('pg');
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    await migrateUp(client, await loadMigrations());
    assert.equal(await seedVillages(client), VILLAGES.length);
    assert.equal(await seedVillages(client), 0, 'second run adds nothing');
    const { rows } = await client.query('SELECT count(DISTINCT region)::int AS regions FROM villages');
    assert.ok(rows[0].regions >= 2);
  } finally {
    await client.end();
  }
});

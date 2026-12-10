import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import pg from 'pg';
import { loadMigrations, migrateUp, migrateDown } from '../src/migrate.js';

test('loadMigrations: every shipped migration has up and down SQL, in order', async () => {
  const migrations = await loadMigrations();
  assert.ok(migrations.length >= 1);
  assert.deepEqual(migrations.map((m) => m.version), [...migrations.map((m) => m.version)].sort());
  for (const m of migrations) assert.ok(m.up.trim() && m.down.trim());
});

test('loadMigrations: a missing down file is rejected', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'mig-'));
  writeFileSync(join(dir, '001_a.up.sql'), 'SELECT 1');
  await assert.rejects(loadMigrations(dir), /needs both/);
});

test('migrateDown: rejects an invalid step count', async () => {
  await assert.rejects(migrateDown({}, 0), /positive integer/);
});

const AMOUNT_COLUMNS = ['production_quantity', 'income', 'fertilizer_amount', 'pesticide_amount'];

test('season_figures migration constrains every amount to >= 0', async () => {
  const m = (await loadMigrations()).find((x) => x.name === 'season_figures');
  for (const column of AMOUNT_COLUMNS) {
    assert.match(m.up, new RegExp(`CHECK \\(${column} >= 0\\)`));
  }
});

test('location_crop_season_indexes migration indexes village, region, crop and season', async () => {
  const m = (await loadMigrations()).find((x) => x.name === 'location_crop_season_indexes');
  for (const target of ['fields (region, village)', 'fields (village)', 'fields (lower(crop))', 'season_figures (season_year)']) {
    assert.ok(m.up.includes(`ON ${target}`), `${target} is indexed`);
  }
});

test('domain_crop_season_indexes migration indexes crop and season and is reversible', async () => {
  const m = (await loadMigrations()).find((x) => x.name === 'domain_crop_season_indexes');
  for (const [name, target] of [['production_records_season_year_idx', 'production_records (season_year)'],
    ['fertilizer_uses_crop_id_idx', 'fertilizer_uses (crop_id)'],
    ['pest_disease_incidents_crop_id_idx', 'pest_disease_incidents (crop_id)'],
    ['family_history_entries_crop_id_idx', 'family_history_entries (crop_id)']]) {
    assert.ok(m.up.includes(`CREATE INDEX ${name} ON ${target}`), `${target} is indexed`);
    assert.ok(m.down.includes(`DROP INDEX ${name};`), `${name} is dropped on rollback`);
  }
});

test('farm_domain_tables migration creates and drops every domain table', async () => {
  const m = (await loadMigrations()).find((x) => x.name === 'farm_domain_tables');
  for (const t of ['villages', 'farms', 'crops', 'production_records', 'fertilizer_uses',
    'pest_disease_incidents', 'natural_methods', 'knowledge_posts', 'family_history_entries']) {
    assert.ok(m.up.includes(`CREATE TABLE ${t} (`), `${t} is created`);
    assert.ok(m.down.includes(`DROP TABLE ${t};`), `${t} is dropped`);
  }
  assert.match(m.up, /land_size_ha numeric\(10, 2\) NOT NULL CONSTRAINT farms_land_size_positive CHECK \(land_size_ha > 0\)/);
});

test('farm_domain_tables migration constrains amounts, kinds and uniqueness', async () => {
  const m = (await loadMigrations()).find((x) => x.name === 'farm_domain_tables');
  for (const c of ['production_records_quantity_nonneg CHECK (quantity >= 0)',
    'production_records_income_nonneg CHECK (income >= 0)',
    'fertilizer_uses_amount_nonneg CHECK (amount_kg >= 0)',
    'pest_disease_incidents_pesticide_nonneg CHECK (pesticide_amount >= 0)',
    `CHECK (kind IN ('pest', 'disease'))`, 'UNIQUE (farm_id, crop_id, season_year)',
    'CREATE UNIQUE INDEX crops_name_key ON crops (lower(name))']) {
    assert.ok(m.up.includes(c), `${c} is defined`);
  }
});

test('village_links migration links and indexes every community table and is reversible', async () => {
  const m = (await loadMigrations()).find((x) => x.name === 'village_links');
  for (const t of ['users', 'production_records', 'pest_disease_incidents', 'knowledge_posts', 'family_history_entries']) {
    assert.ok(m.up.includes(`ALTER TABLE ${t} ADD COLUMN village_id uuid REFERENCES villages (id) ON DELETE SET NULL`), `${t} links to villages`);
    assert.ok(m.up.includes(`ON ${t} (village_id)`), `${t}.village_id is indexed`);
    assert.match(m.down, new RegExp(`ALTER TABLE ${t} DROP COLUMN village_id`), `${t} link is dropped on rollback`);
  }
});

// Needs an empty PostgreSQL database: TEST_DATABASE_URL is the URL of a database you can wipe
const url = process.env.TEST_DATABASE_URL;
const tables = async (client) => (await client.query(
  `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY 1`,
)).rows.map((r) => r.table_name);

test('migrations apply and roll back cleanly on an empty database', { skip: !url && 'TEST_DATABASE_URL not set' }, async () => {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    assert.deepEqual(await tables(client), [], 'test database must be empty');
    const all = (await loadMigrations()).map((m) => m.version);

    assert.deepEqual(await migrateUp(client), all);
    assert.deepEqual(await migrateUp(client), [], 'second run is a no-op');
    assert.deepEqual(await tables(client), ['crops', 'family_history_entries', 'farms', 'fertilizer_uses', 'fields', 'knowledge_posts',
      'natural_methods', 'pest_disease_incidents', 'production_records', 'records', 'refresh_tokens',
      'schema_migrations', 'season_figures', 'users', 'villages']);

    await assert.rejects(
      client.query(`INSERT INTO users (email, password_hash, display_name) VALUES ('A@x.io', 'h', 'A')`),
      /check constraint/, 'email must be lower case',
    );
    await client.query(`INSERT INTO users (email, password_hash, display_name) VALUES ('a@x.io', 'h', 'A')`);
    await assert.rejects(
      client.query(`INSERT INTO users (email, password_hash, display_name) VALUES ('a@x.io', 'h', 'B')`),
      /unique/,
    );

    const { rows: [field] } = await client.query(
      `INSERT INTO fields (owner_id, name, crop, area_ha) SELECT id, 'F', 'wheat', 1 FROM users RETURNING id`);
    const insert = (column, value) => client.query(
      `INSERT INTO season_figures (field_id, season_year, ${column}) VALUES ($1, 2026, $2)`, [field.id, value]);
    await Promise.all(AMOUNT_COLUMNS.map((column) => assert.rejects(
      insert(column, -0.01), new RegExp(`${column}_nonneg`), `${column} rejects negatives`)));
    await insert('income', 0);

    const addFarm = (size) => client.query(
      `INSERT INTO farms (owner_id, name, land_size_ha) SELECT id, 'Farm', $1 FROM users`, [size]);
    await Promise.all([0, -1].map((size) => assert.rejects(
      addFarm(size), /farms_land_size_positive/, `land size ${size} is rejected`)));
    await addFarm(0.01);

    const { rows: indexes } = await client.query(
      `SELECT indexname FROM pg_indexes WHERE schemaname = 'public'
       AND indexname ~ '^(fields_(region_village|village|crop)|season_figures_season_year)_idx$'`);
    assert.equal(indexes.length, 4, 'location, crop and season indexes exist');
    await assert.rejects(
      client.query(`UPDATE fields SET region = '  '`), /fields_region_len/, 'blank region is rejected');
    await client.query(`UPDATE fields SET region = 'Punjab', village = 'Khanna'`);

    const { rows: links } = await client.query(
      `SELECT conrelid::regclass::text AS tbl FROM pg_constraint
       WHERE contype = 'f' AND confrelid = 'villages'::regclass ORDER BY 1`);
    assert.deepEqual(links.map((r) => r.tbl), ['family_history_entries', 'farms', 'knowledge_posts',
      'pest_disease_incidents', 'production_records', 'users'], 'village foreign keys exist');
    const { rows: [village] } = await client.query(
      `INSERT INTO villages (name, region) VALUES ('Khanna', 'Punjab') RETURNING id`);
    await assert.rejects(
      client.query(`UPDATE users SET village_id = gen_random_uuid()`), /foreign key/, 'unknown village is rejected');
    await client.query(`UPDATE users SET village_id = $1`, [village.id]);
    await client.query(`DELETE FROM villages`);
    assert.equal((await client.query(`SELECT 1 FROM users WHERE village_id IS NULL`)).rowCount, 1,
      'deleting a village keeps its users');

    const { rows: [farm] } = await client.query(`SELECT id FROM farms LIMIT 1`);
    const { rows: [crop] } = await client.query(`INSERT INTO crops (name) VALUES ('Wheat') RETURNING id`);
    await assert.rejects(client.query(`INSERT INTO crops (name) VALUES ('WHEAT')`), /unique/, 'crop names are case-insensitive');
    const addRecord = (quantity, income) => client.query(
      `INSERT INTO production_records (farm_id, crop_id, season_year, quantity, income) VALUES ($1, $2, 2026, $3, $4)`,
      [farm.id, crop.id, quantity, income]);
    await assert.rejects(addRecord(-1, 0), /production_records_quantity_nonneg/);
    await assert.rejects(addRecord(1, -1), /production_records_income_nonneg/);
    await addRecord(10, null);
    await assert.rejects(addRecord(10, 5), /unique/, 'one record per farm, crop and season');
    const addFertilizer = (kg) => client.query(
      `INSERT INTO fertilizer_uses (farm_id, product, amount_kg, applied_on) VALUES ($1, 'Urea', $2, '2026-01-01')`, [farm.id, kg]);
    await assert.rejects(addFertilizer(-0.01), /fertilizer_uses_amount_nonneg/, 'negative fertilizer is rejected');
    await addFertilizer(0);
    const addPesticide = (amount) => client.query(
      `INSERT INTO pest_disease_incidents (farm_id, kind, name, pesticide_amount, noted_on) VALUES ($1, 'pest', 'Aphid', $2, '2026-01-01')`,
      [farm.id, amount]);
    await assert.rejects(addPesticide(-0.01), /pest_disease_incidents_pesticide_nonneg/, 'negative pesticide is rejected');
    await addPesticide(0);
    await addPesticide(null);
    await assert.rejects(client.query(
      `INSERT INTO pest_disease_incidents (farm_id, kind, name, noted_on) VALUES ($1, 'weed', 'x', '2026-01-01')`,
      [farm.id]), /check constraint/, 'kind is pest or disease');
    await client.query('DELETE FROM users');
    assert.equal((await client.query(`SELECT 1 FROM farms`)).rowCount, 0, 'deleting a user cascades to farms');
    assert.equal((await client.query(`SELECT 1 FROM production_records`)).rowCount, 0, 'and to their records');

    assert.deepEqual(await migrateDown(client, all.length), [...all].reverse());
    assert.deepEqual(await tables(client), ['schema_migrations']);
    assert.deepEqual(await migrateUp(client), all, 're-applies after a full rollback');
    await migrateDown(client, all.length);
  } finally {
    await client.query('DROP TABLE IF EXISTS schema_migrations');
    await client.end();
  }
});

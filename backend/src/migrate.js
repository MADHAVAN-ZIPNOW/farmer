import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const MIGRATIONS_DIR = fileURLToPath(new URL('../migrations', import.meta.url));
const FILE_PATTERN = /^(\d{3,})_([a-z0-9_]+)\.(up|down)\.sql$/;
// Arbitrary constant: serialises concurrent migrators with a session advisory lock.
const LOCK_ID = 7_426_201;

/** Reads migrations/NNN_name.{up,down}.sql, sorted by version. Every version needs both files. */
export async function loadMigrations(dir = MIGRATIONS_DIR) {
  const byVersion = new Map();
  const files = (await readdir(dir)).sort().map((file) => ({ file, match: FILE_PATTERN.exec(file) }));
  const sources = await Promise.all(files.filter((f) => f.match).map((f) => readFile(join(dir, f.file), 'utf8')));
  files.filter((f) => f.match).forEach(({ match }, i) => {
    const [, version, name, direction] = match;
    const entry = byVersion.get(version) ?? { version, name };
    if (entry.name !== name) throw new Error(`Migration ${version} has two different names`);
    entry[direction] = sources[i];
    byVersion.set(version, entry);
  });
  const migrations = [...byVersion.values()];
  for (const m of migrations) {
    if (!m.up || !m.down) throw new Error(`Migration ${m.version}_${m.name} needs both .up.sql and .down.sql`);
  }
  return migrations;
}

async function withLock(client, work) {
  await client.query('SELECT pg_advisory_lock($1)', [LOCK_ID]);
  try {
    return await work();
  } finally {
    await client.query('SELECT pg_advisory_unlock($1)', [LOCK_ID]);
  }
}

async function appliedVersions(client) {
  await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
    version text PRIMARY KEY, name text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now())`);
  const { rows } = await client.query('SELECT version FROM schema_migrations ORDER BY version');
  return rows.map((r) => r.version);
}

/** Runs each migration in its own transaction. `client` is a connected pg Client. */
async function runInTransaction(client, sql, record) {
  await client.query('BEGIN');
  try {
    await client.query(sql);
    await client.query(...record);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}

/** Applies every pending migration in order; returns the versions applied. */
export async function migrateUp(client, migrations) {
  const all = migrations ?? await loadMigrations();
  const result = await withLock(client, async () => {
    const done = new Set(await appliedVersions(client));
    const applied = [];
    for (const m of all.filter((x) => !done.has(x.version))) {
      // Migrations must run one at a time, in order.
      await runInTransaction(client, m.up, [ // eslint-disable-line no-await-in-loop
        'INSERT INTO schema_migrations (version, name) VALUES ($1, $2)', [m.version, m.name]]);
      applied.push(m.version);
    }
    return applied;
  });
  return result;
}

/** Rolls back the newest `steps` applied migrations (default 1); returns the versions reverted. */
export async function migrateDown(client, steps = 1, migrations) {
  if (!Number.isInteger(steps) || steps < 1) throw new Error('steps must be a positive integer');
  const all = migrations ?? await loadMigrations();
  const result = await withLock(client, async () => {
    const done = await appliedVersions(client);
    const reverted = [];
    for (const version of done.reverse().slice(0, steps)) {
      const m = all.find((x) => x.version === version);
      if (!m) throw new Error(`Applied migration ${version} has no files to roll back`);
      await runInTransaction(client, m.down, [ // eslint-disable-line no-await-in-loop
        'DELETE FROM schema_migrations WHERE version = $1', [version]]);
      reverted.push(version);
    }
    return reverted;
  });
  return result;
}

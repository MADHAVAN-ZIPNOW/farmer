import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { loadConfig, parseDuration } from '../src/config.js';

// Test inputs are generated per run so that no credential-shaped literal is stored in the repository.
const random = (bytes = 24) => randomBytes(bytes).toString('hex');
const secretA = random();
const secretB = random();
const providerKey = random(8);
const dbHost = `db-${random(4)}.invalid`;
const dbName = `app_${random(4)}`;

const valid = {
  DATABASE_URL: `postgres://${dbHost}:5432/${dbName}`,
  JWT_ACCESS_SECRET: secretA,
  JWT_REFRESH_SECRET: secretB,
  WEATHER_API_KEY: providerKey,
  NODE_ENV: 'development',
  PORT: '3000',
  JWT_ACCESS_TTL: '15m',
  JWT_REFRESH_TTL: '30d',
};

test('loads values from the environment', () => {
  const c = loadConfig(valid);
  assert.equal(c.port, 3000);
  assert.equal(c.jwt.accessTtlSeconds, 900);
  assert.equal(c.jwt.refreshTtlSeconds, 30 * 86400);
  assert.equal(c.weatherApiKey, providerKey);
});

test('reads custom lifetimes and port', () => {
  const c = loadConfig({ ...valid, PORT: '8080', JWT_ACCESS_TTL: '1h', JWT_REFRESH_TTL: '7d' });
  assert.equal(c.port, 8080);
  assert.equal(c.jwt.accessTtlSeconds, 3600);
  assert.equal(c.jwt.refreshTtlSeconds, 7 * 86400);
});

test('reports every missing variable at once, with no fallback values', () => {
  assert.throws(() => loadConfig({}), (e) =>
    ['DATABASE_URL', 'JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET', 'WEATHER_API_KEY', 'NODE_ENV', 'PORT',
      'JWT_ACCESS_TTL', 'JWT_REFRESH_TTL'].every((n) => e.message.includes(n)));
});

test('rejects short, identical secrets and bad values', () => {
  assert.throws(() => loadConfig({ ...valid, JWT_ACCESS_SECRET: 'short' }), /at least 32/);
  assert.throws(() => loadConfig({ ...valid, JWT_REFRESH_SECRET: valid.JWT_ACCESS_SECRET }), /different/);
  assert.throws(() => loadConfig({ ...valid, PORT: 'abc' }), /PORT/);
  assert.throws(() => loadConfig({ ...valid, DATABASE_URL: `mysql://${dbHost}/${dbName}` }), /DATABASE_URL/);
  assert.throws(() => loadConfig({ ...valid, JWT_ACCESS_TTL: '0m' }), /JWT_ACCESS_TTL/);
});

test('parseDuration rejects garbage', () => {
  assert.throws(() => parseDuration('X', '10 minutes'));
  assert.equal(parseDuration('X', '90s'), 90);
});

test('trims whitespace and treats blank values as missing', () => {
  const c = loadConfig({ ...valid, WEATHER_API_KEY: `  ${providerKey}  `, PORT: ' 4000 ' });
  assert.equal(c.weatherApiKey, providerKey);
  assert.equal(c.port, 4000);
  assert.throws(() => loadConfig({ ...valid, WEATHER_API_KEY: '   ' }), /WEATHER_API_KEY is required/);
  assert.throws(() => loadConfig({ ...valid, PORT: '' }), /PORT is required/);
});

test('rejects out-of-range ports and malformed lifetimes', () => {
  assert.throws(() => loadConfig({ ...valid, PORT: '0' }), /PORT/);
  assert.throws(() => loadConfig({ ...valid, PORT: '65536' }), /PORT/);
  assert.throws(() => loadConfig({ ...valid, PORT: '80.5' }), /PORT/);
  assert.throws(() => loadConfig({ ...valid, JWT_REFRESH_TTL: '-5d' }), /JWT_REFRESH_TTL/);
  assert.throws(() => loadConfig({ ...valid, JWT_REFRESH_TTL: '5w' }), /JWT_REFRESH_TTL/);
});

test('has no fallback values: every setting is required', () => {
  for (const name of ['NODE_ENV', 'PORT', 'JWT_ACCESS_TTL', 'JWT_REFRESH_TTL']) {
    const env = { ...valid };
    delete env[name];
    assert.throws(() => loadConfig(env), new RegExp(`${name} is required`));
  }
});

test('accepts postgresql:// URLs and custom NODE_ENV', () => {
  const url = `postgresql://${dbHost}/${dbName}`;
  const c = loadConfig({ ...valid, DATABASE_URL: url });
  assert.equal(c.databaseUrl, url);
  assert.equal(c.nodeEnv, 'development');
  assert.throws(() => loadConfig({ ...valid, NODE_ENV: '' }), /NODE_ENV is required/);
  assert.equal(loadConfig({ ...valid, NODE_ENV: 'production' }).nodeEnv, 'production');
});

test('returns a frozen config', () => {
  assert.ok(Object.isFrozen(loadConfig(valid)));
});

test('error message never echoes secret values', () => {
  // Generated per run so no credential-shaped literal is stored in the repository.
  const shortSecret = random(4);
  const sharedSecret = random();
  const rejects = (env, name, leaked) =>
    assert.throws(
      () => loadConfig(env),
      (e) => e.message.includes(name) && !e.message.includes(leaked),
    );
  assert.ok(shortSecret.length < 32 && sharedSecret.length >= 32);
  rejects({ ...valid, JWT_ACCESS_SECRET: shortSecret }, 'JWT_ACCESS_SECRET', shortSecret);
  rejects({ ...valid, JWT_REFRESH_SECRET: shortSecret }, 'JWT_REFRESH_SECRET', shortSecret);
  rejects({ ...valid, JWT_ACCESS_SECRET: sharedSecret, JWT_REFRESH_SECRET: sharedSecret }, 'different', sharedSecret);
});

test('source files contain no hard-coded credentials', () => {
  // Scans both the sources and these tests, so fixtures cannot reintroduce literals.
  const dirs = [new URL('../src/', import.meta.url), new URL('./', import.meta.url)];
  const patterns = [
    /postgres(ql)?:\/\/[^\s'"`$]+:[^\s'"`$@]+@/i,
    /(secret|api_?key|password|token)\w*\s*[:=]\s*['"`][^'"`\s]{8,}['"`]/i,
  ];
  for (const dir of dirs) {
    for (const file of readdirSync(dir).filter((f) => f.endsWith('.js'))) {
      const source = readFileSync(new URL(file, dir), 'utf8');
      for (const re of patterns) assert.ok(!re.test(source), `${file} matches ${re}`);
    }
  }
});

test('.env.example documents every variable and yields a loadable config', () => {
  const lines = readFileSync(new URL('../.env.example', import.meta.url), 'utf8')
    .split('\n')
    .filter((l) => /^[A-Z_]+=/.test(l));
  const env = Object.fromEntries(lines.map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
  for (const name of ['DATABASE_URL', 'JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET', 'WEATHER_API_KEY', 'NODE_ENV', 'PORT', 'JWT_ACCESS_TTL', 'JWT_REFRESH_TTL']) {
    assert.ok(name in env, `${name} missing from .env.example`);
  }
  // Secrets are intentionally blank in the template; fill them in as an operator would.
  Object.assign(env, { JWT_ACCESS_SECRET: secretA, JWT_REFRESH_SECRET: secretB, WEATHER_API_KEY: providerKey });
  assert.doesNotThrow(() => loadConfig(env));
});

test('every configuration value is read from the environment object, never from a fallback literal', () => {
  const source = readFileSync(new URL('../src/config.js', import.meta.url), 'utf8');
  // The only permitted fallback is the blank-string guard inside text().
  const fallbacks = [...source.matchAll(/(\|\||\?\?)\s*(['"`][^'"`]*['"`]|\d+)/g)].map((m) => m[0]);
  assert.deepEqual(fallbacks, ["?? ''"]);
  // process.env appears once, as the default argument of loadConfig, and nowhere else.
  assert.equal([...source.matchAll(/process\.env/g)].length, 1);
  for (const name of ['DATABASE_URL', 'JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET', 'JWT_ACCESS_TTL', 'JWT_REFRESH_TTL', 'WEATHER_API_KEY', 'PORT', 'NODE_ENV']) {
    assert.match(source, new RegExp(`(text|secret|duration)\\('${name}'\\)`));
  }
});

test('each environment value drives the loaded config', () => {
  const other = { DATABASE_URL: 'postgres://other:5432/x', WEATHER_API_KEY: random(8), JWT_ACCESS_TTL: '2h', JWT_REFRESH_TTL: '9d', PORT: '4321' };
  const c = loadConfig({ ...valid, ...other });
  assert.equal(c.databaseUrl, other.DATABASE_URL);
  assert.equal(c.weatherApiKey, other.WEATHER_API_KEY);
  assert.equal(c.jwt.accessTtlSeconds, 7200);
  assert.equal(c.jwt.refreshTtlSeconds, 9 * 86400);
  assert.equal(c.port, 4321);
});

test('server exits non-zero with a clear message when configuration is absent', () => {
  const result = spawnSync(process.execPath, ['src/server.js'], { env: { PATH: process.env.PATH }, encoding: 'utf8' });
  assert.equal(result.status, 1);
  for (const name of ['DATABASE_URL', 'JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET', 'WEATHER_API_KEY', 'JWT_ACCESS_TTL', 'JWT_REFRESH_TTL', 'PORT', 'NODE_ENV']) {
    assert.match(result.stdout, new RegExp(`"variable":"${name}"`));
  }
});

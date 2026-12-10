import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateJwtSecrets } from '../scripts/generate-secrets.js';
import { loadConfig } from '../src/config.js';

test('generated secrets are 64 hex characters and distinct', () => {
  const s = generateJwtSecrets();
  assert.match(s.JWT_ACCESS_SECRET, /^[0-9a-f]{64}$/);
  assert.match(s.JWT_REFRESH_SECRET, /^[0-9a-f]{64}$/);
  assert.notEqual(s.JWT_ACCESS_SECRET, s.JWT_REFRESH_SECRET);
});

test('every call returns new values and loadConfig accepts them', () => {
  const a = generateJwtSecrets();
  assert.notEqual(a.JWT_ACCESS_SECRET, generateJwtSecrets().JWT_ACCESS_SECRET);
  const c = loadConfig({ DATABASE_URL: 'postgres://localhost:5432/db', WEATHER_API_KEY: 'k', NODE_ENV: 'test', PORT: '3000', JWT_ACCESS_TTL: '15m', JWT_REFRESH_TTL: '30d', ...a });
  assert.equal(c.jwt.accessSecret, a.JWT_ACCESS_SECRET);
});

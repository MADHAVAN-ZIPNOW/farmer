import { loadConfig } from './config.js';
import { createApp } from './app.js';
import { createRevocationStore } from './tokens.js';
import pg from 'pg';
import { createPgUserStore, createUserStore } from './users.js';
import { createLogger } from './logger.js';

const logger = createLogger();

try {
  const config = loadConfig();
  logger.info('config_loaded');
  // A real database keeps accounts across restarts; without one (local dev) they live in memory.
  const hasDatabase = config.databaseUrl && !/^postgres(ql)?:\/\/([^/@]*@)?(localhost|127\.0\.0\.1)\b/.test(config.databaseUrl);
  const users = hasDatabase ? createPgUserStore(new pg.Pool({ connectionString: config.databaseUrl, max: 3 })) : createUserStore();
  logger.info(hasDatabase ? 'users_in_database' : 'users_in_memory');
  const auth = { jwt: config.jwt, revocations: createRevocationStore(), users };
  createApp({ auth }).listen(config.port, () => logger.info('server_started'));
} catch (error) {
  // Free-form error text is never logged because it could carry values. Only the names of the
  // offending environment variables are reported, and the logger drops anything but upper-case codes.
  const names = new Set(String(error.message).match(/^- [A-Z][A-Z0-9_]*(?= )/gm) ?? []);
  for (const entry of names) logger.error('startup_failed', { code: 'CONFIG_INVALID', variable: entry.slice(2) });
  if (names.size === 0) logger.error('startup_failed', { code: 'STARTUP_FAILED' });
  process.exitCode = 1;
}

import { loadConfig } from './config.js';
import { createApp } from './app.js';
import { createRevocationStore } from './tokens.js';
import { createUserStore } from './users.js';
import { createLogger } from './logger.js';

const logger = createLogger();

try {
  const config = loadConfig();
  logger.info('config_loaded');
  const auth = { jwt: config.jwt, revocations: createRevocationStore(), users: createUserStore() };
  createApp({ auth }).listen(config.port, () => logger.info('server_started'));
} catch (error) {
  // Free-form error text is never logged because it could carry values. Only the names of the
  // offending environment variables are reported, and the logger drops anything but upper-case codes.
  const names = new Set(String(error.message).match(/^- [A-Z][A-Z0-9_]*(?= )/gm) ?? []);
  for (const entry of names) logger.error('startup_failed', { code: 'CONFIG_INVALID', variable: entry.slice(2) });
  if (names.size === 0) logger.error('startup_failed', { code: 'STARTUP_FAILED' });
  process.exitCode = 1;
}

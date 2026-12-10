import { randomBytes } from 'node:crypto';
import { pathToFileURL } from 'node:url';

/**
 * Generates a fresh, distinct JWT access/refresh secret pair for rotating a
 * deployment whose values may have matched anything published in the repository.
 * Weather API keys and database passwords must be reissued at their provider.
 */
export function generateJwtSecrets() {
  return {
    JWT_ACCESS_SECRET: randomBytes(32).toString('hex'),
    JWT_REFRESH_SECRET: randomBytes(32).toString('hex'),
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const lines = Object.entries(generateJwtSecrets()).map(([name, value]) => `${name}=${value}`);
  process.stdout.write(`${lines.join('\n')}\n`);
}

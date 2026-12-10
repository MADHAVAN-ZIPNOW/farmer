import pg from 'pg';
import { migrateUp, migrateDown } from '../src/migrate.js';

const USAGE = 'Usage: node scripts/migrate.js up | down [steps]  (reads DATABASE_URL)';

async function main(args) {
  const [command, stepsArg] = args;
  if (command !== 'up' && command !== 'down') throw new Error(USAGE);
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is required');
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    const versions = command === 'up' ? await migrateUp(client) : await migrateDown(client, Number(stepsArg ?? 1));
    const verb = command === 'up' ? 'Applied' : 'Rolled back';
    console.log(versions.length ? `${verb}: ${versions.join(', ')}` : 'Nothing to do.');
  } finally {
    await client.end();
  }
}

main(process.argv.slice(2)).catch((error) => {
  console.error(error.message);
  process.exit(1);
});

import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { migrate, readMigrations } from './migration-runner.mjs';

if (existsSync('.env')) process.loadEnvFile('.env');
if (!process.env.MIGRATION_DATABASE_URL) {
  console.error('MIGRATION_DATABASE_URL is required. Use a dedicated migration connection.');
  process.exitCode = 1;
} else {
  const client = new pg.Client({ connectionString: process.env.MIGRATION_DATABASE_URL, connectionTimeoutMillis: 10000 });
  try {
    const migrations = await readMigrations(fileURLToPath(new URL('../database/migrations/', import.meta.url)));
    await client.connect();
    const results = await migrate(client, migrations, { statusOnly: process.argv.includes('--status') });
    for (const result of results) console.log(`${result.status}: ${result.name}`);
  } catch {
    // Driver errors can contain connection details. Do not print credentials.
    console.error('Migration failed. Check database connectivity and migration history; no credentials are logged.');
    process.exitCode = 1;
  } finally {
    await client.end();
  }
}

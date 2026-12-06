import pg from 'pg';
// Explicit CI-only provisioning, never invoked by API startup.
if (process.env.RUN_BACKEND_INTEGRATION !== '1' || !process.env.MIGRATION_DATABASE_URL) {
  throw new Error('Dedicated integration environment required');
}
if (!new URL(process.env.MIGRATION_DATABASE_URL).pathname.endsWith('_test')) {
  throw new Error('Dedicated *_test database is required');
}
const client = new pg.Client({ connectionString: process.env.MIGRATION_DATABASE_URL });
try {
  await client.connect();
  await client.query("CREATE ROLE tournament_runtime LOGIN PASSWORD 'local-runtime-only' NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION");
} finally {
  await client.end();
}

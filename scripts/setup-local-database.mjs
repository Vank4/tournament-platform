import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { migrate, readMigrations } from './migration-runner.mjs';

const root = new URL('../', import.meta.url);
const envPath = fileURLToPath(new URL('.env', root));
const runtimeName = 'tournament_runtime';
const migrationName = 'tournament_migrator';
const admin = new pg.Client({ host: '127.0.0.1', port: 5432, user: 'postgres', database: 'postgres',
  password: process.env.PGPASSWORD, connectionTimeoutMillis: 5000 });
let stage = 'administrator authentication';
let adminConnected = false;
try {
  if (existsSync(envPath)) throw new Error('Existing .env detected; setup refuses to overwrite it');
  await admin.connect();
  adminConnected = true;
  stage = 'read-only target preflight';
  const database = await admin.query("SELECT datname FROM pg_database WHERE datname='tournament'");
  const roles = await admin.query('SELECT rolname FROM pg_roles WHERE rolname=ANY($1::text[])', [[runtimeName, migrationName]]);
  if (database.rowCount || roles.rowCount) throw new Error('Existing database or target role detected; no objects will be replaced');
  const runtimePassword = randomBytes(24).toString('hex');
  const migrationPassword = randomBytes(24).toString('hex');
  const runtimeUrl = `postgresql://${runtimeName}:${runtimePassword}@127.0.0.1:5432/tournament`;
  const migrationUrl = `postgresql://${migrationName}:${migrationPassword}@127.0.0.1:5432/tournament`;
  const example = await readFile(new URL('.env.example', root), 'utf8');
  const config = example.replace(/^DATABASE_URL=.*$/m, `DATABASE_URL=${runtimeUrl}`)
    .replace(/^MIGRATION_DATABASE_URL=.*$/m, `MIGRATION_DATABASE_URL=${migrationUrl}`);
  // Exclusive create preserves user configuration. Keep credentials on failure
  // so partially created local roles can be recovered without password guessing.
  await writeFile(envPath, config, { flag: 'wx', mode: 0o600 });
  stage = 'role provisioning (credentials retained in local .env)';
  await admin.query('BEGIN');
  try {
    // Names are constants, passwords are hex generated here, not user SQL input.
    await admin.query(`CREATE ROLE ${migrationName} LOGIN PASSWORD '${migrationPassword}' NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION`);
    await admin.query(`CREATE ROLE ${runtimeName} LOGIN PASSWORD '${runtimePassword}' NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION`);
    await admin.query('COMMIT');
  } catch (error) { await admin.query('ROLLBACK'); throw error; }
  stage = 'database creation';
  await admin.query(`CREATE DATABASE tournament OWNER ${migrationName}`);
  const migration = new pg.Client({ connectionString: migrationUrl, connectionTimeoutMillis: 5000 });
  try {
    await migration.connect();
    await migration.query('REVOKE ALL ON DATABASE tournament FROM PUBLIC');
    await migration.query(`GRANT CONNECT ON DATABASE tournament TO ${runtimeName}`);
    await migration.query('REVOKE CREATE ON SCHEMA public FROM PUBLIC');
    stage = 'forward migrations';
    const migrations = await readMigrations(fileURLToPath(new URL('database/migrations/', root)));
    const results = await migrate(migration, migrations);
    for (const result of results) console.log(`${result.status}: ${result.name}`);
  } finally { await migration.end(); }
  stage = 'runtime role verification';
  const runtime = new pg.Client({ connectionString: runtimeUrl, connectionTimeoutMillis: 5000 });
  try {
    await runtime.connect();
    const result = await runtime.query('SELECT rolsuper FROM pg_roles WHERE rolname=current_user');
    if (result.rows[0]?.rolsuper !== false) throw new Error('Unsafe runtime role');
    await runtime.query('SELECT name FROM infra.schema_migrations');
    await runtime.query('SELECT id FROM identity.user_account LIMIT 1');
  } finally { await runtime.end(); }
  console.log('Database tournament ready on 127.0.0.1:5432. Credentials saved in ignored root .env; not printed.');
} catch (error) {
  const safePreflight = ['Existing .env detected; setup refuses to overwrite it', 'Existing database or target role detected; no objects will be replaced'];
  console.error(safePreflight.includes(error?.message) ? error.message : `Setup failed during ${stage}. No raw server error or credentials printed. Preserve .env and inspect state before retry.`);
  process.exitCode = 1;
} finally {
  if (adminConnected) await admin.end();
  delete process.env.PGPASSWORD;
}
